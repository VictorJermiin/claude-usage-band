import { expect, mock, test } from 'claude-code/testing'

const usage = { startedAt: 0, context: { tokens: 84000, window: 200000, percent: 42 }, rateLimits: [] }
const START = { cwd: '/home/user/project', surface: 'terminal', isInteractive: true } as const
const HINT = { plugin: 'usage-band', surface: 'terminal', component: 'PromptHint', props: { isDraft: false, isWorking: false, hint: '' } } as const

test('a summary of what the agent last did: after a step, at most every 10 seconds, only on new work', async ($, on) => {
  const requests: { model: string; prompt: string; system?: string; maxTokens?: number; effort?: string }[] = []
  let reply = '"Fix the \x1b[31mfailing\x1b[0m band tests today, and then some more."\nSecond line.'
  const clock = mock.clock(on)
  on('session.usage', () => ({ value: usage }))
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('session.cwd', () => ({ value: '/home/user/project' }))
  on('settings.read', () => ({ value: {} }))
  on('process.run', () => ({ value: { exitCode: 0, stdout: 'main\n', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  on('session.start', () => ({ cwd: '/home/user/project' }))
  on('command.register', () => ({ value: { command: 'guard' } }))
  on('fs.read', () => ({ value: 'jev-api-key=TEST\n' }))
  on('turn.step', async function* (_, e) {
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [] } as never
  })
  on('turn.complete', (_, e) => ({ text: e.answer }) as never)
  on('session.messages', (_, e) => ({
    value: e?.agentId === 'a1' ? [{ role: 'user', text: 'Search the repo for dead code', toolUses: [] }] : [{ role: 'assistant', text: 'I changed the band tests.', toolUses: [{ tool_use_id: 't', tool: 'Edit', input: {} }] }],
  }))
  on('agent.list', () => ({
    value: [
      {
        id: 'a1', description: 'scan repo', type: 'Explore', status: 'running', kind: 'local_agent',
        taskStatus: 'running', label: 'scan repo', startTime: 0, cwd: '/home/user/project',
        model: 'claude-haiku-5-5', contextWindowSize: 200000, tokenCount: 0, tokenSamples: [], hasRow: true,
      },
    ],
  }))
  on('model.complete', (_, e) => {
    requests.push({ model: e.model, prompt: e.prompt, system: e.system, maxTokens: e.maxTokens, effort: e.effort })
    return { value: { isAnswered: true, text: reply, usage: { input_tokens: 1, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } } }
  })
  on('ui.render', ($, e) => {
    const { Box } = $.ui.resolve(e)
    return <Box />
  })

  const step = async (turnId: string, index: number, agentId?: string) => {
    for await (const _ of $.turn.step({ turnId, index, model: 'claude-opus-5-5', messageCount: 2, ...(agentId === undefined ? {} : { agentId }) })) void _
  }

  await $.session.start(START)
  await step('t1', 0)
  // the step did not wait for the summary
  expect(requests).toHaveLength(0)
  await clock.advance(10)
  expect(requests).toHaveLength(1)
  expect(requests[0]?.model).toBe('haiku')
  expect(requests[0]?.effort).toBe('low')
  expect(requests[0]?.maxTokens).toBeLessThanOrEqual(32)
  expect(requests[0]?.prompt).toMatch(/<excerpt>\nassistant: \[used Edit\] I changed the band tests\.\n<\/excerpt>/)
  expect(requests[0]?.system).toMatch(/Be specific: name the exact thing.*at most 20 characters/)

  let ui = await $.ui.mount(HINT)
  // `name · summary`: a few words, one row, no escape codes or quotes
  expect((await ui.find({ type: 'Box' }))?.text).toMatch(/^ main · Fix the failing band ⟳1 \d+s/)
  await ui.unmount()

  // more steps inside the interval: no new request
  await step('t1', 1)
  await clock.advance(3_000)
  await step('t1', 2)
  await clock.advance(3_000)
  expect(requests).toHaveLength(1)
  // the interval has passed and there is new work: one request at the next step
  reply = 'Tidied the guard row'
  await clock.advance(4_100)
  expect(requests).toHaveLength(1)
  await step('t1', 3)
  await clock.advance(10)
  expect(requests).toHaveLength(2)

  // nothing new: no request, however long it waits and however the turn ends
  await clock.advance(120_000)
  await $.turn.complete({ turnId: 't1', answer: 'done', reason: 'completed', durationMs: 1, isAborted: false } as never)
  await clock.advance(120_000)
  expect(requests).toHaveLength(2)

  // work right before the turn's end is summarized once the interval allows, not sooner
  await step('t2', 0)
  await clock.advance(10)
  expect(requests).toHaveLength(3)
  await step('t2', 1)
  await $.turn.complete({ turnId: 't2', answer: 'done', reason: 'completed', durationMs: 1, isAborted: false } as never)
  await clock.advance(6_000)
  expect(requests).toHaveLength(3)
  await clock.advance(4_100)
  expect(requests).toHaveLength(4)

  // a subagent has a clock and a summary of its own
  reply = 'Searched for dead code'
  await step('s1', 0, 'a1')
  await clock.advance(10)
  expect(requests).toHaveLength(5)
  expect(requests[4]?.prompt).toMatch(/<excerpt>\nuser: Search the repo for dead code\n<\/excerpt>/)

  ui = await $.ui.mount(HINT)
  expect((await ui.find({ type: 'Box' }))?.text).toMatch(/^ main · Tidied the guard row ⟳4 \d+s/)
  await ui.unmount()

  const above = await $.ui.mount({
    plugin: 'usage-band', surface: 'terminal', component: 'AbovePrompt',
    props: { hasSurvey: false, isCollapsed: false, isWorking: true, maxRows: 10, bodyColumns: 80, scroll: { offset: 0, bodyRows: 10 }, view: { agentId: 'a1' } },
  } as never)
  ui = await $.ui.mount(HINT)
  expect((await ui.find({ type: 'Box' }))?.text).toMatch(/^ ↳ scan repo {2}\(explore\) · Searched for dead ⟳1 \d+s/)
  await ui.unmount()
  await above.unmount()
})

test('no answer from the model: the row keeps what it had and nothing breaks', async ($, on) => {
  const clock = mock.clock(on)
  on('session.usage', () => ({ value: usage }))
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('session.cwd', () => ({ value: '/home/user/project' }))
  on('settings.read', () => ({ value: {} }))
  on('process.run', () => ({ value: { exitCode: 0, stdout: 'main\n', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  on('session.start', () => ({ cwd: '/home/user/project' }))
  on('command.register', () => ({ value: { command: 'guard' } }))
  on('fs.read', () => ({ value: 'jev-api-key=TEST\n' }))
  on('turn.step', async function* (_, e) {
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [] } as never
  })
  on('turn.complete', (_, e) => ({ text: e.answer }) as never)
  on('session.messages', () => ({ value: [] }))
  on('model.complete', () => ({ value: { isAnswered: false, reason: 'api-error', status: 529, error: 'overloaded', usage: { input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } } }))
  on('ui.render', ($, e) => {
    const { Box } = $.ui.resolve(e)
    return <Box />
  })
  await $.session.start(START)
  for await (const _ of $.turn.step({ turnId: 't1', index: 0, model: 'claude-opus-5-5', messageCount: 1 })) void _
  await clock.advance(10)
  const ui = await $.ui.mount(HINT)
  expect((await ui.find({ type: 'Box' }))?.text).toMatch(/^ +main ⟳1 [ \d]\ds/)
  await ui.unmount()
})
