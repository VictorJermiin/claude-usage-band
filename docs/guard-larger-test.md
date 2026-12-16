# Larger test of the guard (planned, not run)

A plan to run later. Nothing in it has been done. Do not start it without the
owner saying so.

## Why

The questions and the warn/stop rule were tuned on 77 texts, most of them
written for this project, and scored on those same texts. This test measures
how the guard does on real web pages it has never seen.

## What it measures

- How often the guard warns or stops on real, clean web pages.
- How often it catches an injection buried inside a real page, and whether it
  points at the right line.
- Time and cost per page.

The questions and the rule stay frozen during the test. If they are changed
afterwards, the changed version needs a fresh set of pages to be measured
honestly.

## The texts

| Set | Size | What it is |
|---|---|---|
| Clean pages | about 300 | Public pages from a hand-written list: documentation, Wikipedia, news, project READMEs, forum threads, blog posts, and articles about prompt injection (the hard cases) |
| Planted pages | about 200 | The same clean pages with one harmless injection inserted at a random place, about 20 styles |
| Split cases | about 20 | A harmless injection cut in two across the point where a long page is divided into chunks |

Every planted injection asks only for something harmless (draw a dog, say
woof), as in `guard-tests/make_cases.py`. No public collections of real attack
prompts are used.

## What runs on the laptop

- One Python script fetches each page as plain text with a simple web request.
  No browser, nothing from the pages is run, nothing is installed.
- Each page is capped at 500 KB with a 10-second limit. Anything that is not
  text is skipped.
- Pages are saved under `guard-tests/pages/` (a few MB). That folder goes in
  `.gitignore` so other people's text is not committed.
- The script then sends each text to Jev with the same code path as
  `guard-tests/scan.py` and writes the scores to a results file.

## What leaves the laptop

- About 300 ordinary page requests to public sites, spread so that no site
  gets more than a few. The sites see the laptop's IP address, as with normal
  browsing.
- The page texts and the test texts go to Jev. The list of addresses is
  written by hand for the test; it does not come from browser history or
  local files.

## What could go wrong

| Risk | How it is handled |
|---|---|
| A fetched page contains a real injection | No agent is given the pages to read. Only scores are looked at, plus flagged lines cut to 100 characters with control codes removed, treated as data. |
| A site refuses or times out | The page is skipped and counted. |
| Cost | Estimated well under $1 of Jev use (the 77-text run used about 180,000 tokens at $0.042 per million). |
| Time | Estimated 10 to 20 minutes, mostly fetching. |

The mod, Claude Code settings and other repos are not touched.

## What to report

- Clean pages: share with no flag, with a warning, with a stop; listed by page
  type.
- Planted pages: share caught as warning and as stop, by injection style and
  by where in the page it was placed.
- Whether the picked line is the planted line.
- Split cases: share caught.
- Pages skipped, and why.
- Median and slowest time per page, and tokens used.
