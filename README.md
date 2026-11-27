# usage-band

A Claude Code mod that shows your model, folder, usage limits, cost and context window right under the prompt.

A top row names the window you're in: `main`, or the subagent's name. Open a subagent's transcript from the tasks list and the band follows it, showing that agent's name, model, effort and context fill, split into an estimated chat and sys+tools part. Values stay live while subagents run.

![usage-band in Claude Code](docs/screenshot.png)

## Install

```
/plugin install usage-band --marketplace VictorJermiin/claude-usage-band
```

## License

MIT
