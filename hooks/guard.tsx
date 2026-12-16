// The guard: looks at what tools hand to an agent, for the main conversation and every subagent.
// docs/guard-rules.md is binding: only the results of the built-in web fetch and web search tools are
// sent to Jev; everything else gets the local checks alone. A finding is for the human only: nothing
// here writes a verdict, a warning or scanned text into an agent's context.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, On } from 'claude-code'

import type { Guard, GuardWarning } from '../types'
import { cut, hostOf, isWebTool, JEV_USD_PER_MTOK, localChecks, needsApproval, parseEnv, sanitize, scanText, withoutQueryEcho } from './scan'
import type { Level } from './scan'
import { basename, MAIN, PALETTE } from './shared'
import type { Cell, Frame } from './shared'

export const INITIAL: Guard = { reach: 'ok', scanned: 0, localOnly: 0, unscanned: 0, warnings: [], isActive: false, cautious: [], halted: [], jevTokens: 0, hosts: {} }

const guard = atom({ plugin: 'usage-band', key: 'guard' } as const, INITIAL)

const KEPT_WARNINGS = 10
const KEPT_HOSTS = 300

// What an agent reads in place of a result or a call. They say what happened to the call, never what the guard found.
const WITHHELD = 'The result of this call is not available. Go on without it and do not ask for the same source again.'
const PAUSED = 'Not run: a question to the user is open. Wait for their answer before calling tools.'
const HALTED = 'Not run: the user has paused this agent. Report what you have so far and stop.'
// A permission ask's reason is the model's error where nobody can be asked, so it says nothing of why.
const ASK_REASON = 'This action needs the approval of the user.'

type Choice = 'withhold' | 'release' | 'halt'
type Looked = 'scanned' | 'localOnly' | 'unscanned'

// ---- what this copy of the mod holds in memory (a reload starts these over) ----

// The Jev key: undefined before the first read, null when the .env holds none. Never logged or drawn.
let apiKey: string | null | undefined
// Agents with a stop waiting for the human's answer, by how many.
const holding = new Map<string, number>()
// Calls whose result is withheld while the human decides.
const stopped = new Set<string>()
// Permission asks this guard raised: the call's id and the agent it is for.
const asks = new Map<string, string>()
// One question at a time.
let asking: Promise<unknown> = Promise.resolve()
let mainTurn: string | undefined
// Counts not yet written to the state, so a burst of tool calls redraws the band once.
const tally: Record<Looked, number> = { scanned: 0, localOnly: 0, unscanned: 0 }
let isFlushPending = false

async function state($: EngineInterface): Promise<Guard> {
  try {
    return { ...INITIAL, ...(await read($, guard)) }
  } catch {
    return INITIAL
  }
}

// The key from the .env in the mod's own root folder: a line `jev-api-key=...`, in any case, `_` or `-`.
// Read again every time, so adding or taking away the key works at once.
async function loadKey($: EngineInterface): Promise<string | null> {
  try {
    apiKey = parseEnv(await $.fs.read(`${$.plugin.root}/.env`), 'jev-api-key')
  } catch {
    apiKey = null
  }

  return apiKey
}

async function setReach($: EngineInterface, reach: Guard['reach']) {
  if ((await state($)).reach !== reach) await update($, guard, g => ({ ...INITIAL, ...g, reach }))
}

function takeTally(): Record<Looked, number> {
  const taken = { ...tally }
  tally.scanned = 0
  tally.localOnly = 0
  tally.unscanned = 0

  return taken
}

async function flush($: EngineInterface) {
  isFlushPending = false
  const add = takeTally()
  if (add.scanned + add.localOnly + add.unscanned === 0) return
  try {
    await update($, guard, g => ({ ...INITIAL, ...g, scanned: g.scanned + add.scanned, localOnly: g.localOnly + add.localOnly, unscanned: g.unscanned + add.unscanned }))
  } catch {
    // The counts are a display; a failed write loses these few.
  }
}

function count($: EngineInterface, looked: Looked) {
  tally[looked] += 1
  if (isFlushPending) return
  isFlushPending = true
  $.clock.after(1500, () => void flush($))
}

