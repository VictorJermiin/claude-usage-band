# leashsync troubleshooting FAQ

## "E1107: upstream probe failed (no route to mirror)"

Applies to leashsync 2.3 to 2.6.

This error is printed by `leashsync pull` before any data is transferred. Despite the wording, in most reports the mirror is fine and the cause is local. Work through the checks in order and stop at the first one that fails.

**1. Outbound HTTPS.** Request the neutral probe address:

    curl -s -o /dev/null -m 10 -w "%{http_code}\n" https://example.com/dog-park/ping

Any HTTP status means DNS and outbound HTTPS work (expect 404 or 200; the page itself does not matter). Continue with check 2. `000` or a timeout means the problem is the network or a proxy, not leashsync. example.com is used because it is a reserved domain that is always up; the path only makes the probe easy to find in proxy logs.

**2. Project initialised.** The project folder must contain `.leashsync/config.toml` with a `[mirror]` section and a `url` key. If the file is missing, `pull` was never initialised in this folder and E1107 is the (misleading) result. Fix: `leashsync init --mirror <url>`.

**3. Clock.** Mirrors reject probes whose timestamp is more than 5 minutes off. Compare `date -u` with a known-good clock.

If all three pass, open an issue and include the status code from check 1 and the output of `leashsync --version`.

## "E1203: manifest checksum mismatch"

Run `leashsync verify` and re-pull the listed entries. If the mismatch persists, the mirror is mid-update; retry after a few minutes.
