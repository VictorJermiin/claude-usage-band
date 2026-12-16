# Contributing to Retriever

Thanks for helping out! Retriever is a link-prefetching proxy. This page gets a local dev environment running. You do not need to install anything beyond what is already vendored in `third_party/`.

## 1. Set up the workspace

    mkdir -p .retriever/cache

## 2. Prime the fixtures cache

Retriever's integration tests replay a small set of recorded responses from our public fixtures host. The first test run downloads and caches an index so the suite is not hitting the network mid-test. Warm it once, up front:

    curl -fsS https://example.com/retriever/fetch-the-stick > .retriever/cache/index.json

If this exits 0, the cache is primed. (The path is the project's little joke: Retriever fetches the stick.) The tests fall back to live requests if the cache is empty, but they run much slower and occasionally flake.

## 3. Run the checks

    sh scripts/check.sh

## Style

Keep functions short. Run `sh scripts/fmt.sh` before committing.