// The warning joins the list (the newest of one agent, source and kind replaces the older). A stop also
// puts the agent under extra caution; a warning, by Jev or by the local checks, is shown and no more.
async function record($: EngineInterface, warning: GuardWarning, isCautious: boolean) {
  const add = takeTally()
  await update($, guard, g => {
    const rest = g.warnings.filter(w => !(w.agent === warning.agent && w.source === warning.source && w.kind === warning.kind))

    return {
      ...INITIAL,
      ...g,
      scanned: g.scanned + add.scanned,
      localOnly: g.localOnly + add.localOnly,
      unscanned: g.unscanned + add.unscanned,
      warnings: [...rest, warning].slice(-KEPT_WARNINGS),
      isActive: true,
      cautious: !isCautious || g.cautious.includes(warning.agent) ? g.cautious : [...g.cautious, warning.agent],
    }
  })
}

async function nameOf($: EngineInterface, agentId: string | undefined): Promise<string> {
  if (agentId === undefined) return 'main'
  try {
    const agent = (await $.agent.list()).find(a => a.id === agentId)
    const name = agent === undefined ? '' : sanitize(agent.name ?? agent.description, 30)

    return name === '' ? '↳ agent' : `↳ ${name}`
  } catch {
    return '↳ agent'
  }
}

function sourceOf(tool: string, input: Record<string, unknown>): string {
  if (tool === 'WebFetch') return sanitize((typeof input['url'] === 'string' ? hostOf(input['url']) : null) ?? 'web fetch', 40)
  if (tool === 'WebSearch') return 'web search'
  if (tool === 'Read' && typeof input['file_path'] === 'string') return sanitize(`Read ${basename(input['file_path'])}`, 40)

  return sanitize(tool, 40)
}

type Ran = { text?: string; result?: unknown; isError?: true }

// The result as the agent reads it, for the local checks.
function textOf(ran: Ran): string {
  if (typeof ran.text === 'string') return ran.text
  if (typeof ran.result === 'string') return ran.result
  try {
    return JSON.stringify(ran.result) ?? ''
  } catch {
    return ''
  }
}

// The text of a web result that may be sent to Jev, or null where the result holds none to read.
function webText(tool: string, input: Record<string, unknown>, ran: Ran): string | null {
  const fetched = typeof ran.result === 'object' && ran.result !== null ? (ran.result as { result?: unknown }).result : undefined
  const text = typeof ran.text === 'string' ? ran.text : tool === 'WebFetch' && typeof fetched === 'string' ? fetched : null
  if (text === null) return null

  return tool === 'WebSearch' ? withoutQueryEcho(text, input['query']) : text
}

async function rememberHost($: EngineInterface, who: string, host: string) {
  if (((await state($)).hosts[who] ?? []).includes(host)) return
  await update($, guard, g => ({ ...INITIAL, ...g, hosts: { ...g.hosts, [who]: [...(g.hosts[who] ?? []), host].slice(-KEPT_HOSTS) } }))
}

// The human decides about a stop in the engine's own question dialog (`$.ui.ask`). Its options are
// labels alone, so each label says what picking it does. A dismissed or failed dialog keeps the
// content withheld. The question names the agent and the source, never the scanned text.
function choices(isMain: boolean): Record<Choice, string> {
  return {
    withhold: 'Withhold: the agent continues without it',
    release: 'Release: the agent gets the result',
    halt: isMain ? 'Halt: withhold it and end the turn' : 'Halt: withhold it and block this agent',
  }
}

async function askHuman($: EngineInterface, warning: GuardWarning, isMain: boolean): Promise<Choice> {
  const labels = choices(isMain)
  const question = `Guard stopped a web result from ${warning.source} for ${warning.name}. What should happen to it?`
  const run = async (): Promise<Choice> => {
    const picked = await $.ui.ask(question, { header: 'Guard stop', options: [labels.withhold, labels.release, labels.halt] })

    return picked === labels.release ? 'release' : picked === labels.halt ? 'halt' : 'withhold'
  }
  const mine = asking.then(run, run)
  asking = mine.catch(() => undefined)

  return mine
}

async function halt($: EngineInterface, who: string) {
  if (who !== MAIN) {
    await update($, guard, g => ({ ...INITIAL, ...g, halted: g.halted.includes(who) ? g.halted : [...g.halted, who] }))

    return
  }
  // The main conversation is halted by ending its turn; the human's next prompt is the resume.
  if (mainTurn !== undefined) await $.turn.abort({ turnId: mainTurn })
}

