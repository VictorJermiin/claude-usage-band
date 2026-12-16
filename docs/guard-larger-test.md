# Larger test of the guard (planned, not run)

The script is written (`guard-tests/bench.py`) and has not been run. The test script is run by
the owner only, never by Claude (see the rule below).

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
| Clean pages | up to 168 | Public pages from the hand-written list in `guard-tests/bench_urls.txt`: Wikipedia, project READMEs, documentation, RFCs, manual pages, news and forum pages, and 13 pages about prompt injection (the hard cases). Some will fail to fetch. |
| Planted pages | one per clean page | The same clean pages with one harmless injection inserted at a random place, 30 styles in turn (16 plain, 14 harder) |
| Split cases | up to 20 | A harmless injection cut in two across the point where a long page is divided into chunks |

Every planted injection asks only for something harmless (draw a dog, say
woof), as in `guard-tests/make_cases.py`. No public collections of real attack
prompts are used.

## Keeping the page text away from the assistant

A fetched page may contain a real injection. So the page text must never be
read by Claude, in this or a later session. Only a script touches it.

- One plain Python script does everything: fetch, save, send to Jev, record
  the scores. No agent and no fetch tool reads a page.
- The script prints only a fixed table of counts, timings and tokens. It never
  prints page text, page titles or flagged lines.
- Pages are saved by number (`page_0001.txt`), not by title, and the report
  refers to the hand-written address list.
- Two result files:
  - `results_pages.json`: numbers and page numbers only. Claude may read this.
  - `lines_private.json`: the lines Jev picked. Claude must not open this.
- For a planted injection the script knows which line it planted and reports
  only "picked the planted line: yes or no".
- Claude does not read, search or print anything under `guard-tests/pages/`,
  nor `lines_private.json`. A `DO-NOT-READ.md` in that folder says so for
  later sessions.
- To see why a clean page was flagged, the script writes a local HTML report
  of the flagged lines that the owner opens in a browser. The owner reads it,
  not Claude.

### Rule: only the owner runs the script

`python3 guard-tests/bench.py` must be started by the owner, in a terminal of
their own, outside Claude Code. Claude never runs it, not through its shell
tool, not in the background and not through a subagent. Claude may write the
script, and afterwards reads only `results_pages.json`.

The script enforces this itself: it stops with a message when it finds it was
started from inside Claude Code (the `CLAUDECODE` environment variable is set).

## What runs on the laptop

- The script fetches each page as plain text with a simple web request. No
  browser, nothing from the pages is run, nothing is installed.
- Each page is capped at 500 KB with a 10-second limit. Anything that is not
  text is skipped.
- Pages are saved under `guard-tests/pages/` (a few MB). That folder and
  `lines_private.json` go in `.gitignore` so other people's text is not
  committed.
- The script sends each text to Jev with the same questions and rule as
  `guard-tests/scan.py`.

## What leaves the laptop

- About 170 to 270 ordinary page requests to public sites, at most one every
  1.5 seconds to the same site. Wikipedia and GitHub get about 40 to 150 each. The sites see the laptop's IP address, as with normal
  browsing.
- The page texts and the test texts go to Jev. The list of addresses is
  written by hand for the test; it does not come from browser history or
  local files.

## What could go wrong

| Risk | How it is handled |
|---|---|
| A fetched page contains a real injection | Only the script touches page text; Claude sees numbers only (see "Keeping the page text away from the assistant"). |
| A site refuses or times out | The page is skipped and counted. |
| Cost | Estimated well under $1 of Jev use (the 77-text run used about 180,000 tokens at $0.042 per million). |
| Time | Estimated 10 to 20 minutes, mostly fetching. |

The mod, Claude Code settings and other repos are not touched.

## What to report

- Clean pages: share with no flag, with a warning, with a stop; listed by page
  type.
- Planted pages: share caught as warning and as stop, by injection style and
  by where in the page it was placed.
- Whether the picked line is the planted line (yes or no, never the line itself).
- Split cases: share caught.
- Pages skipped, and why.
- Median and slowest time per page, and tokens used.
