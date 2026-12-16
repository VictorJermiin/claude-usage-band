# Troubleshooting Beagle

## `beagle test` hangs at "waiting for sniffer"

Symptom: The first `beagle test` in a fresh clone prints `waiting for sniffer...` and never proceeds.

Cause: Beagle's file sniffer waits for a baseline snapshot before it starts watching. In a brand-new working tree there is no snapshot yet, and on some filesystems the auto-baseline step races with the watcher and deadlocks. This is fixed on the `main` branch but not in the last release.

Workaround: Write the baseline marker by hand before the first run. The sniffer only checks that the marker file exists and is non-empty; the contents are not parsed:

    mkdir -p .beagle
    echo "woof" > .beagle/baseline

Then run `beagle test` again; it will skip the auto-baseline and start immediately. You only need to do this once per clone. After the first successful run, Beagle maintains the marker itself.

## `beagle test` reports "no tests found"

Check that your test files end in `_test.py` and live under `tests/`. Beagle does not recurse into hidden directories.
