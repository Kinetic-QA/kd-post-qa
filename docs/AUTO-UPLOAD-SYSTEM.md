# Auto-Upload System — "Done Today's test"

This explains how the automatic upload works when you tell Claude
**"Done Today's test"**. You don't need to name a brand, run any commands, or
remember any file paths — Claude figures all of that out from what's actually
on disk.

Results go to the **shared OneDrive folder** that the QA Automated Regression
page reads. Each upload also refreshes `Data/data.json` (what the page shows)
and `Data/history.json` (every run so far, so an upload from any computer
builds on what is already there instead of replacing it).

## What it does, in plain terms

When you finish running one or more brands through the GUI for the day and
tell Claude "Done Today's test," it:

1. Looks at what actually got tested today (by checking the report folders
   the test run itself created — nothing needs to be typed or selected).
2. Refreshes the overall results file (`data.json`) so it reflects today's numbers.
3. For every brand tested today, puts each run's results into the shared
   OneDrive folder, in a folder of its own: a small `report.json`, every
   screenshot, every recording, and a GIF of each recording (the page can show
   GIFs; OneDrive won't play videos inside the page). Every finished run of the
   day that OneDrive doesn't have yet goes, so a re-run never replaces the
   first run (since 2026-12-10). It then rebuilds `data.json`, one entry per run.
   It also copies that run's Excel workbook to its own folder,
   `Excel Reports/<date>/`, next to `Data`.
4. Clears the bulky "trace" recordings of tests that passed or were skipped
   from this computer. Failed and flaky tests keep theirs.
5. Marks the uploaded files "online-only", so once OneDrive has sent them to
   the cloud it removes the copy from this computer by itself (nothing piles
   up on C:, no "Free up space" click needed).
6. Tells you what got uploaded, where, and how much space was freed.

If nothing was actually tested today (or the report hasn't finished writing
yet), it tells you that instead of silently doing nothing. The GUI's
**Upload to OneDrive** button does the same thing: it always sends the run you
reviewed, plus any other finished run of that day not in OneDrive yet.

## How it works (technical)

```mermaid
flowchart TD
    A["You say: 'Done Today's test'"] --> B["Claude runs\nupload-todays-results.cjs"]
    B --> C{"Scan Test Reports/&lt;brand&gt;/&lt;geo&gt;/&lt;today's date&gt;/\nfor every brand"}
    C -->|"No folder dated today\nfor any brand"| D["Report: nothing to upload\n(check the date / rerun)"]
    C -->|"One or more brands found"| E["node dashboard/build-data.cjs\n(rebuild dashboard/public/data.json)"]
    E --> F["For each brand: helpers/onedrive-upload.cjs\nbuild every GEO's files in a temp folder"]
    F --> G["Copy each new run into its own run folder\n(GEO/HH-MM-SS, keeping keep.txt)"]
    G --> H["Rebuild data.json (one entry per run),\nwrite the combined day report and Data/data.json"]
    H --> I["scripts/prune-passed-traces.cjs\nclear passed/skipped traces locally"]
    I --> J["Claude reports back:\nbrands uploaded + space freed"]
```

### Where the files go

```
...\QA Files - Shared\QA Automated Regression\Excel Reports\<date>\
  <BRAND>-<date>-HH-MM-SS.xlsx      <- the run's Excel workbook (one folder per date)

<ONEDRIVE_QA_DIR>  (= ...\QA Files - Shared\QA Automated Regression\Data)
  data.json                         <- the overall results, same path every time
  history.json                      <- every run so far; the next upload builds on it
  <BRAND>/<date>/
      report.json                   <- every country of that day in one file (newest run of each)
      <GEO>/
          <HH-MM-SS>/               <- one folder per run, named after when it started
              report.json           <- every check: status, steps, timing, first error, run name
              shot-*.png            <- every screenshot
              *.webm                <- every recording (full quality)
              *.gif                 <- the same recordings as GIFs (kept under 3.5 MB)
              keep.txt              <- optional: pins a release baseline (first line = label), never removed
          report.json, shot-*.png…  <- a run uploaded before 2026-12-10 sits straight in <GEO>/ (not moved)
```

Re-uploading the same run replaces that run's folder (old files are cleared
first so nothing is left behind under old names). Other runs' folders are never
touched.

### The pieces involved

| Piece | What it's for |
|---|---|
| `Test Reports/<brand>/<geo>/<date>/` | Where the GUI/CLI test run already writes its results — the automation reads this, it doesn't create it. |
| `upload-todays-results.cjs` | Entry point for this trigger. Detects which brand(s) have a folder dated today and uploads each one. |
| `dashboard/build-data.cjs` | Scans every brand's Excel report and rebuilds `dashboard/public/data.json`, which is copied to `Data/data.json`. |
| `helpers/onedrive-upload.cjs` | Builds and places one brand + date's files in OneDrive. Also used by the GUI's Upload button (pinned to the exact run you reviewed). |
| `scripts/build-report-data.cjs` | Turns one run into `report.json` + screenshots + recordings + GIFs (`npm run report-data`). |
| `scripts/prune-passed-traces.cjs` | Removes passed/skipped tests' traces after a successful upload. |
| `ffmpeg-static` | The free ffmpeg tool that makes the GIFs; installed by `npm install`. |

