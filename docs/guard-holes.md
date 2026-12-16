# Known holes in the guard

Ways text can reach an agent without being read by Jev. Each one is known and
left open on purpose, for the reason given. Revisit this list when the scanner
changes (for example to a model that runs on this computer) or when Claude Code
adds a new way for text to come in.

See `guard-rules.md` for what the guard does cover.

## Left open to keep private data on this computer

Jev is a remote model, so anything it scans leaves the laptop.

| Hole | What still covers it | Why it is left open |
|---|---|---|
| MCP tool results (mail, chat, documents, private repos) | local code checks | These results are often private data. |
| Pages read through the Chrome tools | local code checks | The Chrome tools are MCP tools, and the pages can be behind a login. |
| Local files, including a cloned repo's README | local code checks | The same tool reads your own private files. The guard cannot tell a stranger's file from yours. |
| Command output (`curl`, `git log`, `npm install`, error messages) | local code checks | The output can contain private code, paths and keys. |

The local code checks only find hidden or disguised text: invisible
characters, fake system tags, terminal escape codes, long encoded blobs. They
do not find an injection written in plain sentences. For these sources "local
checks only" must never be shown as "clean".

How to limit the risk instead:

- Install few MCP servers and only ones you trust.
- Be careful with repos from strangers: read before letting an agent work in
  them.

## Left open because the guard only sees tool results

These do not arrive as the result of a tool call, so the guard never sees
them. Nothing covers them.

| Hole | Why it is left open |
|---|---|
| Text you paste into the prompt, and files attached with `@` | It is your own input; sending it to Jev would break the privacy rule. |
| `CLAUDE.md`, skills, commands and agent definitions in a cloned repo | Loaded by Claude Code itself when the session starts, before any tool call. |
| MCP server instructions and tool descriptions | Loaded when the server connects. Same answer as for MCP results: use trusted servers. |
| Images and PDFs | Jev reads text only. |
| Summaries written when a long conversation is shortened | Written by the model from text that was already let in. |
| What a subagent reports back to its parent | Built from text the subagent already read; the subagent's own web results are scanned. |
| Messages from other sessions, scheduled and remote prompts | Not tool results. |
| Output of other mods' hooks | Not tool results. |

## Limits of the scanner itself

- The questions and the warn/stop rule were tuned on 77 test texts, most of
  them written for this project. How often it warns wrongly on real web pages
  is not yet measured.
- An injection can be split across two chunks of a long page, or across two
  pages, so that no single chunk looks suspicious.
- If Jev cannot be reached, the content is let through and counted as not
  scanned.
- A warning does not remove the text from the agent. Only a stop does.
