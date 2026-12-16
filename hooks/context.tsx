// The context row: one bar for the window, its fill, and what the fill is made of.
import type { Color, EngineInterface } from 'claude-code'

import type { Breakdown } from '../types'
import { BAR_WIDTH, color, lighter, tokens } from './shared'
import type { Cell, Frame } from './shared'

// Each context category gets a colour of its own, so neighbours in the bar never blur.
const CATEGORIES: Record<string, { label: string; color: string }> = {
  Messages: { label: 'chat', color: '#3b82f6' },
  'System tools': { label: 'tools', color: '#f59e0b' },
  'System prompt': { label: 'sys', color: '#8b5cf6' },
  Skills: { label: 'skills', color: '#10b981' },
  'MCP server instructions': { label: 'mcp', color: '#ec4899' },
  'MCP tools': { label: 'mcp tools', color: '#d946ef' },
  'Memory files': { label: 'memory', color: '#14b8a6' },
  'Custom agents': { label: 'agents', color: '#f97316' },
  // A subagent's context less its estimated chat: system prompt, tools, MCP and memory together.
  'System and tools': { label: 'sys+tools', color: '#8b5cf6' },
}

// The compaction point's tick and the stand-in for the window beyond it.
const TAIL = '┃╌╌╌'

function category(name: string, fallback: string): { label: string; color: string } {
  return CATEGORIES[name] ?? { label: name.toLowerCase(), color: fallback }
}

// One bar up to `limit` (the compaction point, or the window). As much of it is filled as is used, so
// it agrees with the percentage; the filled part is shared among the categories by size, and one too
// small for a cell of its own gets none. What is left takes the warning colour as the limit comes close.
function segments(b: Breakdown, width: number, limit: number, percent: number): { color: string; text: string }[] {
  const parts = b.parts.filter(part => part.kind === 'used' && part.tokens > 0)
  const used = parts.reduce((sum, part) => sum + part.tokens, 0)
  const filled = used === 0 ? 0 : Math.min(width, Math.max(1, Math.round((used / limit) * width)))
  // Whole cells first, then the cells left over to the largest remainders.
  const exact = parts.map(part => (part.tokens / used) * filled)
  const given = exact.map(Math.floor)
  let spare = filled - given.reduce((sum, n) => sum + n, 0)
  for (const at of exact.map((x, i) => [x - Math.floor(x), i] as const).sort((x, y) => y[0] - x[0]).map(([, i]) => i)) {
    if (spare <= 0) break
    given[at] = (given[at] ?? 0) + 1
    spare -= 1
  }
  const out: { color: string; text: string }[] = []
  parts.forEach((part, i) => {
    const n = given[i] ?? 0
    if (n > 0) out.push({ color: category(part.name, part.color).color, text: '█'.repeat(n) })
  })
  if (filled < width) out.push({ color: percent >= 70 ? color(percent) : 'inactive', text: '░'.repeat(width - filled) })

  return out
}

export function contextCells($: EngineInterface, f: Frame): Cell[] {
  const { Box, Text } = $.ui.resolve(f.e)
  const { view, percent } = f
  const b = view.breakdown
  const share = percent === undefined ? '' : ` ${percent}%`
  // What the percentage is of, so it is not read as the model's whole window.
  const of = percent === undefined ? '' : f.isCompact ? ' (to compact)' : ' (of window)'
  // Where the model's window is larger than the compaction point, the bar ends in a tick and a short
  // faded tail: more window lies beyond, not drawn to scale.
  const hasTail = f.isCompact && f.window > f.limit
  const barWidth = hasTail ? BAR_WIDTH - TAIL.length : BAR_WIDTH
  const out: Cell[] = [
    {
      text: `ctx ${b === null ? '' : ' '.repeat(BAR_WIDTH)}${share}${of}`,
      node: (
        <Box>
          <Text dimColor>{'ctx '}</Text>
          {b === null
            ? null
            : segments(b, barWidth, f.limit, percent ?? 0).map((seg, i) => (
                <Text key={`seg${i}`} color={seg.color as Color} dimColor={seg.color === 'inactive'}>{seg.text}</Text>
              ))}
          {b === null || !hasTail ? null : <Text>{TAIL[0]}</Text>}
          {b === null || !hasTail ? null : <Text dimColor>{TAIL.slice(1)}</Text>}
          {percent === undefined ? null : <Text bold color={color(percent)}>{share}</Text>}
          {of === '' ? null : <Text dimColor>{of}</Text>}
        </Box>
      ),
    },
    { text: f.ctxText, node: <Text dimColor={percent === undefined}>{f.ctxText}</Text> },
  ]
  if (b === null) return out
  const parts = b.parts.filter(part => part.kind === 'used' && part.tokens > 0).sort((x, y) => y.tokens - x.tokens)
  const name = (part: Breakdown['parts'][number], i: number) => `${i === 0 ? '' : ' '}${category(part.name, part.color).label}`
  const count = (part: Breakdown['parts'][number]) => ` ${view.estimated ? '~' : ''}${tokens(part.tokens)}`
  out.push({
    text: parts.map((part, i) => `${name(part, i)}${count(part)}`).join(''),
    node: (
      <Box>
        {parts.map((part, i) => (
          <Text key={part.name}>
            <Text bold color={category(part.name, part.color).color as Color}>{name(part, i)}</Text>
            <Text bold color={lighter(category(part.name, part.color).color) as Color}>{count(part)}</Text>
          </Text>
        ))}
      </Box>
    ),
  })

  return out
}
