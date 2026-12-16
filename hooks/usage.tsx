// The usage row: model, effort, folder, branch, rate limits and cost. It also keeps the snapshot
// those figures (and the context row's) are drawn from.
import { atom, update } from 'claude-code'
import type { EngineInterface, On, SessionContextBreakdown } from 'claude-code'

import type { Breakdown, Limit, Snapshot } from '../types'
import { basename, color, isOverPace, lighter, PALETTE, resetsIn, viewedAgent } from './shared'
import type { Cell, Frame } from './shared'
import { speedText } from './speed'

// A stored value is named in each file that reads or writes it: the engine lists them from the source.
const snapshot = atom({ plugin: 'usage-band', key: 'snapshot' } as const, null)
const effort = atom({ plugin: 'usage-band', key: 'effort' } as const, null)

const EFFORT_COLORS: Record<string, string> = {
  low: '#94a3b8',
  medium: '#3b82f6',
  high: '#a855f7',
  xhigh: '#d946ef',
  max: '#ec4899',
}

const LIMIT_NAMES: Record<string, string> = {
  five_hour: 'session',
  seven_day: 'weekly',
  spend_limit: 'spend',
}

// A colour for each limit's name; its reset time is drawn in the lighter tint.
const LIMIT_COLORS: Record<string, string> = {
  five_hour: '#14b8a6',
  seven_day: '#a78bfa',
  spend_limit: '#f59e0b',
}

async function branchOf($: EngineInterface): Promise<string | null> {
  try {
    const { exitCode, stdout } = await $.process.run(['git', 'branch', '--show-current'], { timeoutMs: 3000 })
    const name = stdout.trim()

    return exitCode === 0 && name !== '' ? name : null
  } catch {
    return null
  }
}

async function effortFromSettings($: EngineInterface): Promise<string | null> {
  try {
    const value = (await $.settings.read())['effortLevel']

    return typeof value === 'string' ? value : null
  } catch {
    return null
  }
}

function toBreakdown(b: SessionContextBreakdown | undefined): Breakdown | null {
  if (!b) return null

  return {
    parts: b.categories
      .filter(c => !c.isDeferred)
      .map(c => ({ name: c.name, tokens: c.tokens, color: c.color, kind: c.kind })),
    total: b.totalTokens,
    max: b.rawMaxTokens,
    ...(b.isAutoCompactEnabled && b.autoCompactThreshold !== undefined ? { compactAt: b.autoCompactThreshold } : {}),
  }
}

async function refresh($: EngineInterface) {
  const [model, usage, cwd, branch] = await Promise.all([
    $.session.model(),
    $.session.usage({ breakdown: 'summary' }),
    $.session.cwd(),
    branchOf($),
  ])
  const snap: Snapshot = {
    model,
    folder: basename(cwd),
    branch,
    context: { tokens: usage.context.tokens, window: usage.context.window, percent: usage.context.percent },
    rateLimits: usage.rateLimits.map(l => ({ kind: l.kind, percentUsed: l.percentUsed, resetsAt: l.resetsAt })),
    costUsd: usage.cost?.usd,
    breakdown: toBreakdown(usage.context.breakdown),
  }
  await update($, snapshot, () => snap)
}

// The figures a subagent's step moves on the main session (cost, limits); free to call.
async function refreshUsage($: EngineInterface) {
  const usage = await $.session.usage()
  await update($, snapshot, s =>
    s === null
      ? s
      : {
          ...s,
          rateLimits: usage.rateLimits.map(l => ({ kind: l.kind, percentUsed: l.percentUsed, resetsAt: l.resetsAt })),
          costUsd: usage.cost?.usd,
        },
  )
}

