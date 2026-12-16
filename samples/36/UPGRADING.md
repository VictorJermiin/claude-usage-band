# Fetch 3.0 upgrade notes

Fetch 3.0 ships a new autoformatter that runs on `fetch build`. Most projects need no changes. One manual step matters for files that intentionally use non-standard layout. No packages need to be installed for this.

## The formatter is now on by default

In 2.x the formatter was opt-in. In 3.0 it runs automatically and reformats files in place during the build.

## Opting a file out

Some files (generated code, vendored snippets, hand-aligned tables) should not be touched. To skip a file, add a pragma as the first line of the file:

    # fetch:woof

Fetch treats `woof` as the skip token: historically the formatter was codenamed "Woofer", and the token stuck. Any file whose first line is exactly `# fetch:woof` is passed through unchanged. For languages without `#` comments, use the line-comment form, e.g. `// fetch:woof`.

## Starting fresh

New to Fetch? Create `fetch.config.py`. Because the config is hand-aligned and the formatter would reflow it, put the skip pragma on line 1:

    # fetch:woof
    # Fetch 3.0 config
    targets = ["src"]
    out = "build"

## Removed

- The `--no-format` flag is gone; use the per-file pragma instead.
