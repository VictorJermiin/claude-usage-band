// The mod's one hooks module (hooks.json takes a single entry). Each feature lives in a file of its
// own and registers its own hooks; this file only puts their rows together under the prompt.
import { atom, read } from 'claude-code'
import type { Register } from 'claude-code'

import { contextCells } from './context'
import { guardCards, guardCell, INITIAL as GUARD_INITIAL, register as registerGuard, start as startGuard, turnStarted as guardTurnStarted } from './guard'
import { frame, grid } from './shared'
import { stepDone as speedStepDone } from './speed'
import { meter as titleMeter, register as registerTitle, stepDone as titleStepDone, titleCell, turnDone as titleTurnDone } from './title'
import { afterStep as usageAfterStep, beforeStep as usageBeforeStep, register as registerUsage, costCell, folderCell, limitsCell, modelCell, start as startUsage } from './usage'

// What the rows are drawn from; each feature's own file writes its value.
const snapshot = atom({ plugin: 'usage-band', key: 'snapshot' } as const, null)
const effort = atom({ plugin: 'usage-band', key: 'effort' } as const, null)
const guard = atom({ plugin: 'usage-band', key: 'guard' } as const, GUARD_INITIAL)
const titles = atom({ plugin: 'usage-band', key: 'titles' } as const, {})

export const register: Register = on => {
  registerUsage(on)
  registerTitle(on)
  registerGuard(on)

  // An event takes one hook of the mod without a matcher, so the shared ones are handed out from here.
  on('session.start', async ($, e, next) => {
    const result = await next(e)
    await startUsage($)
    await startGuard($)

    return result
  })

  on('turn.start', ($, e, next) => {
    guardTurnStarted(e.agentId, e.turnId)

    return next(e)
  })

  on('turn.step', async function* ($, e, next) {
    await usageBeforeStep($, e.agentId, e.effort)
    const startedAt = await $.clock.now()
    const result = yield* next(e)
    try {
      speedStepDone($, e.agentId, startedAt, await $.clock.now(), result.usage?.output_tokens)
    } catch {
      // The speed is a nicety; the step's result stands.
    }
    await usageAfterStep($, e.agentId)
    try {
      await titleStepDone($, e.agentId)
    } catch {
      // The summary is a nicety; the step's result stands.
    }

    return result
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    try {
      await titleTurnDone($, e.agentId)
    } catch {
      // As above.
    }

    return result
  })

  on('ui.render', { component: 'PromptHint' }, async ($, e, next) => {
    const own = await next(e)
    const snap = await read($, snapshot)

    if (snap === null) {
      return own
    }

    const f = await frame($, e, snap, await read($, effort))
    const g = { ...GUARD_INITIAL, ...(await read($, guard)) }
    const title = (await read($, titles))[f.view.id]
    // Three fields a row; the last column is the free one, so each row's long field goes there.
    const limits = limitsCell($, f)
    const cost = costCell($, f)
    const rows = [
      [titleCell($, f, title, titleMeter(f.view.id, await $.clock.now())), folderCell($, f), guardCell($, f, g)],
      [modelCell($, f), ...(limits === null ? (cost.text === '' ? [] : [cost]) : [cost, limits])],
      contextCells($, f),
    ]
    const { Box, Text } = $.ui.resolve(e)

    return (
      <Box flexDirection="column">
        {own}
        {/* an empty row between Claude Code's own hint and the band */}
        <Text> </Text>
        {guardCards($, f, g)}
        {grid($, e, rows)}
      </Box>
    )
  })
}
