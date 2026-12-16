// Output speed: how fast one agent's model wrote over the last minute.

import type { EngineInterface } from 'claude-code'

import { MAIN } from './shared'

export const SPEED_WINDOW_MS = 60_000

// One model step: when its request went out, when its answer was whole, and the tokens it wrote.
export type Step = { start: number; end: number; tokens: number }

// What this copy of the mod holds in memory (a reload starts it over).
// Each agent's steps of the last minute, by the loop's id (MAIN for the main conversation).
const steps = new Map<string, Step[]>()
let clock = 0

// Output tokens a second over the window that ends at `now`: the tokens written in it, over the time
// in it that a step was running. Waiting on tools or on the human does not count. A step partly in the window counts by the part that is. Null when no step
// ran in the window.
export function speedOf(all: readonly Step[], now: number, windowMs = SPEED_WINDOW_MS): number | null {
  const from = now - windowMs
  let tokens = 0
  const spans: [number, number][] = []
  for (const step of all) {
    const start = Math.max(step.start, from)
    const end = Math.min(step.end, now)
    if (end <= start) continue
    tokens += (step.tokens * (end - start)) / Math.max(1, step.end - step.start)
    spans.push([start, end])
  }
  // The time covered by any step, overlaps counted once.
  spans.sort((a, b) => a[0] - b[0])
  let busy = 0
  let until = from
  for (const [start, end] of spans) {
    if (end <= until) continue
    busy += end - Math.max(start, until)
    until = end
  }
  if (busy < 1000) return null

  return tokens / (busy / 1000)
}

// `48 tok/s` for the agent `who`, or '' when it wrote nothing in the last minute.
export function speedText(who: string, now: number): string {
  const speed = speedOf(steps.get(who) ?? [], now)

  return speed === null ? '' : `${Math.round(speed)} tok/s`
}

// After a model step of an agent. The band is drawn again once the step has left the window, so an
// old speed does not stay up.
export function stepDone($: EngineInterface, agentId: string | undefined, start: number, end: number, tokens: number | undefined) {
  if (tokens === undefined || tokens <= 0 || end <= start) return
  const who = agentId ?? MAIN
  const own = (steps.get(who) ?? []).filter(step => step.end >= end - SPEED_WINDOW_MS)
  own.push({ start, end, tokens })
  steps.set(who, own)
  // Agents that have been quiet for a minute are let go.
  for (const [id, theirs] of steps) if (id !== who && (theirs.at(-1)?.end ?? 0) < end - SPEED_WINDOW_MS) steps.delete(id)
  const mine = ++clock
  $.clock.after(SPEED_WINDOW_MS + 1000, () => {
    if (mine === clock) $.ui.invalidate('ui.render')
  })
}

// For tests.
export function reset() {
  steps.clear()
}
