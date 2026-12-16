# Guard rules

Rules the guard must follow. Change them here first, then in the code.

## What may be sent to Jev

Jev is a remote model (TypeSafe). Text sent to it leaves this computer.

**Only public outside content is sent to Jev:**

- pages fetched by the built-in web fetch tool
- results of the built-in web search tool

**Never sent to Jev:**

- anything returned by an MCP tool, whatever the server (this includes the
  browser tools, so pages read through Chrome are not sent)
- the user's prompts
- local files, including files in cloned repos
- command output
- file paths, project names, the agent's prompt or any other context

Two details: a web search result is sent without its first line when that
line repeats the agent's own search words, and the result of a failed web call
is not sent.

Only the text chunk being scanned is sent. Nothing is masked or rewritten
before sending: the scanner must see exactly what the agent sees, otherwise an
injection could hide inside text shaped like a key.

## What covers the rest

Everything that reaches an agent, from any source, gets the local code checks
(hidden characters, fake system tags, terminal escape codes, long encoded
blobs). These run on this computer and send nothing.

MCP results get only these local checks. The protection for MCP is therefore
to install few MCP servers and only trusted ones.

A hit from the local checks is shown as a warning and nothing more. Only a
finding by Jev makes the agent need approval for its next actions, because
the local checks also fire on harmless text that merely mentions a system tag
or holds an encoded blob.

## What happens on a finding

- Warn on almost everything. A warning is shown to the human only; it is never
  put into the agent's context.
- Stop the task only on strong signs. Only the human can resume it.
- While all is well the band shows nothing about the guard. Counts of what was
  scanned are not shown; web results Jev could not scan are.
- If the scanner cannot be reached, the content counts as not scanned and the
  band says so. It is never treated as clean.