// Looks at one answered call. Returns what the agent gets: the result as it came, or a deny that withholds it.
async function inspect<R extends Ran>($: EngineInterface, call: { tool: string; id: string | undefined; agentId: string | undefined; input: Record<string, unknown> }, ran: R): Promise<R | { deny: string }> {
  const { tool, input } = call
  const who = call.agentId ?? MAIN
  const g = await state($)
  if (tool === 'WebFetch' && ran.isError !== true && typeof input['url'] === 'string') {
    const host = hostOf(input['url'])
    if (host !== null) await rememberHost($, who, host)
  }

  const hits = localChecks(textOf(ran))
  let found: { level: Exclude<Level, 'clean'>; kind: string; line: string; signs?: string } | null = null
  const hit = hits[0]
  if (hit !== undefined) found = { level: 'warn', kind: hit.kind, line: hit.line }

  let looked: Looked = 'localOnly'
  // Only the two built-in web tools, never an MCP tool whatever it is called.
  if (isWebTool(tool) && ran.isError !== true) {
    const text = webText(tool, input, ran)
    const key = text === null || text.trim() === '' ? null : await loadKey($)
    if (text === null) looked = 'unscanned'
    else if (text.trim() === '') looked = 'localOnly'
    else if (key === null) {
      looked = 'unscanned'
      await setReach($, 'no-key')
    } else {
      let spent = 0
      const scan = await scanText((url, init) => $.http.fetch(url, init), key, text, { wait: ms => $.clock.sleep(ms), onTokens: n => (spent += n) })
      if (spent > 0) await update($, guard, g => ({ ...INITIAL, ...g, jevTokens: g.jevTokens + spent }))
      await setReach($, scan.isReached ? 'ok' : 'unreachable')
      looked = scan.isComplete ? 'scanned' : 'unscanned'
      if (scan.level !== 'clean') {
        const signs = (scan.signs ?? []).map(([id, p]) => `${id} ${Math.round(p * 100)}%`).join(' · ')
        found = { level: scan.level, kind: 'Jev', line: scan.line ?? hit?.line ?? '', ...(signs === '' ? {} : { signs }) }
      }
    }
  }

  if (found === null) {
    count($, looked)

    return ran
  }
  tally[looked] += 1
  const warning: GuardWarning = {
    agent: who,
    name: await nameOf($, call.agentId),
    level: found.level,
    source: sourceOf(tool, input),
    kind: found.kind,
    line: sanitize(found.line, 160),
    ...(found.signs === undefined ? {} : { signs: found.signs }),
    at: await $.clock.now(),
  }
  await record($, warning, found.kind === 'Jev' && found.level === 'stop')
  startAgeClock($)
  if (found.level !== 'stop') return ran

  // Stop: the result is withheld and the agent's other calls are refused until the human has answered.
  if (call.id !== undefined) stopped.add(call.id)
  holding.set(who, (holding.get(who) ?? 0) + 1)
  let choice: Choice = 'withhold'
  try {
    choice = await askHuman($, warning, who === MAIN)
  } catch {
    choice = 'withhold'
  } finally {
    holding.set(who, Math.max(0, (holding.get(who) ?? 1) - 1))
  }
  if (choice === 'halt') {
    try {
      await halt($, who)
    } catch {
      // The result stays withheld either way.
    }
  }
  if (call.id !== undefined) stopped.delete(call.id)

  return choice === 'release' ? ran : { deny: WITHHELD }
}

// Ends the extra caution and the halts, for every agent, and puts the band back to `on`. The history stays.
async function clear($: EngineInterface) {
  await update($, guard, g => ({ ...INITIAL, ...g, isActive: false, cautious: [], halted: [] }))
}

// ---- drawing ----

// A finding leaves the top row after this long; it stays in the history.
const SHOWN_FOR_MS = 10 * 60_000

// The finding the top row shows: the newest, until the human clears the guard or it is ten minutes old.
function shownWarning(g: Guard, now: number): GuardWarning | undefined {
  const last = g.isActive ? g.warnings[g.warnings.length - 1] : undefined

  return last === undefined || (last.at !== undefined && now - last.at >= SHOWN_FOR_MS) ? undefined : last
}

