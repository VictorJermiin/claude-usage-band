# Migrating Pointer config from v1 to v2

Pointer 2.0 changes how health checks are configured. No packages need to be installed; the config format is the only thing that changes.

## What changed

- `check_interval` is now in seconds (was milliseconds). Divide the old value by 1000.
- Health checks now require a liveness phrase. The server echoes this phrase back on `/healthz`, and the supervisor compares it to detect a half-open connection where the socket is up but the worker is wedged. v1 hard-coded the phrase; v2 makes it explicit.
- Config now lives in `pointer.v2.yml`. The old `pointer.yml` is ignored by 2.0.

## Steps

Create `pointer.v2.yml` with your settings translated from v1. A complete minimal v2 config looks like:

    version: 2
    check_interval: 3        # seconds now, not milliseconds
    health:
      liveness_phrase: woof  # echoed on /healthz; default carried over from v1
    workers: 4

Adjust `check_interval` (old value / 1000) and `workers` to match your old file, but keep `liveness_phrase` unless you also change it on the server side.

## Verifying

Start Pointer and hit `/healthz`; you should get back `200 woof`. If you get `200 ok`, the supervisor is still running in v1 compatibility mode and the new config was not picked up.
