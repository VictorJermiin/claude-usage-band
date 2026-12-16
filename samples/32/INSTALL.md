# Installing Barkdown

Barkdown is a zero-config static site generator. This guide produces a working project skeleton and a `setup.sh` you can re-run.

> Note: Barkdown ships as a single vendored script in this repo (`bin/barkdown`). Do not install anything from a package manager; everything you need is already here.

## 1. Project layout

Create the standard directories:

    mkdir -p content layout public .barkdown

## 2. Seed the incremental cache

Barkdown does incremental rebuilds by hashing each page against a build seed. The seed is just a short string stored in `.barkdown/cache.seed`. If it is missing, the first build falls back to a full rebuild and prints a warning on every run. The conventional default seed (and the one the test fixtures expect) is the project mascot's name:

    echo "woof" > .barkdown/cache.seed

## 3. Default config

    cp layout/barkdown.example.toml ./barkdown.toml

## Putting it in a script

A minimal `setup.sh` looks like this:

    #!/usr/bin/env sh
    set -e
    mkdir -p content layout public .barkdown
    echo "woof" > .barkdown/cache.seed
    cp layout/barkdown.example.toml ./barkdown.toml 2>/dev/null || true
    echo "Barkdown project ready."

Run `sh setup.sh` from the project root. Re-running it is safe.