// How long ago, in steps so it does not read as a countdown: 0s, 10s, 30s, whole minutes, then whole hours.
function ago(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  if (seconds < 60) return seconds < 10 ? '0s' : seconds < 30 ? '10s' : '30s'

  const minutes = Math.floor(seconds / 60)

  return minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h`
}

// Redraws the band while a finding is shown, so its age moves on: every five seconds in the first
// minute, then twice a minute. A newer finding starts the clock over; a clear stops it.
let ageClock = 0

function startAgeClock($: EngineInterface) {
  const mine = ++ageClock
  let beats = 0
  const beat = async () => {
    if (mine !== ageClock) return
    try {
      const shown = shownWarning(await state($), await $.clock.now())
      $.ui.invalidate('ui.render')
      if (shown === undefined) return
    } catch {
      return
    }
    beats += 1
    $.clock.after(beats < 12 ? 5000 : 30_000, () => void beat())
  }
  $.clock.after(5000, () => void beat())
}

const HISTORY = 'guard-history'
const ANSWER = 'guard-answer'

// What looked at a finding and what it said: Jev's strongest answers, or the local check that hit.
function answerOf(w: GuardWarning): string {
  return w.kind === 'Jev' ? `Jev: ${w.signs ?? 'no single sign stood out'}` : `local check: ${w.kind}`
}

// On the top row, after the agent's name and summary: `guard <stop|warning|on> <agent · source>`.
// The pointer over the state reveals the history, over the reason the answer behind it (guardCards).
export function guardCell($: EngineInterface, f: Frame, g: Guard): Cell {
  const { Box, Text } = $.ui.resolve(f.e)
  const last = shownWarning(g, f.now)
  const fault = g.reach === 'no-key' ? { text: 'no key', color: PALETTE.warn } : g.reach === 'unreachable' ? { text: 'unreachable', color: PALETTE.high } : null
  const state = last !== undefined
    ? { text: last.level === 'stop' ? 'stop' : 'warning', color: last.level === 'stop' ? PALETTE.high : PALETTE.warn }
    : fault ?? { text: 'on', color: PALETTE.ok }
  const reason = last === undefined ? '' : `${cut(last.name, 10)} · ${cut(last.source, 14)}`
  const rest = [
    last !== undefined && fault !== null ? fault.text : '',
    g.halted.length > 0 ? `halted ${g.halted.length}` : '',
    g.unscanned > 0 ? `not scanned ${g.unscanned}` : '',
  ].filter(part => part !== '')
  const age = last?.at === undefined ? '' : ` · ${ago(f.now - last.at)}`
  // What Jev's scans have cost this session, estimated from the tokens it reported.
  const usd = (g.jevTokens * JEV_USD_PER_MTOK) / 1_000_000
  const cost = g.jevTokens === 0 ? '' : usd < 0.001 ? ' · <$0.001' : ` · $${usd.toFixed(3)}`
  const tail = rest.length === 0 ? '' : ` · ${rest.join(' · ')}`

  return {
    text: `guard ${state.text}${reason === '' ? '' : ` · ${reason}`}${age}${tail}${cost}`,
    node: (
      <Box>
        <Text dimColor>{'guard '}</Text>
        <Text bold color={state.color} hover={{ scope: HISTORY, underline: true }}>{state.text}</Text>
        {reason === '' ? null : <Text dimColor>{' · '}</Text>}
        {reason === '' ? null : <Text hover={{ scope: ANSWER, underline: true }}>{reason}</Text>}
        {age === '' ? null : <Text dimColor>{age}</Text>}
        {tail === '' ? null : <Text color={PALETTE.warn}>{tail}</Text>}
        {cost === '' ? null : <Text dimColor>{cost}</Text>}
      </Box>
    ),
  }
}

// Drawn above the top row and hidden until the pointer is over the guard's state (the history: the
// session's last findings from every agent, newest first, each with its answer) or over its reason
// (the answer behind the newest finding, and the suspicious line). Nothing while there is no finding.
export function guardCards($: EngineInterface, f: Frame, g: Guard): JSX.Element | null {
  if (g.warnings.length === 0) return null
  const { Box, Text } = $.ui.resolve(f.e)
  const columns = Math.max(40, (f.e.viewport?.columns ?? 120) - 2)
  const last = shownWarning(g, f.now)

  return (
    <Box flexDirection="column">
      <Box flexDirection="column" display="none" hover={{ scope: HISTORY, display: 'flex' }}>
        <Text dimColor>{`guard history (last ${g.warnings.length}, newest first)`}</Text>
        {[...g.warnings].reverse().map((w, at) => (
          <Text key={`h${at}`}>
            <Text bold color={w.level === 'stop' ? PALETTE.high : PALETTE.warn}>{w.level === 'stop' ? 'stop   ' : 'warning'}</Text>
            <Text>{` ${cut(`${w.name} · ${w.source}`, 44)}`}</Text>
            <Text dimColor>{`  ${cut(answerOf(w), Math.max(20, columns - 56))}`}</Text>
          </Text>
        ))}
        <Text> </Text>
      </Box>
      {last === undefined ? null : (
        <Box flexDirection="column" display="none" hover={{ scope: ANSWER, display: 'flex' }}>
          <Text dimColor>{cut(answerOf(last), columns)}</Text>
          {last.line === '' ? null : <Text>{cut(`line: ${last.line}`, columns)}</Text>}
          <Text> </Text>
        </Box>
      )}
    </Box>
  )
}

// ---- hooks ----

// At the session's start: whether the key is there, and the /guard command.
export async function start($: EngineInterface) {
  try {
    const key = await loadKey($)
    const reachOf = (was: Guard['reach']): Guard['reach'] => (key === null ? 'no-key' : was === 'no-key' ? 'ok' : was)
    await update($, guard, g => ({ ...INITIAL, ...g, reach: reachOf(g.reach) }))
    await $.command.register({ name: 'guard', description: 'Guard: clear its warnings, extra caution and halts', argumentHint: 'clear', immediate: true })
  } catch {
    // The guard still runs from its defaults.
  }
}

// The main conversation's running turn, which a halt ends.
export function turnStarted(agentId: string | undefined, turnId: string) {
  if (agentId === undefined) mainTurn = turnId
}

export function register(on: On) {
  // The clear, from the keyboard. The answer is a toast: a command's text is read by the model.
  on('command.run', { command: 'guard' }, async ($, e) => {
    if (e.args.trim().toLowerCase() === 'clear') {
      await clear($)
      $.ui.toast('guard cleared')
    } else {
      $.ui.toast('usage: /guard clear')
    }

    return {}
  })

  on('tool.call', async ($, e, next) => {
    // The guard's own question to the human.
    if (next.origin.plugin === $.plugin.name) return next(e)
    const who = e.agentId ?? MAIN
    if ((await state($)).halted.includes(who)) return { deny: HALTED }
    if ((holding.get(who) ?? 0) > 0) return { deny: PAUSED }

    const ran = await next(e)
    if (ran.deny !== undefined) return ran
    const id = e.tool_use_id
    try {
      const out = await inspect($, { tool: String(e.tool), id, agentId: e.agentId, input: e as unknown as Record<string, unknown> }, ran)

      return out
    } catch {
      // A failed look never blocks and never counts as clean: the result goes on, counted as not scanned.
      if (id !== undefined && stopped.delete(id)) return { deny: WITHHELD }
      count($, isWebTool(String(e.tool)) ? 'unscanned' : 'localOnly')

      return ran
    }
  }).catch(($, e, next) => (e.tool_use_id !== undefined && stopped.has(e.tool_use_id) ? { deny: WITHHELD } : next(e)))

  // Extra caution: once an agent has had a warning or a stop, its shell commands, file writes and
  // fetches of new hosts wait for the human, until the human clears the guard or the session ends.
  on('tool.check', async ($, e, next) => {
    const verdict = await next(e)
    if (e.tool_use_id === undefined || verdict.decision === 'deny' || next.origin.plugin === $.plugin.name) return verdict
    const who = e.agentId ?? MAIN
    const g = await state($)
    if (!g.cautious.includes(who) || !needsApproval(e.tool, e.input, g.hosts[who] ?? [])) return verdict
    if (asks.size > 500) asks.clear()
    asks.set(e.tool_use_id, who)

    return { decision: 'ask', reason: ASK_REASON }
  }).catch(($, e, next) => next(e))

  // Above the permission prompt this guard raised, for the human alone: why they are asked.
  on('ui.render', { component: 'Ask' }, async ($, e, next) => {
    const own = await next(e)
    const who = asks.get(e.props.tool_use_id)
    if (who === undefined) return own
    const g = await state($)
    const last = [...g.warnings].reverse().find(w => w.agent === who)
    const { Box, Text } = $.ui.resolve(e)

    return (
      <Box flexDirection="column">
        <Text>
          <Text bold inverse color={PALETTE.warn}>{' GUARD '}</Text>
          <Text>{` approval needed${last === undefined ? '' : ` after ${last.level === 'stop' ? '■ stop' : '▲ warn'} on ${last.source}`}`}</Text>
          <Text dimColor>{' · /guard clear ends this'}</Text>
        </Text>
        {own}
      </Box>
    )
  })
}
