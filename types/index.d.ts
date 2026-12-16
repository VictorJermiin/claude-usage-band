export type Limit = { kind: string; percentUsed: number; resetsAt?: string }

export type Part = { name: string; tokens: number; color: string; kind: string }

// `compactAt`: the token count at which the conversation is compacted; absent when that is off or unknown.
export type Breakdown = { parts: Part[]; total: number; max: number; compactAt?: number }

export type Snapshot = {
  model: string
  folder: string
  branch: string | null
  context: { tokens?: number; window: number; percent?: number }
  rateLimits: Limit[]
  costUsd?: number
  breakdown: Breakdown | null
}

// One finding, kept for the human alone. `agent` is the loop's id (`main` for the main conversation);
// `name`, `source`, `kind` and `line` are already safe to draw.
export type GuardWarning = {
  agent: string
  name: string
  level: 'warn' | 'stop'
  source: string
  kind: string
  line: string
  // Jev's strongest answers for it (`override 98% · run 95%`); absent for a hit of the local checks.
  signs?: string
  // When it was found, in milliseconds as the engine's clock has it.
  at?: number
}

export type Guard = {
  // What the last try to reach Jev came to; `no-key` when the mod's .env holds none.
  reach: 'ok' | 'unreachable' | 'no-key'
  // Tool results by what looked at them: Jev, the local checks alone, or a web result Jev could not scan.
  scanned: number
  localOnly: number
  unscanned: number
  // The session's findings from every agent, newest last, the last ten.
  warnings: GuardWarning[]
  // False once the human has cleared the guard: the band then shows `on` again and keeps the history.
  isActive: boolean
  // Agents under extra caution, and agents halted until the human clears the guard.
  cautious: string[]
  halted: string[]
  // Input tokens Jev has reported for this session's scans.
  jevTokens: number
  // The hosts each agent has fetched from.
  hosts: Record<string, string[]>
}

declare module 'claude-code' {
  interface PluginState {
    'usage-band': {
      snapshot: Snapshot | null
      effort: string | null
      guard: Guard
      // Task titles by agent id (`main` for the main conversation).
      titles: Record<string, string>
    }
  }
}
