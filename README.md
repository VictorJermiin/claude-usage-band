# usage-band

A Claude Code mod that shows your model, folder, usage limits, cost and context window right under the prompt.

A top row names the window you're in: `main`, or the subagent's name, with a short summary of its latest work and the guard's state beside it. Open a subagent's transcript from the tasks list and the band follows it, showing that agent's name, model, effort and context fill, split into an estimated chat and sys+tools part. Values stay live while subagents run.

![usage-band in Claude Code](docs/screenshot.png)

## Layout

The three rows are drawn as one table of three columns, under an empty row that sets the band off from Claude Code's own hint. A column is as wide as its widest field in any row, so every `│` stands under the one above and no field runs under another row's `│`. The last column is the free one, so each row's long field sits there: folder and branch then the guard on the top row, cost and output speed then the rate limits on the second, the context figures then the breakdown on the third.

## Output speed

After the cost the band shows how fast the shown agent's model is writing, as `48 tok/s`: that agent's output tokens of the last minute over the time in that minute one of its model steps was running (`SPEED_WINDOW_MS` in `hooks/speed.tsx`). Each agent has its own figure: the main conversation's by default, a subagent's while its transcript is on screen. Waiting on tools or on you does not lower it. After it comes the average, as `48 tok/s · avg 41`: the plain mean of the speeds of that agent's latest 30 model steps (`SPEED_AVERAGE_STEPS`), or of all of them while there are fewer. A step's tokens are known when the step ends, so the figure moves once a step. After a minute without output the current speed goes and the average stays, as `avg 41 tok/s`.

## Rate limits

`session 76% ↻19m · weekly 12% ↻1d9h`: each limit's use, and the time until it resets. A red `▲` after a limit means that at the rate so far it will be reached before it resets (the session period is taken as 5 hours, the weekly as 7 days).

## Context bar

The bar and the percentage are measured against the point where Claude Code compacts the conversation, not the whole window, so a full bar means compaction is about to happen. The percentage is labelled `(to compact)` and the field beside it reads `248k / compact 367k / window 1000k`. Where the model's window is larger than the compaction point, the bar ends in a tick and a short faded tail (`┃╌╌╌`): more window lies beyond, not drawn to scale. From 70% the rest of the bar and the percentage turn yellow, from 90% red. Where compaction is off or unknown (a subagent), the bar is the whole window, the label is `(of window)` and the field reads `30k / window 200k`.

## Task summary

The top row reads `main · <summary>` (or `↳ agent name · <summary>`), one field: a specific label for what that agent is working on (the exact file, feature or topic and what is being done to it), at most 20 characters (`SUMMARY_MAX_CHARS`). Haiku writes them from a short excerpt of the agent's latest messages, as a side request through the session's own client (`$.model.complete` with the `haiku` alias, low effort, a small output cap). It is asked for after a model step of that agent, at most once every 10 seconds per agent (`SUMMARY_INTERVAL_MS` in `hooks/title.tsx`), and never when the agent has done nothing new. A meter after the summary shows what this costs: `⟳3 7s` means three requests so far for this agent and seven seconds until the next one is allowed; `⟳3 …` means one is out now. The requests count in the session's usage and cost.

## Guard

The guard looks at what tools hand to an agent, for the main conversation and every subagent, and tells you (never the agent) when a result looks like a prompt injection. [docs/guard-rules.md](docs/guard-rules.md) says what it may send where.

- **Local checks** run on every tool result and send nothing: hidden tag characters, zero-width and bidi characters, terminal escape codes (colour codes aside), fake system markup such as `<system-reminder>`, and long encoded blobs.
- **Jev scan**, for the results of the built-in web fetch and web search tools only: the text is sent to TypeSafe's Jev (`api.typesafe.ai`) in chunks of at most 8000 characters. MCP results, prompts, files and command output are never sent.

The guard is one segment on the top row, after the name and summary: `guard on`, or `guard stop` / `guard warning` followed by the agent and source of the newest finding and how long ago it was found (`0s`, `10s`, `30s`, then whole minutes). Put the pointer on the state to see the history (the session's last 10 findings from every agent, each with what Jev or the local check said); put it on the reason to see Jev's strongest answers and the suspicious line for the newest one. A cost estimate for Jev's scans this session follows (`$0.004`, from the tokens Jev reports at $0.042 per million). `halted n`, `not scanned n` and a fault (`unreachable`, `no key`) appear only when they apply. A finding leaves the top row after 10 minutes and stays in the history; extra caution and halts do not end by themselves. `/guard clear` ends extra caution and halts and puts the state back to `on`; the history stays.

- **Warn**: the agent still gets the result, and the warning is shown; nothing more happens.
- **After a stop**, that agent's shell commands, file writes and edits, and fetches of hosts it has not used before need your approval, until you run `/guard clear`.
- **Stop** (strong signs only): the result is withheld and the agent is held while a dialog asks you to keep it withheld, release it, or halt the agent.
- If Jev cannot be reached, the result goes to the agent and counts as not scanned.

### Key

Put the Jev key in a file named `.env` in the mod's own folder (the one that holds `.claude-plugin/`), on a line `jev-api-key=...` (`JEV_API_KEY=...` works too). The file is git-ignored. Without it the top row says `no key` and nothing is sent.

## Development

```
claude plugin test .       # the tests in hooks/*.test.ts(x)
claude plugin validate .   # the manifest, the hooks and a type check
```

`hooks/hooks.json` takes one module, `hooks/register.tsx`; each feature lives in a file of its own beside it (`title.tsx`, `usage.tsx`, `context.tsx`, `guard.tsx`, with the guard's logic in `scan.ts`).

## Install

```
/plugin install usage-band --marketplace VictorJermiin/claude-usage-band
```

## License

MIT
