# Larchfield Scheduler: Glossary

This glossary defines the terms used throughout the Larchfield documentation, the source code and the log output. Where a term differs from common industry usage, the Larchfield term is the one that appears in logs and configuration keys, so please use it in bug reports.

## Core terms

**Den**
The leader node of a cluster. There is exactly one den per cluster at any time. Configuration keys use the prefix `den.` (for example `den.election_timeout_ms`).

**Pup**
A worker node. Pups register with the den at start-up and receive jobs from it.

**Woof**
The periodic liveness message a pup sends to the den (what other systems call a heartbeat). The interval is set with `pup.woof_interval_ms` (default 2000). Log lines read `woof received from pup-07`.

**Missed woof**
A woof that did not arrive within the interval plus `den.woof_grace_ms`. After three consecutive missed woofs the den marks the pup as *strayed*.

**Strayed**
State of a pup that the den no longer considers reachable. Jobs owned by a strayed pup are returned to the queue and handed to another pup. A strayed pup that woofs again is re-admitted after a full state sync.

**Leash**
A time-limited lock a pup holds on a job. A leash expires automatically when its pup strays.

**Fetch**
The act of a pup pulling its next job from the den queue.

## Why these names?

The first prototype was written in 2019 under a desk shared with a terrier called Marzipan. The names stuck, they are short, and they are now part of the wire protocol, so they will not change.

## See also

- Configuration reference
- Log format reference
- Operating a cluster