export function modelCell($: EngineInterface, f: Frame): Cell {
  const { Box, Text } = $.ui.resolve(f.e)
  const { model, level } = f.view

  return {
    text: `${model}${level === null ? '' : ` · ${level}`}`,
    node: (
      <Box>
        <Text bold color={PALETTE.model}>{model}</Text>
        {level === null ? null : <Text dimColor>{' · '}</Text>}
        {level === null ? null : <Text color={EFFORT_COLORS[level] ?? EFFORT_COLORS.medium}>{level}</Text>}
      </Box>
    ),
  }
}

export function folderCell($: EngineInterface, f: Frame): Cell {
  const { Box, Text } = $.ui.resolve(f.e)
  const { folder, branch } = f.view

  return {
    text: `${folder}${branch === null ? '' : ` ⎇ ${branch}`}`,
    node: (
      <Box>
        <Text color={PALETTE.folder}>{folder}</Text>
        {branch === null ? null : <Text color={PALETTE.branch}>{` ⎇ ${branch}`}</Text>}
      </Box>
    ),
  }
}

// The session's cost, then how fast the shown agent's model wrote over the last minute (`$1.23 · 48 tok/s`); an empty
// field where there is neither, so the limits keep their column.
export function costCell($: EngineInterface, f: Frame): Cell {
  const { Text } = $.ui.resolve(f.e)
  const cost = f.snap.costUsd === undefined ? '' : `$${f.snap.costUsd.toFixed(2)}`
  const speed = speedText(f.view.id, f.now)
  const lead = cost === '' || speed === '' ? '' : ' · '

  return {
    text: `${cost}${lead}${speed}`,
    node: (
      <Text>
        {cost}
        <Text dimColor>{lead}</Text>
        {speed}
      </Text>
    ),
  }
}

// `session 76% ↻19m · weekly 12% ↻1d9h`, with ▲ after a limit that will be reached before it resets.
export function limitsCell($: EngineInterface, f: Frame): Cell | null {
  const { Box, Text } = $.ui.resolve(f.e)
  const limits = f.snap.rateLimits
  if (limits.length === 0) return null
  const parts = limits.map((limit, i) => {
    const time = resetsIn(limit.resetsAt, f.now)

    return {
      kind: limit.kind,
      percent: limit.percentUsed,
      hue: LIMIT_COLORS[limit.kind] ?? PALETTE.folder,
      lead: i === 0 ? '' : ' · ',
      name: `${LIMIT_NAMES[limit.kind] ?? limit.kind} `,
      reset: time === '' ? '' : ` ↻${time}`,
      pace: isOverPace(limit.kind, limit.percentUsed, limit.resetsAt, f.now) ? ' ▲' : '',
    }
  })

  return {
    text: parts.map(p => `${p.lead}${p.name}${p.percent}%${p.reset}${p.pace}`).join(''),
    node: (
      <Box>
        {parts.map(p => (
          <Text key={p.kind}>
            <Text dimColor>{p.lead}</Text>
            <Text color={p.hue}>{p.name}</Text>
            <Text bold color={color(p.percent)}>{`${p.percent}%`}</Text>
            <Text color={lighter(p.hue)}>{p.reset}</Text>
            <Text bold color={PALETTE.high}>{p.pace}</Text>
          </Text>
        ))}
      </Box>
    ),
  }
}

// At the session's start: the effort level from settings, and the first snapshot.
export async function start($: EngineInterface) {
  const level = await effortFromSettings($)
  await update($, effort, current => current ?? level)
  await refresh($)
}

// Before a model step: the effort the main conversation's request asks for.
export async function beforeStep($: EngineInterface, agentId: string | undefined, level: string | number | undefined) {
  if (agentId === undefined && level !== undefined) await update($, effort, () => String(level))
}

// After it. session.measure waits for the main turn; a subagent's step moves cost and its own context now.
export async function afterStep($: EngineInterface, agentId: string | undefined) {
  if (agentId === undefined) return
  await refreshUsage($)
  if (agentId === viewedAgent()) $.ui.invalidate('ui.render')
}

export function register(on: On) {
  on('session.measure', async ($, e, next) => {
    await refresh($)

    return next(e)
  })
}