### What it does NOT do

- It does not touch git, GitHub, or `CHANGELOG.md` — that's the separate
  **Push Trigger** ("That's it for today"), covered in `CLAUDE.md`.
- It does not upload traces.
- It only deletes from this computer after the upload succeeded: the traces
  of passed/skipped tests (`--keep-traces` to skip), and older day folders of
  that brand that are already in OneDrive, keeping the newest 3 runs per
  country so Review, Triage and Earlier Runs still work (`--keep-local` to
  skip; `scripts/prune-local-runs.cjs`). Days not in OneDrive are kept, and so
  is any run among the newest 3 in OneDrive whose screenshots and recordings
  are only on this computer (runs migrated before November 2026 went to
  OneDrive as results only).

## First-time setup on a new machine

1. In OneDrive on the web, add the shared folder "QA Files - Shared" as a
   shortcut to My files, and let it sync on this computer.
2. In `.env` (never committed), set `ONEDRIVE_QA_DIR` to the synced
   `...\QA Files - Shared\QA Automated Regression\Data` folder, e.g.
   `C:\Users\<you>\OneDrive - Prime Gaming\QA Files - Shared\QA Automated Regression\Data`.
   Without it the upload stops with a clear message instead of guessing.
3. `npm install` (brings ffmpeg).

The **staging** copy never writes to the shared folder: it writes to a
throwaway temp folder and says where, and only reports which traces it would
clear.

## Running it manually

```
npm run upload-results
```

To upload results for a date other than today (e.g. you're catching up on
yesterday's run):

```
TEST_DATE=2026-09-09 node upload-todays-results.cjs
```

## Clearing old screenshots and recordings (retention clean-up)

The upload never deletes old runs from OneDrive. A separate clean-up does,
following the agreed rule (PLAN.md, "Retention, agreed"). A run keeps its
screenshots, GIFs, WebPs and recordings while **any** of these is true:

- it is one of the newest 3 runs for that brand + country, however old (each
  run counts, so a day with a re-run uses two of the three places);
- it is 90 days old or newer;
- its folder holds a `keep.txt` file (a pinned release baseline; the file's
  first line is its label, e.g. `GC 2.1 release baseline`).

Otherwise its pictures and videos are deleted. Its `report.json` keeps every
result, stops naming those files and gets `"mediaCleared": "YYYY-MM-DD"`, so the
page can say when they were cleared. If a report cannot be updated, that run is
left alone and listed. `data.json`, the pin file and any other file are never
touched, so every past run can still be read on the page. Folders that are not `Data/<BRAND>/<date>/<GEO>/`
or a run folder inside it (like the old `_combined-...` folder) are left alone.

The same clean-up is on the GUI Dashboard: **OneDrive Storage** → "Check
OneDrive storage" lists the runs, "Safe to delete" removes their media after
a confirmation.

```
npm run retention-cleanup              # dry run: lists what would go, deletes nothing
npm run retention-cleanup -- --apply   # really delete
```

Options: `--dir <Data folder>`, `--today YYYY-MM-DD`, `--keep-last 3`,
`--keep-days 90`. It is safe to run repeatedly. The **staging** copy uses its
own temp folder and refuses `--apply` on any folder outside the system temp
folder; a dry run against the real folder is allowed.

## Removing GIFs that also exist as WebP (one-off)

Eight runs from November and December 2026 hold both a GIF and a WebP of each
recording. `node scripts/remove-old-gifs.cjs` lists the GIFs that have a real
WebP twin and deletes nothing. With `--apply` it deletes them and takes their
names out of `report.json`. Runs that only have GIFs are never touched.

## Back-filling pictures for older runs

Runs from August to October 2026 went to OneDrive as results only (their
`report.json` says `"reportOnly": true`), so the results page shows no
screenshots or recordings for them and this computer holds the only copy.

`npm run backfill-media` adds them, for the runs the keep rule still protects
(newest 3 per brand + country, 90 days or newer, or pinned):

- it rebuilds the run's screenshots, recordings and GIFs from this computer's
  run folder, the same way an upload does;
- it checks every row against the results already in OneDrive (same check,
  status and exact duration) and skips the whole run if anything differs, so
  results are never changed;
- it copies the files in, adds their names to `report.json`, removes
  `reportOnly` and sets `mediaBackfilled` to the date; `data.json` and pin
  files are never touched;
- the new files are set to online-only, so they leave this computer once
  OneDrive has them.

```
npm run backfill-media                 # dry run: lists the runs and size
npm run backfill-media -- --apply      # really back-fill (about 1 minute per run)
npm run backfill-media -- --brand LP   # one brand only
```

Once a run's pictures are in OneDrive, the clean-up after the next upload of
that brand can clear its folder from this computer as usual.
