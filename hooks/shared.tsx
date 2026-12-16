// What the band's rows share: the colours, the small formatters, and which
// conversation (main or a subagent) the band is showing.
import type { EngineInterface, RenderInput } from 'claude-code'

import type { Breakdown, Snapshot } from '../types'
import { cells } from './scan'

// The id the per-agent values use for the main conversation.
export const MAIN = 'main'

// Mid-tone colours that read on both dark and light terminals.
export const PALETTE = {
  model: '#d97757',
  folder: '#0ea5e9',
  branch: '#84cc16',
  ok: '#22c55e',
  warn: '#eab308',
  high: '#ef4444',
}

export const BAR_WIDTH = 19

export const AGENT_COLOR = '#f97316'

const NAME_WIDTH = 60

// The subagent whose transcript is on screen, undefined for the main conversation.
// PromptHint is not told the view, so an AbovePrompt hook that draws nothing records it.
let viewed: string | undefined

export function viewedAgent(): string | undefined {
  return viewed
}

// Records the view; true when it changed.
export function setViewed(agentId: string | undefined): boolean {
  if (agentId === viewed) return false
  viewed = agentId

  return true
}

// Terminal cells a plain string takes; every character the rows draw is one cell wide.
export function width(text: string): number {
  return [...text].length
}

// Always in thousands: whole k from 1000 up, one decimal below it (631 → 0.6k).
export function tokens(n: number): string {
  if (n <= 0) return '0k'
  if (n >= 950) return `${Math.round(n / 1000)}k`

  return `${Math.max(0.1, Math.round(n / 100) / 10).toFixed(1)}k`
}

export function color(percent: number): string {
  return percent >= 90 ? PALETTE.high : percent >= 70 ? PALETTE.warn : PALETTE.ok
}

// A lighter tint of a `#rrggbb` colour, for the number beside a name in that colour. Other colours
// (a theme's named ones) are returned as they are.
export function lighter(hex: string): string {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex)
  if (m === null) return hex
  const tint = (part: string | undefined) => Math.round(parseInt(part ?? 'ff', 16) + (255 - parseInt(part ?? 'ff', 16)) * 0.65).toString(16).padStart(2, '0')

  return `#${tint(m[1])}${tint(m[2])}${tint(m[3])}`
}

// ---- rate limits ----

// How long each limit's period is, for the pace mark.
const PERIOD_MS: Record<string, number> = { five_hour: 5 * 3_600_000, seven_day: 7 * 86_400_000 }

// The time until a limit resets, without its empty parts: `19m`, `3h10m`, `3h`, `1d9h`, `2d`.
export function resetsIn(resetsAt: string | undefined, now: number): string {
  if (!resetsAt) return ''
  const minutes = Math.max(0, Math.round((Date.parse(resetsAt) - now) / 60000))
  const hours = Math.floor(minutes / 60)
  if (hours >= 24) return `${Math.floor(hours / 24)}d${hours % 24 === 0 ? '' : `${hours % 24}h`}`
  if (hours === 0) return `${minutes}m`

  return `${hours}h${minutes % 60 === 0 ? '' : `${minutes % 60}m`}`
}

// True when, at the rate so far, the limit is reached before it resets. Silent in the first tenth of
// the period and below a tenth used, where the rate says little; and for a limit whose period is unknown.
export function isOverPace(kind: string, percentUsed: number, resetsAt: string | undefined, now: number): boolean {
  const period = PERIOD_MS[kind]
  if (period === undefined || !resetsAt) return false
  const passed = 1 - (Date.parse(resetsAt) - now) / period
  if (!(passed >= 0.1 && passed <= 1) || percentUsed < 10) return false

  return percentUsed / passed > 100
}

export function basename(path: string): string {
  const parts = path.split('/').filter(Boolean)

  return parts[parts.length - 1] ?? '/'
}

// A window's name, cut to fit the row.
export function short(text: string): string {
  const chars = [...text]

  return chars.length > NAME_WIDTH ? `${chars.slice(0, NAME_WIDTH - 1).join('')}…` : text
}

export type Shown = {
  // The loop's id: MAIN, or the subagent's.
  id: string
  name: string
  kind: string
  model: string
  level: string | null
  folder: string
  branch: string | null
  context: Snapshot['context']
  breakdown: Breakdown | null
  // True when the breakdown's parts are estimates (a subagent's).
  estimated: boolean
}

// Rough tokens in a subagent's messages, at about four characters a token; null where they can't be read.
async function chatTokens($: EngineInterface, agentId: string): Promise<number | null> {
  try {
    const found = await $.session.messages({ agentId, as: 'api' })
    if ('deny' in found) return null
    const chars = found.reduce((sum, m) => sum + JSON.stringify(m.content).length, 0)

    return Math.round(chars / 4)
  } catch {
    return null
  }
}

