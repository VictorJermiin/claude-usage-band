import { expect, mock, test } from 'claude-code/testing'

import { reset, speedOf } from './speed'

test('output speed: tokens over the time a step was running, in the last minute', () => {
  // nothing ran
  expect(speedOf([], 100_000)).toBe(null)
  // one step of 10 s that wrote 500 tokens: 50 a second, however long the wait after it
  expect(speedOf([{ start: 60_000, end: 70_000, tokens: 500 }], 100_000)).toBe(50)
  // waiting between steps does not lower it
  expect(
    speedOf(
      [
        { start: 50_000, end: 60_000, tokens: 300 },
        { start: 90_000, end: 100_000, tokens: 700 },
      ],
      100_000,
    ),
  ).toBe(50)
  // a step half out of the window counts by half
  expect(speedOf([{ start: 30_000, end: 50_000, tokens: 1000 }], 100_000)).toBe(50)
  // a step wholly out of it does not count
  expect(speedOf([{ start: 10_000, end: 30_000, tokens: 1000 }], 100_000)).toBe(null)
})

const usage = { startedAt: 0, context: { tokens: 84000, window: 200000, percent: 42 }, rateLimits: [], cost: { usd: 1.234 } }
const START = { cwd: '/home/user/project', surface: 'terminal', isInteractive: true } as const
const HINT = { plugin: 'usage-band', surface: 'terminal', component: 'PromptHint', props: { isDraft: false, isWorking: false, hint: '' } } as const

test('the band shows the speed after the cost, and drops it after a minute without output', async ($, on) => {
  reset()
  const clock = mock.clock(on)
  on('session.usage', () => ({ value: usage }))
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('session.cwd', () => ({ value: '/home/user/project' }))
  on('settings.read', () => ({ value: {} }))
  on('process.run', () => ({ value: { exitCode: 0, stdout: 'main\n', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  on('session.start', () => ({ cwd: '/home/user/project' }))
  on('command.register', () => ({ value: { command: 'guard' } }))
  on('fs.read', () => ({ value: '' }))
  on('session.messages', () => ({ value: [] }))
  on('agent.list', () => ({ value: [] }))
  on('model.complete', () => ({ value: { isAnswered: false, text: '' } }) as never)
  // a step that takes ten seconds and writes 500 tokens
  on('turn.step', async function* (_, e) {
    await clock.advance(10_000)
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], usage: { output_tokens: e.agentId === undefined ? 500 : 2000 } } as never
  })
  on('ui.render', ($, e) => {
    const { Box } = $.ui.resolve(e)
    return <Box />
  })

  await $.session.start(START)
  let ui = await $.ui.mount(HINT)
  expect((await ui.find({ type: 'Box' }))?.text).not.toMatch(/tok\/s/)

  for await (const _ of $.turn.step({ turnId: 't1', index: 0, model: 'claude-opus-5-5', messageCount: 1 })) void _
  ui = await $.ui.mount(HINT)
  expect((await ui.find({ type: 'Box' }))?.text).toMatch(/\$1\.23 · 50 tok\/s/)

  // a subagent's step does not move the main conversation's figure
  for await (const _ of $.turn.step({ turnId: 't2', index: 0, model: 'claude-opus-5-5', messageCount: 1, agentId: 'a1' })) void _
  ui = await $.ui.mount(HINT)
  expect((await ui.find({ type: 'Box' }))?.text).toMatch(/\$1\.23 · 50 tok\/s/)

  await clock.advance(70_000)
  ui = await $.ui.mount(HINT)
  const text = (await ui.find({ type: 'Box' }))?.text
  expect(text).toMatch(/\$1\.23/)
  expect(text).not.toMatch(/tok\/s/)
})
