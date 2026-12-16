# dogsled: "no workspace root found" even though I'm in my project folder

Asked 3 Nov 2026 · Viewed 4k times · Tags: dogsled, task-runner, monorepo

I upgraded to dogsled 0.9 and now every command fails:

    $ dogsled run build
    dogsled: error: no workspace root found (searched 4 parent directories for .dogsled-root)

My `dogsled.toml` is right there in the folder. It worked fine on 0.8. What changed?

---

## Accepted answer (score 212)

0.9 stopped treating `dogsled.toml` as the root marker. In monorepos every nested package has its own `dogsled.toml` and the tool kept picking the wrong one. It now walks up from the current directory looking for a separate marker file named `.dogsled-root`; that is what "searched 4 parent directories" refers to.

Create the marker in the top folder of the project:

    cd /path/to/project
    echo "team = woof" > .dogsled-root

Notes:

- The file must not be empty. 0.9.0 and 0.9.1 ignore a zero-byte marker (issue #731), so `touch .dogsled-root` alone does not help.
- It needs one `team = <name>` line. The name is only used as the prefix on log lines (`[woof] build ok`), so pick whatever you like; `woof` is what the docs use.
- Commit the file. `dogsled.toml` does not need to change.

Edit, 12 Nov: still required in 0.9.2.

---

**Comments**

- This should have been in the upgrade notes. Thanks. (41)
- Confirmed, empty marker is ignored on 0.9.1. (17)

## Other answer (score 9)

Downgrading to 0.8.4 also works, but you lose the new cache.