// The subagent's total split into chat and the rest, or one part named for its type when chat can't be read.
function agentBreakdown(type: string, used: number, window: number, chat: number | null): Breakdown {
  if (chat === null) {
    return { parts: [{ name: type, tokens: used, color: AGENT_COLOR, kind: 'used' }], total: used, max: window }
  }
  const talk = Math.min(used, chat)

  return {
    parts: [
      { name: 'System and tools', tokens: used - talk, color: AGENT_COLOR, kind: 'used' },
      { name: 'Messages', tokens: talk, color: AGENT_COLOR, kind: 'used' },
    ],
    total: used,
    max: window,
  }
}

// What the band shows: the main session, or the viewed subagent's own model, effort and context.
export async function shown($: EngineInterface, snap: Snapshot, level: string | null): Promise<Shown> {
  const main = { id: MAIN, name: 'main', kind: 'main', model: snap.model, level, folder: snap.folder, branch: snap.branch, context: snap.context, breakdown: snap.breakdown, estimated: false }
  if (viewed === undefined) return main
  const agent = (await $.agent.list()).find(a => a.id === viewed)
  if (agent === undefined) return main

  const window = agent.contextWindowSize ?? snap.context.window
  const used = agent.tokenCount
  const chat = used > 0 ? await chatTokens($, agent.id) : null
  const folder = basename(agent.cwd.replace(/\\/g, '/'))

  return {
    id: agent.id,
    name: `↳ ${short(agent.name ?? agent.description)}`,
    kind: agent.type.toLowerCase(),
    model: agent.model ?? snap.model,
    level: agent.effort === undefined ? level : String(agent.effort),
    folder,
    branch: folder === snap.folder ? snap.branch : null,
    context: used > 0 ? { tokens: used, window, percent: Math.round((used / window) * 100) } : { window },
    breakdown: used > 0 ? agentBreakdown(agent.type, used, window, chat) : null,
    estimated: chat !== null,
  }
}

// One drawing of the band: what every row reads, worked out once.
export type Frame = {
  // The PromptHint event, for `$.ui.resolve`.
  e: RenderInput<'PromptHint'>
  snap: Snapshot
  view: Shown
  // The exact count from the last reply when there is one, the estimate before it.
  used: number | undefined
  window: number
  // What the bar and the percentage are measured against: the point where the conversation is
  // compacted, or the whole window when that is off or unknown.
  limit: number
  // Whether `limit` is the compaction point.
  isCompact: boolean
  percent: number | undefined
  // The figures beside the bar: what is used and how far the compaction is, or the window.
  ctxText: string
  now: number
}

export async function frame($: EngineInterface, e: RenderInput<'PromptHint'>, snap: Snapshot, level: string | null): Promise<Frame> {
  const view = await shown($, snap, level)
  const ctx = view.context
  const b = view.breakdown
  const used = ctx.tokens ?? b?.total
  const window = ctx.tokens === undefined ? (b?.max ?? ctx.window) : ctx.window
  const compactAt = b?.compactAt
  const limit = compactAt ?? window
  const percent = used === undefined ? undefined : Math.round((used / limit) * 100)
  const ctxText =
    used === undefined
      ? `— / window ${tokens(window)}`
      : compactAt === undefined
        ? `${tokens(used)} / window ${tokens(window)}`
        : `${tokens(used)} / compact ${tokens(compactAt)} / window ${tokens(window)}`

  return { e, snap, view, used, window, limit, isCompact: compactAt !== undefined, percent, ctxText, now: await $.clock.now() }
}

// ---- the grid the rows are drawn in ----

// One field of a row: what is drawn, and the same as plain text, which gives its width.
export type Cell = { text: string; node: JSX.Element }

const SEP = '  │  '

// Draws the rows as one table: a column is as wide as its widest field in any row, so every │ stands
// under the one above and no field runs under another row's │. Fields start at their column's left
// edge. Only the last column is free, so the long fields go there.
export function grid($: EngineInterface, e: RenderInput<'PromptHint'>, rows: readonly Cell[][]): JSX.Element {
  const { Box, Text } = $.ui.resolve(e)
  const count = Math.max(0, ...rows.map(row => row.length))
  const widths: number[] = Array.from({ length: count }, () => 0)
  for (const row of rows) row.forEach((cell, i) => (widths[i] = Math.max(widths[i] ?? 0, cells(cell.text))))

  return (
    <Box flexDirection="column">
      {rows.map((row, r) => (
        <Box key={`row${r}`}>
          {row.map((cell, i) => {
            // Nothing follows a row's last field, so it needs no padding.
            const free = i === row.length - 1 ? 0 : Math.max(0, (widths[i] ?? 0) - cells(cell.text))

            return (
              <Box key={`cell${i}`}>
                {i === 0 ? null : <Text dimColor>{SEP}</Text>}
                {cell.node}
                {free === 0 ? null : <Text>{' '.repeat(free)}</Text>}
              </Box>
            )
          })}
        </Box>
      ))}
    </Box>
  )
}
