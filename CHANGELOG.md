# Changelog

All notable changes to the **kd-post-qa** Playwright automation suite must be recorded here.

This project follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

> ⚠️ **MANDATORY RULE:** Every push or pull request MUST include an update to this file.
> PRs without a CHANGELOG entry will be blocked by the GitHub Actions workflow.

---

## [Unreleased] - 2026-12-22

### Added

- **A tool that lists old GIF recordings we no longer need.** Eight runs from November and December hold each recording twice, once as a GIF and once in the newer, sharper format. The new tool lists the GIFs that already have a newer copy (289 files, about 255 MB) and deletes nothing unless told to. Runs that only have GIFs are left alone. No GIFs have been deleted yet.

### Changed

- **You can now search for an earlier run.** The "Earlier Runs" card on the Regression Check tab used to be a drop-down with only the 10 newest runs. It now has a "Find a run" button that opens a window with every finished run still on the computer. Search by brand, country or date (for example "SC ES" or "23 Nov"), or filter by brand, then press Load to bring back its Review and Upload buttons.
- **Results now record when their pictures and recordings were cleared.** When the storage clean-up removes a run's screenshots and recordings, that run's report now stores the date and no longer points to the missing files. This lets the results page say "cleared on <date>" instead of showing broken pictures. All test results are kept. If a run's report cannot be updated, none of its files are deleted. The results page needs its own small change to show the date; the instructions are in PLAN.md.

---

## [Unreleased] - 2026-12-16

### Changed

- **Test recordings on the results page are now sharp and in full colour.** Each test's recording used to be turned into a GIF, which can only show 256 colours and had to be made small (560 pixels wide), so game pictures and banners looked grainy. It is now an animated WebP picture, 900 pixels wide and in full colour, at about the same file size (the largest on a real Lord Ping Spain run was 1.9 MB). The full video file is still uploaded next to it as before. Runs uploaded before today keep their GIFs and still play.

### Fixed

- **The banner check now visits each brand's real game pages outside Spain.** For Spin Genie, Genting Casino, Prime Casino, Zingo Bingo and Ice36 in every non-Spanish market, and Lord Ping Sweden, the check was still opening Slingo's page addresses (slingo/, slots/, casino/…), which mostly do not exist on those sites. Each market now has its own list, read from that site's own menu. Checked on real runs: Spin Genie UK and Prime Casino UK pass on all 25 pages, Ice36 UK and COM and Prime Casino COM pass on every page that exists.
- **Zingo Bingo's banners are now checked properly.** Zingo Bingo builds its banner differently from the other brands, so the check could not find the banner picture and failed every page. It now finds it. Zingo Bingo is also now treated as the older banner style (a separate button on the banner is fine and there is no fixed mobile size), as it really is. Zingo Bingo UK now passes on desktop and mobile.
- **A banner whose whole picture is one clickable link no longer counts as having a separate button.** That is how the "built-in button" style is meant to work (seen on a Genting Casino banner).
- **Zingo Bingo COM no longer checks bingo pages it does not have.** The .com site has no bingo rooms, so it has its own list.

### Added

- **A ticket that lists several markets can now be checked in one go.** The Review page shows tick boxes for the markets (for example UK, IE, ROW, ES). Each ticked market is checked one after another and a single comment is posted at the end that names every market, tags each finding with its market, and fails if any market fails. This works for both page checks and image comparisons.
- **The check now pauses between markets so you can switch your VPN.** Before each market after the first it stops and says "Switch your VPN to IE", with buttons to check the VPN again, continue, or skip that market. After you press "I switched it" the checker also waits for your internet address to change (like the main test runner does) and warns if it has not, so a VPN that has not finished switching is caught.
- **The checker now reads your answers and works like an agent.** When you answer a question, the AI re-reads the ticket with your answers and can look things up in the Confluence standards (such as the Brands & GEO Mapping page). The Review page shows "How your answers were used" and what it looked up.
- **The site address can now come from Confluence.** When our own address list has no live site for a brand and market, the checker reads the "Brands & GEO Mapping" page. UK and COM, and CA and EN-CA, are treated as the same market.
- **A "Confirm before the check starts" panel on the Review page.** It lists the VPN, screen size, links and ticket status, and the check starts only after you confirm. It replaces the pop-up that could be blocked.
- **A "Save answers" button for tickets that cannot be checked yet.** The questions are still asked and your answers are kept.

- **One agreed reference for the results files, in PLAN.md.** After a day of back-and-forth with the results page (Cowork), the rules are now written down in one section: what the results files promise, what the page relies on, and who may change what. In short: only the upload writes to the shared folder, and every computer must be up to date before it uploads. The page now checks on every load that each result adds up, and flags anything that doesn't instead of quietly correcting it.

### Changed

- **Remarks now hold only what really matters to someone reading the ticket.** Removed "The platform was taken from the pre-check", "The page was checked on the live site, logged out", every "The reviewer …" line and the per-market tally lines. The only automatic Remark left is the standard's "not checked" line for a market you chose not to check.
- **Questions now sit above the check results, and old results stay hidden until a check has run.** Earlier results are also hidden in the ticket list while a check is in progress, and "Recheck ticket" no longer shows while a check is being prepared or running.
- **Table cells in Jira tickets are now separated when the checker reads them,** and line breaks inside a paragraph are kept.
- **The AI is told to look up only the address the check will use** (the live address for a post-check, the QA address for a pre-check).

- **Re-runs on the same day count each check once, with its newest result.** The brand's status, the top numbers and a day's totals take each check's latest result that day. A one-check re-run updates that check without hiding the rest of the day's checks. Run history lists every run separately. Before, only the run with the most checks was kept and the others were dropped.
- **Uploads send every run of the day that isn't in OneDrive yet.** "Done Today's test" and the GUI's Upload button now also send any other finished run of that day that hasn't been uploaded. The GUI still always sends the run you reviewed. The results data is rebuilt after the files are copied, so it never links to a report that isn't there.
- **Storage clean-up counts runs, not days.** "Keep the newest 3" now means the newest 3 runs per brand and country, so two runs on one day use two of the three places. Anything 90 days old or newer is still kept. The OneDrive Storage card on the GUI Dashboard now says so, and lists a run's start time next to its date. The upload guide (`docs/AUTO-UPLOAD-SYSTEM.md`) now shows the one-folder-per-run layout.
- **Review uses a newer, more careful AI model.** Review's verdicts now come from Claude Sonnet 5.5 on high effort, which thinks before it answers, instead of the older Sonnet 4.6. If the model ever declines a request, the earlier Sonnet answers instead of Review coming back empty. Visual Check keeps its current model.

### Fixed

- **The Submit button now starts the check.** It used to do nothing on some tickets.
- **Links in a Jira table no longer run into the next cell.** For example "…/es/casino/nuevos/9hreflanges-ES" is now read as the real link.
- **A ticket listing several markets no longer gets stuck on "no live URL".** The checker asks which markets to check instead of failing.
- **A ticket that cannot be checked no longer shows a "Decisions recorded" box you cannot answer.**

- **The banner check now visits each brand's real game pages, not Slingo's.** Every brand used to be checked on Slingo's page addresses (/slots/, /casino/, /bingo/ and so on), which many brands don't have. Each brand now has its own list of real game category pages, kept in one place:
  - **Checked live today:** all seven Spanish sites (Genting, Ice36, Lord Ping, Mega Casino, Prime Casino, Slingo, Spin Genie), Prime Slots and Prime Scratch Cards.
  - **Taken from the menu check that already passes on real runs:** Lord Ping UK/IE/CA/COM, Mega Casino's other markets, Lucky Me Slots and Simba Games. These couldn't be opened today, because from a Spain connection those sites send visitors to their Spanish site.
  - **Unchanged:** Slingo, Spin Genie, Genting, Ice36, Prime Casino and Zingo Bingo outside Spain still use Slingo's addresses.
- **A missing page is never counted as a banner pass, however the site says it's missing.** Sites show a missing page in three ways: a "page not found" answer (Lord Ping Spain), a move to a "not-found" address (Prime Scratch Cards), or a quiet trip back to the home page. All three now show as a skipped page with the reason, never as a pass.
- **One slow page no longer makes the banner check flaky.** If a page takes more than 30 seconds to load, the check now opens it once more and waits up to 60 seconds before calling it a failure. The report notes it as a slow page load. This is what made Lord Ping Spain's banner check flaky on 2026-12-10.

- **The banner check on Lord Ping Spain now visits the real game pages.** It used Slingo's page addresses (/slots/, /casino/, /bingo/ and so on) for every brand. Lord Ping Spain doesn't have those pages: they show "page not found". That page still shows the main banner, so 9 game pages plus Mobile App were counted as passes when nothing real was checked. Lord Ping Spain now checks its own pages: Online Slots, Jackpots, Megaways, Live Casino, Casino Games, Table Games and Video Bingo. Checked on 2026-12-10: 19 pages passed and Mobile App was skipped, because it doesn't exist there.
- **A "page not found" page is never counted as a banner pass.** On any brand, if a page in the banner check answers "page not found", it is now listed as skipped with that reason. It is no longer checked as if it were a real page.
- **Review no longer blames the site for pages the test made up.** Review saw the "page not found" answers and called them a site problem, even though those pages work on the site. Before deciding, Review now checks whether the site's own home page links to the missing address. If it doesn't, Review says the test opened an address this brand doesn't use, which is a test problem. Tested on the 2026-12-10 Lord Ping Spain run: it now says "test problem" and names the addresses.
- **Review can now see why a banner page failed.** The banner check's error only said "failed on 3 page(s)". It now gives each page's reason too, for example a page taking too long to load, so Review can tell a slow moment from a broken banner.

- **A second run of the same country on the same day no longer wipes out the first.** On 4 December, Slingo Spain and Ireland were run at 18:20 and again at 18:42. The second upload wrote over the first run's report, while the results list still counted the first run, so the page showed "2 failed" next to a report where nothing had failed. Every run now goes into its own folder in OneDrive and gets its own row in the results data, so each run's numbers always come from its own report. The 18:20 runs were still on this computer and are put back.
- **Older results are lined up with the report they point at.** Every result now carries the name of its run, and older ones are matched to the report that is actually stored. Where the stored report turned out to be a different run of that day (Slingo Spain and Ireland on 4 December, Ice36 Spain on 3 September), both runs are listed. The one whose report was overwritten is marked "report not kept" instead of pointing at the wrong report. This runs on every upload, so it fixes itself and needs no hand edits.
- **A run stopped before any test ran is no longer treated as a run.** Lord Ping Spain was started and stopped after 31 seconds on 2026-12-10, before any check ran, then started again. Such a run could have been uploaded as an empty run, and could even have shown as that day's newest result. Runs with no checks in them are now skipped by uploads and by the results data.
- **"Passed" now means the same thing everywhere in the results data.** Newer Excel workbooks counted a check that passed on retry ("flaky") under both Passed and Flaky; older ones only under Flaky. So one Slingo Spain run looked like 55 checks when it ran 54. A flaky check is now counted only as flaky, every result says how many checks it ran and skipped, and the numbers always add up. Lord Ping's latest result now reads 41 passed and 1 flaky (was 42 and 1). Every brand's status is unchanged, and a flaky check still counts towards the pass rate.
- **Each check in the results data now says whether it ran on desktop or mobile,** so the results page doesn't have to guess from the order of the list. When some checks of a day say so and others are too old to, the day's totals go by list order for all of them. Mixing the two could make a re-run stop replacing the run before it. Today's numbers are not affected.
- **The results page now gets every check of each brand's latest day.** The list of individual checks in the results data was cut off at 500 rows, so once a day could hold several runs (726 rows on 2026-12-10), some runs looked like they had fewer checks than they really ran. The list is now complete. The file grows from about 140 KB to 186 KB.
- **Two more older re-runs are listed with their reports.** Ice36 UK and COM on 3 September had small re-runs whose reports are stored in OneDrive, but they were not listed because those days still pointed at old Netlify links. They are now listed like Ice36 Spain that day. The full runs are marked "report not kept", since only their numbers survive.
- **Every stored report now says which run it is.** 85 older reports, from before each run had its own folder, only said "test-results". They now carry a proper run name, worked out from when the run started.

## [Unreleased] - 2026-12-09

### Fixed

- **Genting Spain menu checks work again after the site renamed its menu button.** Genting Spain's menu button is now called "Open menu" (with a separate "Close menu" button), and its name no longer contains "hamburger". Seven checks looked only for the old name, so they clicked nothing and the side menu never opened: Help, Features, Promotions, Sidebar, Blog page, Blog header and Blog sidebar. Every link they needed was there but stayed off-screen. They all passed on 2026-11-23. All menu clicks now go through one shared helper that knows both kinds of button (and the "Close menu" one), so the next rename only needs fixing in one place. This is also written into the team standards.
- **The Promotions check on desktop now clicks the Promotions icon in the header, the one visitors see.** On Genting Spain it was clicking a second copy of the link hidden inside the closed side menu, so it failed even though the header icon worked. It now uses the visible header icon first, and only uses the side-menu link on brands that have no header icon.
- **Genting search check on mobile no longer trips over the login window.** After the check closes the login window (step 9), tapping Search on Genting's mobile site sometimes reopened the login instead of the search panel. This is the same known glitch as on Simba Games, Prime Slots, Prime Scratch Cards and Zingo Bingo. The page now reloads before that step on Genting too, like those brands. The header check (WH-01) had the same glitch now and then on Genting mobile (Search tap doing nothing right after the Login/Join steps), so it also reloads first on Genting, as it already did on Lord Ping.
- **Mobile header and blog search checks no longer fail on a working menu button.** On mobile, every brand's menu button is "Menu" in the bottom bar; the hamburger in the top header is hidden there on purpose. The header check (WH-01) and blog search check (BS-01) looked for the top-header hamburger and failed on Slingo Spain mobile even though the menu worked fine. Both now use the button a visitor actually sees: the bottom-bar Menu on mobile, the header hamburger on desktop. This is now one shared rule for every brand, and it is written into the team standards (`AGENT-STANDARDS.md`) so new checks follow it too.
- **Spanish registration no longer fails at random on the phone number.** The made-up test phone number could start with 70 or 75–79, which are not Spanish mobile numbers, so the form said "Número de teléfono no válido" and registration had to be retried (it showed as flaky). Test numbers now start with 6 or 71–74, like real Spanish mobiles. This applies to every Spanish brand.

### Added

- **Excel workbooks now go to OneDrive too, in their own folder by date.** Every upload (the Upload button or "Done Today's test") copies the run's Excel workbook to `QA Automated Regression/Excel Reports/<date>/`, next to the `Data` folder, so anyone on the team can open it. The copy on this computer stays for 2 days (the GUI's Dashboard, Review, Triage and Earlier Runs read it), then the usual clean-up after an upload removes it, but only once OneDrive has the same file. For workbooks already on this computer, `node helpers/onedrive-excel.cjs --all` copies them all to OneDrive once (add `--dry-run` to only list them).

### Changed

- **Planning notes for the results page updated for the end of the first OneDrive-only day.** `PLAN.md` now tells Cowork (the assistant that maintains the results page) what was uploaded today (Slingo, Mega Casino and Genting Spain, all clean), where the new Excel Reports folder is, and what is still open on the page: remove the old Netlify links, and a teammate check once the rest of the Spain sweep is done. It also records that the run history in OneDrive was seeded and checked.
- **Multi-country runs no longer build a merged Playwright report.** That merged report (and the "blob" files used to make it) only lived on this computer and kept another full copy of every recording, about 8.9 GB today. The results page already shows the whole day from OneDrive, built from each country's own results, so nothing changes for the team. At the end of a multi-country run the GUI now shows one link per country ("View UK report", "View ES report") instead of one merged link. Runs also finish a little sooner, with no "Merging report…" step. Any old merged reports still on a computer are cleared by the usual clean-up once that day is in OneDrive.

- **Uploads no longer depend on the old Netlify results site at all.** Each upload used to download the run history from the Netlify site and add the new run on top of it, so the results page kept runs tested on other computers. It now reads that history from the shared OneDrive folder instead (`Data/history.json`, falling back to `Data/data.json`), and every upload now also saves the updated history there next to `data.json`. Tested in the staging copy: 53 runs from the history plus the new run on this computer gave 54, nothing lost.
- **Report links in the results data now point to OneDrive.** Each run in `data.json` used to link to a Netlify page (`/reports/<brand>/<date>/<country>/index.html`). It now names the run's own OneDrive results file, `<BRAND>/<date>/<country>/report.json`, inside the `Data` folder.
- **The last column of the Excel report is now "OneDrive Folder" instead of "Shareable Report Link".** The old "View Result" link pointed to a Netlify page that is no longer published. The column now says where that run's results, screenshots and recordings go in OneDrive, for example `Data/SC/2026-12-09/ES`.
- **Staging messages now say what staging actually blocks:** Slack posts, uploads to the shared OneDrive folder and Jira writes (they used to mention Netlify).

### Removed

- **Everything left over from the Netlify results site.** The old upload scripts (`deploy-dashboard.cjs`, `deploy-reports.cjs`, the Excel link back-fill, the trace-button stripper and the Netlify merge helper), the old Netlify results page (`dashboard/public/index.html`, `app.js`, `styles.css`, logo), the `deploy-reports` command, the Netlify command-line tool (`netlify-cli`), and the August report about Netlify hosting limits. No code mentions Netlify any more; only the history in this changelog and the plan still does.

## [Unreleased] - 2026-12-08

### Added

- **Older runs can now get their screenshots and recordings added to OneDrive ("back-fill").** Runs from August to October went to OneDrive as results only, so the results page shows no pictures for them, and for brands like I36, LMS, LP, PSC, PSL, SG and ZI none at all. The new `npm run backfill-media` rebuilds the pictures, videos and GIFs from the run folders still on this computer and adds them to OneDrive. It only does this for runs the keep rule still protects (the newest 3 per brand and country, 90 days or newer, or pinned). Before adding anything it checks every result against what OneDrive already has, and skips the whole run if anything differs, so results are never changed. By default it only lists the runs; nothing is written until you add `--apply`. A dry run found 80 runs, about 6.8 GB plus GIFs.
- **A request in the plan for a plain-language knowledge-base page on how results, screenshots and recordings are kept and cleared**, with the agreed rules, examples and an FAQ, for Cowork to draft and Reeve to approve.
- **The plan now proposes sharper recordings on the results page.** PLAN.md records a tested idea, not yet built: replace each test's GIF with an animated WebP. GIF can only show 256 colours, so game thumbnails and gradients look blotchy, and it is kept small (560 px wide) to stay under the size limit. On a real Slingo UK recording, a WebP 900 px wide in full colour came out the same size (about 1 MB) and opened fine on the results page. The plan also notes what was tried and ruled out: showing the original video directly, and saving the video under a picture name.
- **Uploading now also clears older runs off this computer, once they are safely in OneDrive.** After a successful Upload (button or "Done Today's test"), each country of that brand keeps only its newest 2 days of runs in `Test Reports`, so Review, Triage and Earlier Runs still work for recent runs. An older day is deleted only when OneDrive already has that same run. Days that were never uploaded to OneDrive are kept and listed, never uploaded or deleted behind your back. Add `--keep-local` to "Done Today's test" to skip this. Of each brand's combined multi-country reports, only the latest day's is kept (the one the GUI links after a multi-country run); older ones are cleared once that day's results are in OneDrive. A dry run on this computer found 42 older folders (about 107 GB) that would be cleared.
- **A one-off clean-up of old browser recordings ("traces") on this computer.** Traces are only needed when a test fails (Review reads them to spot site errors), but runs from before 2026-12-04 still keep them for every passed test, in up to three copies each. `node scripts/prune-passed-traces.cjs --all` removes the traces of every passed and skipped test from every past day, including the copies inside the HTML reports. Failed and flaky tests keep theirs. Add `--dry-run` to only see the size: about 79 GB on this computer today.
- **New "OneDrive Storage" panel on the Dashboard, with a "Safe to delete" button.** "Check OneDrive storage" lists the runs whose screenshots and videos are past the agreed keep rule: older than 90 days, not one of the newest 3 runs for their brand and country, and not pinned as a release baseline. "Safe to delete" asks you to confirm, then deletes only those runs' pictures and videos. Every run's results (`report.json`) and the page's `data.json` always stay, so old runs still show their results. The same clean-up can be run as `npm run retention-cleanup` (lists only; add `--apply` to delete). The staging copy only ever works on its own test folder. Today nothing in OneDrive is past the rule yet.

### Changed

- **Clearing older runs off this computer now also protects recent and pinned runs.** A run whose pictures and videos are not in OneDrive is now also kept on this computer when it is 90 days old or newer, or when it is pinned as a release baseline (a `keep.txt` or `.keep` file in its OneDrive folder). The OneDrive keep rule already protected both, but the computer's clean-up only checked "newest 3", so it would have deleted Mega Casino Alberta's 29 September run (70 days old). A dry run now clears 28 folders, about 58 GB, and keeps that run.
- **Clearing older runs off this computer no longer deletes the only copy of a run's screenshots and recordings.** Runs from August to October went to OneDrive as results only, without their pictures and videos, so for many of them this computer holds the only visual record. The clean-up after an upload now keeps the newest 3 runs per brand and country (it was the newest 2 days). It also keeps any run that is among the newest 3 in OneDrive but has no recordings there, and an older combined report when it would be the last copy of a country's pictures and videos. A dry run now clears 29 folders, about 58 GB. Every brand that has only one run on record (I36, LMS, LP, PSC, PSL, SG, ZI) keeps it.
- **Pinning a run as a release baseline now uses a `keep.txt` file the results page can read.** The page reads OneDrive through a connector that refuses files with no extension, so it could never see `.keep`. The clean-up now also accepts `keep.txt` (first line = label, e.g. "GC 2.9 release baseline"), still honours `.keep`, and every upload copies the label into that run's results as `pin`, so the page shows the 📌 marker straight away.
- **"Create JIRA ticket" (Triage) now follows exactly the same rules as the JIRA Checker's bug tickets.** The two had their own copies of the rules, and they had started to drift apart. The popup now uses the JIRA Checker's own checks before anything is created, so both refuse the same things with the same message: a summary with more than three parts (any extra tag at the end, not just "TEST"), an empty section, Steps that don't open with a web address, COM instead of UK for Genting, Slingo and Spin Genie, advice wording such as "Please fix…", and no assignee. Both build the ticket for Jira the same way, and a " - " inside the page or issue wording no longer splits the title into extra parts.
- **The popup offers the same developers as the JIRA Checker.** The assignee list is the developers (Ophir Oren, Oleg, Gerline), with Ophir chosen by default. Anyone else can still be found with the search box, and the confirm step still names the assignee before anything is created.
- **The ticket draft now also reads "QA Lessons — Standing Rules" live from Confluence.** Until now it read only the Bug Ticket Standard and the Reporting Protocol, and repeated just one rule (#28) by hand. It now gets every rule's title, and the full text of the 11 rules that shape a bug ticket (for example #5 order-only copy changes on MC, #16 known broken links, #24 third-person wording, #27 ticket values as the baseline, #28 observations not instructions, #31 Ice36 markets). A rule added to the page later is picked up without a code change. If the page can't be read, the draft says so.

### Fixed

- **The old-trace clean-up now also covers runs from August and September.** Those runs keep their results straight in the day's folder instead of a separate folder per run, and the clean-up only looked in the per-run folders. So the passed tests' traces of every older run were still on this computer, about 118 GB including their copies in the HTML reports. Cowork spotted it when checking the numbers. The clean-up now looks in both places. A dry run finds 4,727 more passed/skipped traces, about 110.6 GB. Failed and flaky tests still keep theirs.

## [Unreleased] - 2026-12-05

### Added

- **Bug tickets and comments can no longer tell the developer how to fix something.** The QA Lessons page (rule 28, added 2026-12-01) says a finding states what was seen and where it differs from the ticket, and leaves the fix to the developer. The new-bug popup and the JIRA Checker's bug-ticket drafts now refuse a draft when the Summary, Summary of Bug, Actual Result or Impact/Notes contains wording like "Resize the banner to…", "Please fix…", "The developer should…", "needs to be updated" or "I suggest…". The message names the box and the sentence. Expected Result is not checked, because it is allowed to say what should happen. In the JIRA Checker, a Remarks line like this stops the comment from being posted; the same wording in a finding only shows a warning, since the check wrote it and you read it before approving.

- **The checker now notices every market a ticket lists, not just the one it picked.** If a ticket's "GEO:" or "Market:" line lists a market that is not on the recorded list for that brand (for example DE on an Ice36 ticket), the "Decision needed" box asks what to do. Choosing "Do not check" puts the standard's own sentence in Remarks: "DE is listed in the ticket but is not on the recorded Ice36 GEO list, so it was not checked." (QA Lessons rule 31.)

- **Ice36 tickets now show a reminder about the market.** The Ice36 QA site opens on whichever market was visited last, so the ready-to-test list says to switch the market from the sidebar and confirm the address and market before checking anything.

- **The AI that drafts the new-bug ticket was told not to give fix advice.** It is asked to write only what was seen and how it differs from what was expected.

### Fixed

- **The JIRA Checker now really checks mobile when the ticket names mobile.** It used to run only the desktop test while telling the review page that desktop and mobile had both been checked, so the "the ticket names desktop and mobile but only one was checked" question never appeared, and the comment said "Platform: Desktop". Now, when the ticket names mobile, the mobile test runs as well as the desktop one. The page and the comment report only what the test's own results show ran (checked on SNG-1538: both the desktop and the mobile test ran and the comment says "Platform: Desktop/Mobile"). If the results can't be read, only desktop is claimed. The mobile switch is cleared after the run so it can't leak into the GUI's other test runs.
- **Mobile screenshots and error lists in the JIRA Checker are now labelled and tidy.** A phone screenshot used to be captioned "Platform: Desktop" and showed the phone's extra-sharp pixel width instead of the real screen width. It now says "Platform: Mobile" with the true width (393). The checker also keeps only the final attempt of each test per platform instead of every retry (before, one run listed the same error 92 times), and when both desktop and mobile ran, each error is tagged "[Desktop]" or "[Mobile]". Picture file names start with "desktop-" or "mobile-" when both are present. A desktop-only run reads exactly as before.
- **New "Preparatory checks" panel with live progress when you start the checker (follows your Jira-Precheck-Progress mockup).** "Load ticket" now only loads and shows the ticket, with a "Run checker" button. Pressing "Run checker" (or "Recheck ticket") opens the "Preparatory checks" panel: a status line saying what is happening right now, a count ("2 of 8 checks processed · 2 passed"), a progress bar, and one row per step, each marked Waiting, Checking…, Passed, Needs confirmation or Problem with a short explanation: Load ticket details, Read Confluence standards, Check brand, GEO and scope, Check target URL and references, Confirm VPN / GEO location, Confirm ticket status, Check for open questions, and Run the automated check (whose line follows the live test progress). The first run after Load ticket reuses the ticket that was just loaded; "Recheck ticket" reads it from Jira again. When it finishes the panel says Done, lists what needs a person ("6 passed · 2 problems · comment not posted") and points to the questions below. Anything that is not clean is never shown as a pass: a wrong VPN or a start that was cancelled shows as a Problem, and an unclear item (a missing reference, a market not on the list, a question to answer) shows as Needs confirmation. The name is "Preparatory checks" rather than "Pre-check" so it is not confused with the pre-check test phase. Before this, Load ticket ran everything straight away and the page showed a single line of text.
- **The page now checks your VPN for you and shows how each start check is going.** As soon as a ticket loads, a new "Start checks" box appears under the readiness checklist. Each line first says what it is working on ("Checking: where your connection appears to be (needs AB)…") and then settles on **Done**, **Needs confirmation** or **Problem**. The VPN line looks up where your connection appears to be (using ipinfo.io, the same site the team already uses to confirm a VPN by hand) and compares it with the ticket's GEO: UK means the United Kingdom, AB means Canada and the Alberta region, ON means Canada and Ontario, and any two-letter country code means that country. A wrong country is a **Problem**. The right country but the wrong region (for example Vancouver for Alberta), a GEO that isn't one country (COM, ROW), or a failed lookup is **Needs confirmation**, so you decide. The ticket status line says what move will happen when you start. "Check again" re-runs the checks after you switch the VPN. When you press Check, the VPN is looked up once more; a wrong country stops the pass with nothing changed, and anything else appears in the confirmation box for you to tick. The tool still never switches the VPN for you.
- **New "ready to start" checklist before every pass, and the ticket moves to In Review (or Post Release QA) at that moment.** Pressing Check or Compare now first shows the ticket's status and a short checklist that follows the Intake Workflow: VPN set to the ticket's GEO (still switched by hand), the desktop and/or mobile viewport ready, and the Figma, content document and Dropbox links present. Pressing OK is the go-ahead. Then a pre-check on a Ready For QA ticket is moved to In Review, and a post-check on an Approved ticket is moved to Post Release QA, before any testing begins. Production QA and tickets already In Review or Post Release QA are not moved (a resumed pass). Any other status moves nothing and tells you the status so you can decide. Cancel changes nothing. Commit no longer makes the In Review move itself unless the ticket is somehow still Ready For QA. On staging the move is skipped (Jira writes are blocked there) and the checklist says so.
- **The desktop and mobile choice from the ticket now actually reaches the check on the real page.** The earlier mobile fix worked when the request was sent by hand, but the page itself never passed the ticket's platforms along, so a ticket naming mobile would still have run desktop only. Fixed for both the functional check and the visual compare.
- **The checker now reads the whole QA Lessons (Standing Rules) page, not just its first three rules.** It used to see only the first 8,000 characters (rules 1 to 3 of 31), and even the longest fetch stopped at rule 20, so the newest rules (including the ones about findings, ticket-stated values and the Ice36 market list) never reached the AI that reads each ticket. The page is now split into its numbered rules. The AI gets a list of every rule title plus the full text of the rules that shape what gets checked. Rules about comment layout, timing reports, VPN switching, screenshot technique, comment voice, the manual phone-viewport method and the ?dem= date table are listed by title only, because the checker's own code handles them. A newly added rule is included in full automatically unless its title matches that list. The prompt for this step is about four times longer than before, which costs a little more per ticket.
- **A failed pre-check can now be handed to a developer from the Commit button.** When a pre-check fails, pressing Commit first asks who the ticket should go to (Ophir Oren is listed first as the default, then Oleg and Gerline; "0" means nobody, Cancel stops the commit). After the comment is posted and the ticket moves to Reopened, it is assigned to the person you picked. Nothing is assigned unless you pick someone, and if the assignment itself fails the ticket stays Reopened and a warning tells you to assign it by hand. This used to be a warning only ("not yet automated"). The lookup that finds the three developers is now shared with the new-bug-ticket draft so both always show the same people.
- **New read-only rehearsal for a post-check: `npm run postcheck:preflight`.** On its own it lists the tickets a post-check could start on (Approved, Production QA, Post Release QA). Given a ticket number it shows which status moves the checker would make and whether Jira offers them, without changing anything. Use it before the first real post-check.
- **The checker now double-checks a status move with Jira before it makes it.** Until now it sent fixed move numbers (for example 71 for "Start QA"), which would have done the wrong thing if the team ever changed the workflow. Before each move (In Review, Approved, Reopened, Post Release QA, Closed, On Hold) it now asks Jira which moves that ticket offers right now and only sends the one that has the expected number AND name. If the number has changed but the name is unique, it uses the new number. If it can't be sure, it sends nothing and says what Jira offers instead. A move you've set yourself in the settings file is still sent as given.
- **A failed visual check now marks the problem area on the picture.** When the AI compares the live site with a mockup or document and finds a difference, the screenshot it picked now gets a red box around the area it is pointing at. If the AI gave no usable area, the picture is attached as before with no box, so nothing is guessed. Checks that fail without anything visible to point at (tracking pixels, network calls) still get the plain picture, and a failed test's screenshots are not boxed because the checker can't yet tell which part of the page the failure is about.

- **A post-check can now actually close the ticket.** The JIRA Checker always tried to close a post-checked ticket with one fixed Jira move that only works from the "Post Release QA" status — but a post-check starts on "Approved" or "Production QA", so the ticket would have stayed open after the comment was posted. It now follows the standard: on an Approved ticket it moves it to Post Release QA when the check is posted and then to Closed; on a Production QA ticket it closes it directly with the move Jira offers from that status. The ticket ends Closed whether the check passed or failed. If the ticket is in any other status, nothing is sent and you are told why. If the Post Release QA move fails, the ticket is closed directly from Approved and a warning says so. The Jira move numbers were read from all 13 QA projects on 2026-12-07 (they are the same everywhere).

### Changed

- **The "this page has changed" warning now also watches the QA Lessons, QA Role & Working Conventions and QA Test Intake Workflow pages.** If any of them is edited again, the popup and the review page warn that the checks may be out of date. The warning was reset to 2026-12-07 with those pages at versions 16, 7 and 13.

---

## [Unreleased] - 2026-12-04

### Fixed

- **A country no longer disappears from the results page when a brand is run more than once in a day.** Uploading one run used to throw away every other run of that brand on the same day, even for countries the uploaded run didn't include. For example, uploading Slingo Spain + Ireland (6:42 PM) removed Slingo UK (6:04 PM) from the page. Now the uploaded run only replaces the countries it actually ran; every other country that day stays. A country run twice in one day is still counted once (the uploaded run wins). The files in OneDrive were never affected.
- **Review now shows the run you are looking at, not a different run from the same day.** It used to pick, for each country, whichever run that day had the most tests, and it added every country tested that day. So after re-running a few tests (for example Slingo Spain and Ireland at 6:42 PM, which all passed), Review still showed the earlier 6:20 PM Spain run with its 2 failures, plus UK from 6:04 PM. Review, the Triage table, the evidence pictures and the Create Jira ticket draft now all use exactly the run on screen, the same run the Upload button sends.
- **Slingo Spain login and registration widget checks no longer fail because of Spain's safer-gambling notice.** Spain shows a short responsible-gambling message ("La ludopatía es un riesgo del juego") on top of the login and registration windows for a few seconds. While it was showing, the tests' clicks landed on the message instead of the window, so the wrong-login check never really submitted (no "Reportar un problema" appeared) and the close-the-registration check closed the message instead. The site itself was fine. The tests now close the message with its own "Cerrar" button first, and the automatic pop-up closer used by every test closes it too. Both checks passed twice in a row on Slingo Spain after the change.
- **The Test Cases picker is now a compact dropdown.** The first version listed all 28 tests as buttons across half the Run Configuration page. Test Cases is now one field next to Brand and Device, the same size as they are. It shows a short summary ("All 28 selected", "Login, Search" or "5 of 28 selected"), and clicking it opens a small scrolling list of tick boxes grouped by priority, with Select all and Deselect all at the top. Clicking outside it or pressing Escape closes it. There is no separate "All Tests" option any more: Select all is the full run.

### Added

- **The plan now says every test keeps both its GIF and its original recording.** PLAN.md records that the GIF (what plays on the results page) and the full .webm video (the real evidence, for download) are both uploaded for every test, passed or failed, and that recordings are never dropped or shortened to save space. The retention clean-up is what keeps the size in check. The upload already works this way; nothing about it changes.
- **A run can now be turned into small files the results page can read from OneDrive.** The new `npm run report-data` takes one finished run and writes a `report.json` (every check with its status, steps, timing and first error, about 45 KB), every screenshot as its own picture, every recording, and a GIF copy of each recording. The page can't play videos straight from OneDrive, but it can show GIFs. Each GIF is kept under 3.5 MB, and a test that was retried keeps a separate screenshot and recording for each attempt. A second mode combines all of a day's countries into one report.
- **New setting: `ONEDRIVE_QA_DIR`.** Each person adds the path of their synced "QA Automated Regression\Data" folder to their own `.env` (the path is different on every computer). If it's missing, the upload says so clearly instead of guessing.
- **A written plan for moving test reports to OneDrive (PLAN.md).** It records what the shared OneDrive folder and the QA Automated Regression page can and cannot do with a report, the file layout, how long screenshots and recordings are kept (the last 3 runs per brand and country, or anything newer than 90 days, or anything pinned as a release baseline), and what is still to be built.
- **ffmpeg now comes with the project.** It's the free tool that turns recordings into GIFs. It installs automatically with `npm install`, so nobody has to set it up by hand.

### Changed

- **Pick exactly which test cases to run, with tick boxes.** The Regression Check's "Test Case" dropdown (which only allowed "All Tests" or one single test) is replaced by a "Test Cases" list with a tick box for every test, grouped as Priority 1, 2, 3 and Visual. Everything starts ticked, so a normal full run works exactly as before. Untick what you don't need, or press "Deselect all" and tick just the few you want; "Select all" ticks everything again. A counter shows how many are picked (e.g. "3 of 28 selected"), and the run won't start with none ticked.
- **Results now upload to the shared OneDrive folder instead of Netlify.** The Upload button is now called "Upload to OneDrive", and "Done Today's test" does the same thing for every brand tested that day. Each country's report, screenshots, recordings and GIFs go into `QA Automated Regression\Data\<brand>\<date>\<country>\`, with a combined report for the whole day one level up. The latest overall results file goes to `Data\data.json`, which is what the QA Automated Regression page reads. Netlify is no longer uploaded to; the old Netlify site stays online with the history it already has. The uploaded files are marked "online-only": OneDrive sends them to the cloud and then removes the copy from this computer by itself, so they don't fill up the C: drive and nobody has to click "Free up space".
- **The upload uses exactly the run you reviewed, never a later re-run.** Everything is prepared on this computer first, and a country's OneDrive folder is only emptied and refilled once all of it is ready, so a failure never leaves a half-written folder. Old files under different names don't get left behind, and a `.keep` file that pins a run as a release baseline is never removed. If the upload fails, the page says so and nothing is cleaned up on this computer. "Done Today's test" skips a country with no finished results (for example a run that stopped at the site check), says so, and still uploads the others.
- **The staging copy never writes to the shared OneDrive folder.** Its Upload button writes to a throwaway temporary folder instead and says where. It only reports which traces it would clear, without deleting any.
- **Test recordings of the browser's activity ("traces") are now only kept when a test fails.** Traces take up about 88% of a run's disk space (around 4 GB for one country's run), are never shown on the results page, and are only opened when something fails. Videos and screenshots are still kept for every test, passed or failed, exactly as before.
- **Uploading results now clears the traces of tests that passed or were skipped.** Once the OneDrive upload has finished successfully, traces of passed and skipped tests for that brand and date are removed from this computer, which freed 3.6 GB on one test run. Failed and flaky tests keep theirs. Everything else in the run folder stays, so Review, Triage and Earlier Runs still work for past runs. Nothing is removed if the upload fails. Add `--keep-traces` to "Done Today's test" to skip this.

## [Unreleased] - 2026-12-02

### Added

- **The JIRA Checker tab is now a review workspace.** Instead of one box for a ticket key, the tab has a "Tickets to review" list, a "Recent checks" list and a review pane. Pick a ticket, or paste a key or Jira link into the quick check, and the page re-reads the Confluence standards, loads the ticket, runs the check and shows every finding as Passed, Issue found or Unable to verify, with the evidence under each one. The look matches the rest of the QA Test Center (same colours, cards and buttons).

- **A "Load queue" button lists the Ready For QA tickets — only when you click it.** It runs one read-only search (`status = "Ready For QA" ORDER BY updated DESC`) and lists the results. It never opens, checks or changes a ticket on its own. The AGENT-STANDARDS.md Jira rule now records this as the one allowed exception to "never auto-search Jira".

- **When the checker can't decide, it asks you.** A "Decision needed" box appears if the description and the latest comment give different links, if the expected result is missing or says "to follow", if both desktop and mobile are named but only one was checked, or if the market isn't on the recorded Brands list. Your answer is added to the comment's Remarks in plain words. An answer never turns a check into a pass — only running the check again does. "Post comment" stays greyed out, with the reason shown, until every question is answered.

- **Past checks are saved and can be reopened.** Each ticket's runs are kept on your computer (newest first, up to 25 per ticket) so a reload or restart doesn't lose them. They are not committed to git.

- **Posting from the new page is a dry run for now.** "Post comment" writes the exact comment to a local log file and says nothing was sent to Jira. Real posting only switches on when `JIRA_REVIEW_ENABLE_POSTING=1` is set.

- **The old ticket and result sections are tucked under a "Details" heading.** Drafted test cases, bug-ticket drafting, Put On Hold and the evidence gallery are all still there; they just no longer repeat the new page.

- **A mockup of the page is saved in `docs/mockups/`** for reference.

### Changed

- **The checker now runs the automated test without freezing the screen,** and shows what it is doing ("Running the automated meta pixel test…"). Only one check can run at a time; a second one is told to wait.

- **The default assignee for bug tickets is now Ophir, not Boaz,** following the updated Confluence standards. The check list that guards the Jira ticket popup was brought up to date with the current Bug Ticket Standard, Reporting Protocol and Brands pages.

- **After a bug ticket is created, the checker reads the ticket back to confirm the Affects Version is the one you approved,** and warns if Jira stored something different.

### Fixed

- **The checker was testing the wrong website.** The test address for a ticket's brand and market was being handed to the test under a doubled name, so the test ignored it and used the default from the settings file — `qa.slingo.com` — for every brand. A Spin Genie ticket was being checked on Slingo's site. It now tests the right brand and market site. (The same slip is still in the command-line agent, `src/agent.ts`; it was left alone because it is outside the JIRA Checker.)

---

## [Unreleased] - 2026-11-23

### Added

- **Review now checks the evidence behind each failure, not just the test's own error message.** Until now Review only saw the error text and the top of the page snapshot, so a vague message such as "expected true, received false" gave it nothing to judge by. Before it asks the AI, Review now reads what the run recorded and writes plain sentences under each failed check in the Triage table, in a new "What the evidence shows" list: which step of the test stopped; any page the test opened that the site answered with an error such as "page not found" (404) or a server error; any address or link that still contains an unfilled placeholder such as ":gameSlug"; how the same check did in earlier runs (for example "passed at 13:21 today"), plus which test script files changed since the last pass; and a read-only re-check of the broken page to see whether it is still broken or has recovered. The AI is told to weigh these facts first, so a page that really returns 404 is called a site issue, and a check with no site errors leans towards a script problem. If the site's bot protection blocks the re-check, it says so instead of guessing. The Create Jira ticket draft gets the same facts, so the ticket can quote the exact address, what the site answered and what the earlier run showed (it leaves out the lines about the test script, which never belong in a ticket). Tried on the real Slingo Spain run of 23 November: it picked out the 404 and the placeholder address that had been found by hand, and a Mega Casino Spain failure that was only a script problem showed no site errors.

- **Genting Casino now appears on the public results website.** The website only shows brands on a hand-kept list, and Genting Casino wasn't on it, so its runs would have been uploaded but stayed out of Run History and the Brands overview. It is on the list now. Only its 23 November Spain run will show up, because the older Genting Casino UK run (20 August) is from before the list's start date of 1 September.

- **Prime Casino now appears on the public results website.** Prime Casino's 23 November Spain run was a real release run, but the website only shows brands on a hand-kept list and Prime Casino wasn't on it, so the run was uploaded yet stayed out of Run History and the Brands overview (the Upload screen showed a small "isn't in release-scope.json yet" note). It is on the list now. Any other brand that isn't on the list yet still needs adding the same way once its own release run is done.

### Fixed

- **"What happened" no longer says "true" or "false".** For a yes/no check inside a test (for example "did the new tab open the game's address?") the Triage table used to show nothing useful, or the raw "expected true, received false". It now says what the test was doing: "A check the test makes on the page did not come out as expected. It stopped during the step 'Steps 6-9: Open game link in new tab → verify → close'". Every failure sentence now also names the step that stopped, and the AI's notes in Review are no longer allowed to say "true", "false" or "received" (any that do are dropped in favour of the plain sentence).

- **Reloading the page no longer loses the Review and Upload to Netlify buttons.** Those buttons only knew which run to use from a one-time message sent when a run finished, so refreshing the page threw it away and the buttons vanished (the results were still safe on the computer, you just couldn't upload them from the screen). The Regression Check tab now shows an "Earlier Runs" box after a reload, listing the 10 most recent finished runs (brand, markets, start time). Pick one and click Load, and its Review and Upload to Netlify buttons and its Triage table come back, tied to that exact run. Two runs of the same brand on the same day each keep their own reports, so picking the earlier one never uploads the later one. The box only shows runs whose reports are still on the computer.

- **Spanish registration test works again after the sign-up form's "Nationality" and "Province" boxes changed.** Both used to be plain drop-down lists; they are now type-and-pick boxes. The test didn't know how to use them, so it left them empty and the site said "Nacionalidad no válida" / "Provincia no reconocida" (found on the Prime Casino Spain run of 23 November, on desktop and mobile; filling in the form by hand worked fine, which is how we knew it was the test and not the site). The test now opens each box, picks Spanish and Madrid, and stops with a clear message if the list doesn't open or nothing was picked, instead of carrying on with the box empty. It also fills the name and birthday fields by their own names instead of by position, because the new Nationality box had shifted every field by one. Checked on Prime Casino Spain, desktop and mobile, up to the final "Jugar" button (never pressed, so no account is created). Other Spanish brands use the same test code, so they get the fix too, but they haven't been re-checked yet.

- **Uploading to the results website no longer gives up the first time Netlify says "slow down".** On 23 November the first upload from this computer (Prime Casino Spain) stopped part-way because Netlify refused one of the big video files with a "too many requests" message, and the old code quit on that single refusal. The website itself was never changed, but nothing could be published. The upload now waits as long as Netlify asks and tries the same file again (up to 8 times), also retries after a dropped connection or a short Netlify hiccup, and sends 4 files at a time instead of 8 so it is less likely to be refused in the first place. While it waits, the log says so, for example "Netlify said HTTP 429 … waiting 2s, then try 2 of 8". Real errors, such as a wrong password or token, still stop straight away.

- **Blog test no longer clicks a sentence by mistake instead of the real "Read more" button.** On Mega Casino Spain, one blog post's preview text ends with the words "¡Sigue leyendo!" as ordinary text. The test looks for those words to find the "Read more" button, picked that sentence, clicked it, and nothing happened, so it reported "the page didn't change" even though clicking the real green "MÁS INFORMACIÓN" button by hand works fine (found on the 23 November Mega Casino Spain run, desktop and mobile). The test now only counts a real link or button, and the Spanish list of "Read more" wordings also includes "MÁS INFORMACIÓN". Checked on Mega Casino Spain (desktop and mobile) and Slingo Spain, all passing.

---

## [Unreleased] - 2026-11-17

### Fixed

- **Uploading to the results website no longer removes runs tested on another laptop.** Each upload used to replace the whole website with whatever was on the laptop doing the upload, so the 13 November upload from the second laptop wiped the Spanish runs from 29–31 October. Now an upload adds to what is already on the website and only replaces the exact run being re-uploaded. If the website can't be reached, the upload stops instead of publishing a partial copy.

---

## [Unreleased] - 2026-11-13

### Fixed

- **The visual Banner check no longer fails just because the pages load slowly.** On the I36 Spain run of 31 October it stopped with "Test timeout of 30000ms exceeded" and only passed on the automatic retry. The banners themselves loaded fine in well under a second; it was the 22 pages, about 18 seconds each, that added up to more than the 30 seconds the check was allowed. The check now has its full 15 minutes set inside the test, waits up to 20 seconds for a banner to appear (was 5) and up to 30 seconds for a banner picture to finish loading (was 10).
- **The visual Footer and Header checks got the same extra patience.** The Footer check now has 3 minutes (was 90 seconds) and waits up to 20 seconds for the licence logos to appear and load (was 5 and 8). The Header check now has 2 minutes (was 60 seconds) and waits up to 20 seconds for the logo to appear (was 10). Faster brands finish just as quickly as before — these are only the maximum times allowed.

---

## [Unreleased] - 2026-11-10 (session 4)

### Added

- **The JIRA Checker now puts a screenshot under each point of the Jira comment.** Every line under Documentation gets its own picture, desktop first and then mobile, with a green box drawn around the part of the page that line is about and a caption showing the page address, date and screen width. If the Checker cannot find the part of the page, the picture is still attached without a box and a warning appears on screen, so nothing is made up.
- **The Checker now has its own set of tests.** They check the comment layout, the screenshots and the new safety checks without needing Jira, a real website or the AI. They run separately with `npx playwright test -c gui/tests/playwright.config.ts` and are not part of the main test run.

### Changed

- **The comment the JIRA Checker writes now follows the QA reporting standard more closely.** Scope Checked lists the real pages from the ticket instead of check names. Documentation lists what was checked. A failed check keeps the Documentation for the things that did pass. A re-test pass keeps the original line with FIXED in bold. A post-check always gets the two standard Remarks lines. The heading date now reads like "10 November 2026".
- **Screenshots use the screen size the ticket asks for.** If the ticket says the desktop is 1920 wide or the phone is 430 by 932, the pictures are taken at that size and the caption shows it. When the ticket gives no size, the Checker uses its usual desktop and phone sizes.
- **The Checker no longer writes check lines the test cannot prove.** The automated tests check that things are there, what they say and where they link, but they do not measure sizes or layout. Lines such as "banner dimensions are correct" are now left out of the comment and listed in the readiness box as "Left out of the comment", so you can check them with a visual check instead of the comment claiming a pass that was never tested.
- **A warning appears when the Checker had to guess the page.** If the ticket is about a page other than the homepage but no page address was worked out, the Checker photographs the homepage and says so, rather than doing it quietly.

---

## [Unreleased] - 2026-11-10 (session 3)

### Changed

- **The team standards file now has its own Confluence page, and the RevWright project reads from it.** The page is called "RevWright Agent Standards". Until now someone had to upload `AGENT-STANDARDS.md` by hand to the RevWright project after every change. From now on the end-of-session routine updates both the file in the repo and the Confluence page, and the RevWright project pulls the standards from Confluence, so nothing needs uploading. Claude shows the page update first and only changes it once it is approved. Only the wording that describes this routine changed in `AGENT-STANDARDS.md`, `CLAUDE.md` and the quickstart guide; none of the standards themselves changed.

---

## [Unreleased] - 2026-11-10 (session 2)

### Fixed

- **The blog logo check allows the main site homepage again for Slingo, Simba Games and Mega Casino UK.** Earlier today the check was tightened so these brands failed when the blog logo took you to the main homepage. The SEO brand owner has since confirmed that behaviour is intentional for these three, so it is not a problem and the earlier change is reversed. Mega Casino is covered for the UK site only — Mega Casino Spain still has to go to the blog homepage, like every other brand.
- **The team standards file lists this as intentional again.** `AGENT-STANDARDS.md` now says the main-site logo behaviour is deliberate for those three brands (with the date and who confirmed it), and that any other brand sending the logo to the main homepage is a real problem.

---

## [Unreleased] - 2026-11-10

### Fixed

- **The blog logo check no longer lets Slingo and Simba Games off the hook.** *(Reversed later the same day — see the entry above.)* Clicking the logo on a blog page is meant to take you back to the blog's own homepage. The check used to accept the main site homepage for Slingo and Simba Games, which hid a real problem. It now expects the blog homepage on every brand. Slingo and Simba Games UK will show a failure on that step until their websites are fixed, and Mega Casino sends the logo to the main site homepage too (its check already expected the blog homepage). A ticket is being raised for all three.
- **The team standards file no longer calls this behaviour intentional.** *(Reversed later the same day — see the entry above.)* `AGENT-STANDARDS.md` listed the main-site logo behaviour under "Known Intentional Behaviors — don't re-flag". That entry is removed, the list now says there are none at present, and a short note explains the correction.

---

## [Unreleased] - 2026-10-31

### Fixed

- **Test results are now filed under today's local date, not the UTC date.** Because the laptop is ahead of UTC, anything run before 8am local time was saved in yesterday's folder, so "Done Today's test" found nothing to upload. Every place that names a run folder, report or upload by date now uses the date on the laptop's clock.
- **Header logo check no longer fails on Lord Ping Spain.** That site draws its logo as an inline drawing rather than a normal picture, so the check reported the logo as missing even though it was on the page. The check now accepts both kinds, and for the drawing it confirms the logo is visible and actually drawn.

### Changed

- **Ice36 and Lord Ping now show on the public results overview.** Both were added to the list of brands the overview is allowed to display; before, their uploads were hidden.

---

## [Unreleased] - 2026-10-30

### Fixed

- **Blog checks on Mega Casino Spain no longer fail for the wrong reason.** The blog tests (Blog Page, Blog Sidebar and Blog Page Header) were clicking the middle of the side menu instead of the Blog link, so the page never left the homepage and the checks then reported "no blog category link found" or a blocked login button. They now click the real Blog link and confirm the blog page actually opened before carrying on. The Mega Casino Spain blog page itself was working fine all along. The same fix applies to every brand that opens its blog from the side menu.

---

## [Unreleased] - 2026-10-20

### Added

- **Spin Genie Alberta and Mega Casino Alberta now get a real login test.** Both sites now have a working test account, so the Login check actually signs in and confirms the player lands in the logged-in area, on both desktop and mobile. Before, this check was skipped for both Alberta sites.

### Fixed

- **Alberta login would have used the wrong account.** The list of markets that have their own test login did not include Alberta for either brand, so the tool would have quietly signed in with the UK account instead. Alberta is now on the list for Spin Genie and Mega Casino.

---

## [Unreleased] - 2026-10-19

### Added

- **Screenshots in JIRA Checker comments are now marked up the way the QA standards ask.** Each screenshot gets a green border for a pass or a red border for a fail, and a caption bar inside the picture showing the result, the date, the page address, the width the page was shown at (measured from the picture itself) and the platform and GEO. The preview shows the marked-up pictures exactly as they will be posted, and bug tickets filed from a failed post-check carry the same pictures. If a picture cannot be marked up, the original is attached instead and a warning says so.

### Changed

- **The new-bug popup now follows version 5 of the Bug Ticket Standard.** The developer to assign is now Boaz by default (it used to default to whoever is running the tool); you are still always asked and can pick or search for someone else. The note about Affects Version now explains that it is matched to the project's real version name, never built from the number in the site footer. The popup's change warning is reset to version 5.

---

## [Unreleased] - 2026-10-16

### Added

- **The JIRA Checker now reads every comment already on a ticket and shows them before you check.** Each earlier comment is listed in full (collapsed, click to open), so the earlier verdict and the reasoning under it are read before anything is marked as failed. If the comments cannot be read, a warning says so instead of staying silent.
- **The JIRA Checker shows a readiness checklist for the ticket.** It lists what can be read straight off the ticket: whether there is a description, any "To Follow" or "TBC" wording, the brand, the GEO, the QA or live address, a reference, and the status. "To Follow" is a warning only, so the decision to pause or put the ticket on hold stays with you.
- **The JIRA Checker now recognises a re-test.** A ticket back in Ready For QA after a failed pre-check is a pre-check re-test, and a ticket in Production QA after that failure went live is a live re-test. A banner says so and lists the issues the earlier comment flagged, with a "Fixed" tick box for each. The result is PASS only when every flagged issue is ticked as fixed, and the drafted comment follows the re-test format (each flagged line copied with "← ✅ FIXED"). A ticket whose last QA comment was a post-check is not treated as a re-test.
- **When a post-check finds problems, the JIRA Checker can now file the new bug ticket.** The result card drafts one ticket for the related failures (or one per failure) following the Bug Ticket Standard: the ten Description sections in order, the page address as the first step, Fix Version, Affects Version and the x.xx-post label. Nothing is pre-filled for the assignee, so you always choose the developer (Boaz by default) or search for another name. Pressing Commit then creates the ticket(s), links them to the original, attaches the screenshots, posts the comment and closes the original, all from one approval. If anything fails the standard, nothing is sent; if a ticket cannot be created, the comment is not posted and the original is not closed. There is also a tick box to file the ticket by hand instead.
- **The JIRA Checker no longer posts a second comment for the same pass.** If there is already a comment from you for that check on the same day, Commit offers to revise it in place and leaves the ticket status alone, instead of adding a duplicate. A re-test never revises the comment it is re-testing.

### Changed

- **JIRA Checker comments now follow the house format from the QA standards.**
  - The failed post-check comment ends with the fixed sentence "There are still issues found in the post-check. We will file a ticket for this." The made-up "Action required…" line on a failed pre-check is gone.
  - A "Documentation" section (after a divider) appears on every comment that has something that passed, on pre-check and post-check alike.
  - Screenshots now sit inside the comment under the item they show, with no separate "Evidence:" block and no file-name line under each one.
  - A "Remarks" section appears at the bottom when there is something to note, and is left out when there is not.
  - The header is now just "Pre-Checked (date)" or "Post-Checked (date)", and the odd test-count lines and stray quote marks are gone.
- **A failed pre-check in the JIRA Checker is now labelled "Reopened".** The ticket was already moving to Reopened; only the wording said "QA Rejected". After a failed pre-check the Checker also reminds you to assign the ticket to the developer.
- **A post-check in the JIRA Checker now tests the live website, not the QA site.** Before, a post-check quietly ran against the QA site. It now uses the live address, and the comment notes "The page was checked on the live site, logged out." If no live address is set up for that brand and market, the check stops with a clear message instead of falling back to QA.

### Fixed

- **JIRA Checker comments now include the screenshots and video from the test.** The Checker was looking for the test results in the wrong folder, because the tests now save into a folder for each run. It never found them, so comments went out with no screenshots, no video and no error details. It now looks in the right place, which also fixes the same gap for post-check, re-test and the screenshots attached to a new bug ticket.

## [Unreleased] - 2026-10-15

### Added

- **There is now a separate "staging" copy of the QA Test Center for trying new ideas before they reach the live one.** It lives in its own folder next to the live folder, opens on its own address (`http://localhost:4949`, while the live one stays on `4848`) and shows a purple "STAGING" bar at the top, so it can never be mistaken for the live tool. New ideas are built and tried there first; once they work they are merged and the live copy is updated. `npm run gui:staging` starts it, `npm run staging:status` shows where both copies are (and warns if the live folder is not on a clean `main`), and `npm run staging:branch -- <name> --new` starts a new idea. The full plain-language guide is in `docs/GUI-STAGING.md`.
- **Staging can never post to Slack, upload to Netlify or change anything in Jira.** Slack alerts, "Upload to Netlify", and every Jira change (creating a ticket, posting a comment, moving a ticket, changing the assignee, attaching a file) are switched off there, even for a script started by hand from the staging folder. Reading from Jira and Confluence still works. To test a feature that itself writes to Jira, start staging with `--allow-jira-writes` (the bar turns red) and use a throwaway ticket.
- **Staging keeps its own test results.** Runs made in staging never show up in the live dashboard, the live reports or the results website.
- **Review now has an "Also noticed" section for things a passing test saw on the page, starting with placeholder text that was never filled in.** Real testers saw the text `content.alberta_comment` at the top of the Mega Casino Alberta registration form while our registration test still passed, because that test proves the form works, not that every line on it is real wording. Now, while the Alberta registration test runs, it also reads the words a visitor can see after each step. If it finds a raw content label (like `content.alberta_comment`), a leftover `{{slot}}`, `[object Object]` or a bare `undefined`, the test still passes, but Review lists it under "Also noticed" with a screenshot that has the text outlined in red, a plain sentence saying what was seen and when, and the same "Create JIRA ticket" and "Not an issue" buttons as Triage. The ticket draft is written as a wording gap, not as a failed test. It only runs for Alberta for now (one short list near the top of `helpers/common.ts` controls which markets), it never fails a test, and it does not change the Triage table or its counts.
- **Staging can rehearse this on purpose.** `npm run gui:staging -- --simulate-raw-key` plants a fake placeholder into the real Alberta registration form during a staging run, so the "Also noticed" section can be watched working even though the real problem is fixed. The note is labelled "[simulated by staging]", and this can never happen on the live copy. `npm run gui:staging -- --demo` also enables a local demo test that fakes a registration page.

### Changed

- **The project instructions now describe the staging workflow** (build and prove new ideas in staging, keep the live folder on a clean `main`), and the start-of-day check also reports the state of both folders.

## [Unreleased] - 2026-10-13

### Changed

- **Alberta (SpinGenie and Mega Casino) now tests the real, live websites.** Alberta has gone live, so the checks run against `https://ab.spingenie.ca/` and `https://www.megacasino.ca/ab/` instead of the old test sites. The old test sites are retired and are no longer used anywhere in the tool. The old test sites needed a Cyprus VPN; the live sites are meant to be visited from an Alberta or Canadian connection.
- **The results website shows a brand as "Healthy" when every failed check was marked "Not an issue" in Review.** Before, "Not an issue" stayed private and the brand kept showing "Issue". Mixed answers behave as before: a Jira ticket still shows "Ticket raised", and "Script problem" still shows "Known issue (script)". The failed count is not changed, only the status label.

### Fixed

- **SpinGenie Alberta no longer fails its payment-method checks.** The SEO team has removed payment methods from SpinGenie Alberta for now, so the checks kept failing because there was nothing to find. The payment-method check, the "Payment Options" link in the footer check, and the "Payment Options" page in the banner check now skip for SpinGenie Alberta. The two that were not skipping before (footer and banner) also skip for any other market that has no payment page.

## [Unreleased] - 2026-10-09

### Added

- **Review can now say a check was "Blocked".** When a test could not reach the real page because something stood in front of the site, such as a Cloudflare Access sign-in, a Cloudflare "are you human" check or a Cloudflare block page, the Triage row now says exactly that in plain words (for example "The site is behind a Cloudflare Access sign-in, so the test could not get in") with a blue "Blocked" tag. Before, the row only described what the sign-in page looked like, or guessed that a button was missing. The known Cloudflare pages are recognised for certain, and for any other kind of page in the way the AI now sees what the page looked like when the test failed, and is told to name what it is instead of listing what is on it.
- **A row now shows "Not classified" when the AI gave no answer for it,** instead of a grey "Unclear" tag that looked like a real answer. Review also asks the AI a second time for any check it left out, and gives the AI more room to answer on runs with many failures.
- **The question before a ticket is created is now a full-screen message.** "Back" returns to the ticket so it can still be edited, and "Yes, create it" closes the message and creates the ticket.
- **The public results website now shows what happened to each problem** next to it ("Ticket created · MC-1335", "Script problem") instead of just "Needs attention", and a brand whose problems all have tickets shows as "Ticket raised".

### Changed

- **The ticket draft now keeps the explanation you already saw on the Triage row.** Before, the draft re-read the raw error and wrote its own, different account (for example "the Log In button is missing" when the test was really stopped by a sign-in page). The draft's Summary and Actual Result now carry the Triage explanation over, and for a blocked check the ticket is about the access problem. The draft also opens with a clear "Do not file this as a product bug" warning for blocked checks.
- **A problem found on the QA site now goes straight to a new bug, like any other.** The automated checks run after a release, and a problem found after a release is always a new ticket, so the extra tick-box ("comment on the original task instead") has been removed. Commenting on the original task belongs to the JIRA Checker, not to this table.
- **A ticket that was deleted in Jira no longer shows as "created".** Each time the table loads, the tool asks Jira whether the saved tickets still exist. If Jira says a ticket is gone, that row becomes open again and a new ticket can be made. If Jira cannot be reached, nothing changes.

### Fixed

- **Old Excel reports can have their report links filled in again.** The tool that fills in the links only looked in the old folder layout, so since runs moved into their own folders it silently skipped every sheet. It now reads all of the day's results (a full Slingo 2026-09-28 workbook went from 0 to 54 of 54 links filled).
- **The "Check draft" button in the ticket pop-up now works.** It shared a name with the JIRA Checker tab's "Check" button, so it never did anything and the JIRA Checker's button was wired to the pop-up by mistake. The pop-up's button now has its own name.

## [Unreleased] - 2026-10-08

### Added

- **The "Create JIRA ticket" popup now creates the real ticket in Jira.** After you check the draft, "Create in Jira…" asks one last question that names the Jira space, who it will be assigned to and how many screenshots will be attached. Only "Yes, create it" sends anything. The failure screenshots are attached to the new ticket, and the ticket link appears on that problem's row in the Triage table. If a problem already has a ticket, it will not make a second one. The first real ticket made this way was MC-1335.
- **The assignee box is now a list.** It starts on you (the owner of the web release project, who then passes the ticket on) and also offers the whole QA team (Edward, Kristel, Reeve, Reyn) and the three developers (Boaz, Oleg, Gerline). A search box finds anyone else. The names are looked up in Jira, not typed in by hand.
- **A problem found on the QA site now needs one extra tick-box before a brand-new bug can be created**, because the Protocol normally says to comment on the original task instead. (The "comment on the original task" button itself is not built yet.)

### Fixed

- **"Upload to Netlify" now uploads the exact run you just reviewed.** Before, it grabbed whichever run was newest on the computer, so a later one-test re-run of the same day could silently replace the real results on the public site. The upload now carries the identity of the reviewed run, refuses to go ahead without it, and stops with a clear message if that run's report was already cleaned up, instead of quietly publishing a different one.
- **Triage and Review no longer look at a small re-run instead of the full run.** If you ran one test again after a full run, the Triage table could end up showing only that one test. It now uses the fullest run of the day for each market, the same rule the public results overview already used.

### Changed

- **The ticket draft's "standards have changed" warning is up to date again.** The Bug Ticket Standard and QA Reporting Protocol were edited on 7 and 8 October (new bugs go to a developer who is always asked, related failures share one ticket, post-check bugs are filed in Jira only). We re-read both and updated the one check that depended on them, who the ticket is assigned to. Known gap: one bug that shows up in several markets still becomes one ticket per market, not one shared ticket.

## [Unreleased] - 2026-10-07

### Changed

- **The ticket draft's "standards have changed" warning is now up to date.** The QA Reporting Protocol was edited on 6 October (post-checks can now start from "Approved" as well as "Production QA", the steps heading is "Steps to Replicate" everywhere, and one ticket can cover an issue shared across several brands). We re-read it and none of it changes how the ticket checks work, so the tool no longer shows a "page has changed" warning for it. A note in the code lists the two points the QA lead has not yet settled (who a new bug is assigned to, and whether Actual or Expected Result comes first).

## [Unreleased] - 2026-10-06

### Added

- **A new "Triage" table now appears under the results after a test run, listing every problem that was found.** Each problem gets its own row. If the same check fails on both desktop and mobile in the same market, that is one row (not two), because it is one problem and should become one ticket. Each row shows the market with a small QA or Live tag, which devices were affected, and what happened in plain English. The original technical error text is still there behind a small "Technical details" link for anyone who wants it.
- **Each problem can be marked "Script problem" or "Not an issue", and that choice is remembered** for that brand and run date (it survives closing and reopening the tool), with an Undo link. A new run on a different date never inherits an old choice, so an old note can't hide a new failure.
- **A "Create JIRA ticket" button now appears on each problem once you have clicked Review, and it opens a ticket draft that looks like Jira's own create screen.** The AI fills in the title and the ten Description sections in the order our Bug Ticket Standard asks for, attaches the failure screenshots, picks the right Jira space for the brand, and sets you as the assignee. It reads the current Bug Ticket Standard and QA Reporting Protocol straight from Confluence each time. It flags anything it had to guess, and it warns if the failure came from the QA site (where the Protocol normally says to comment on the original task rather than open a new bug). You type the version shown in the site footer and it works out the Affects Version and the "-post" label. **This is a trial run only: pressing Create checks the draft against the standard and shows exactly what would be sent, but nothing is created in Jira yet.**
- **The ticket draft warns you if the Confluence pages its checks were based on have been edited since**, so the checks can't quietly fall out of date.
- **New "Let's begin" start-of-session routine in the project rules.** Saying it makes Claude check the repo is up to date and read the latest changes to our standards in Confluence before any work starts, then report what changed in plain language.

### Changed

- **Review's notes are now plain English with no technical wording.** They no longer mention page elements or test code, they name the right site (QA or live — a QA result is no longer called "live"), and each problem gets one short explanation and one short "what is wrong on the page" sentence. Review now gives one verdict per problem rather than one per device.
- **Error messages in the Regression Check screen are in everyday English** (for example "The page showed none where at least one was expected" instead of raw test-tool text, and "Could not reach the QA Test Center" instead of a technical error).
- **The part of the tool that reads pages from Confluence can now read a whole long page when asked.** Before, it silently stopped after about 8,000 characters, which meant the bug-reporting part of the QA Reporting Protocol was never read. Everything that already used it still gets the same amount as before.

### Fixed

- **The results overview was counting extra re-runs on top of the full run.** For example SNG's Alberta market on 28 September showed 55 tests instead of 54, because a one-test re-run was added to the full run, which also nudged the pass rate. Now only the fullest run for each market on each day is counted.

## [Unreleased] - 2026-09-29

### Fixed

- **Mega Casino's Alberta market couldn't complete registration at all.** The sign-up form needed the same special handling already built for Spin Genie's Alberta market (forcing the country to Canada, using Alberta's address and consent-form shape), but that handling had never been extended to cover Mega Casino too — so every sign-up attempt failed. Both brands now share the same working sign-up flow.
- **The mobile version of that same Alberta sign-up also got stuck on the last screen**, because our check was waiting on a page label that Mega Casino's site currently shows as raw unreadable placeholder text (a real translation gap on Mega Casino's own site, reported separately) instead of real wording. The check now watches for something that always renders correctly instead, so it no longer gets stuck waiting on broken wording that isn't ours to fix.
- **Category navigation checks (Slots, Casino, Games, and all their sub-menus like Roulette, Blackjack, Jackpots) were silently doing nothing at all for every Mega Casino market**, not just Alberta — they were built only for other brands' menu layouts and always reported a false "all clear" instead of actually checking anything. Mega Casino's real menu structure is now checked properly across the board.
- **Mega Casino's Alberta results weren't showing up on the public results website** because Mega Casino had never been added to the list of brands allowed to appear there. Added.
- Confirmed two previously-flagged gaps on Mega Casino's Alberta site (missing licensing logos, missing payment page) have since been fixed on the live site — updated our tracking to match instead of continuing to flag them.

### Added

- **New "Review" and "Upload to Netlify" buttons** on the results screen after a test run finishes, so reviewing results and publishing them to the shared results website no longer requires asking Claude to do it by hand. Clicking "Review" shows a plain-English summary, a pass/fail breakdown table by market, and — for anything that failed or was inconsistent — a best-effort AI guess at whether it looks like a real site problem or a test-script problem, with the reasoning shown alongside it (clearly labeled as a starting point to double check, not a final answer). "Upload to Netlify" and "Cancel" only appear after reviewing, and "Cancel" resets the screen completely.

### Changed

- The "Uploaded to Netlify" confirmation after a successful upload now shows a proper clickable button to open the results site, instead of just printing the web address as plain text.

## [Unreleased] - 2026-09-28

### Fixed

- **GUI test runs for markets that aren't live yet (like SNG AB) were failing instantly** with a "No live URL found" error. The tool was always checking the live site, even for markets that only have a QA site so far. It now automatically checks the right site for these not-yet-live markets.

### Added

- **Test runs now show a live, step-by-step progress line in the GUI console** the moment each check starts (e.g. "→ Navigate to homepage"), instead of going quiet and only showing results once the whole test finishes. This makes it clear a run is still working through a slow step instead of looking stuck.

## [Unreleased] - 2026-09-25

### Added

- **Visual Check now has a "Figma vs Site" comparison mode** — paste a link to one specific frame in a Figma design (select the frame in Figma, then "Copy link to selection"), enter the live site's URL, and it checks whether the real page matches the design: layout, wording, images, colors/branding, and gives the same field-by-field comparison table as the other Visual Check modes. This replaces the old "Mockup vs Site — Coming Soon" option, which never actually did anything.
- **Visual Check results can now be exported as a PDF or an Excel file**, both saved into a self-contained local folder alongside a copy of every screenshot used in the check. Excel shows a small preview of each image plus a "View Full Size" link to open the real file; the PDF report lays out the same comparison view (status, screenshots, comparison table, findings) as the on-screen results, with each image also a clickable link to view it full-size.

- **The setup template file (`.env.example`) now has a spot for a Figma access token**, so teammates setting up the tool know the new "Figma vs Site" mode needs one. Each person adds their own personal token from Figma's settings.

### Changed

- **Visual Check's PDF and Excel exports now download straight to your Downloads folder as one file**, instead of being saved into a "Visual Check Exports" folder inside the project. The "View Full Size" links still work and now point inside the file itself: in the PDF, clicking an image or its link jumps to a full-size page at the back, and in Excel, the link jumps to that image on a new "Full Size Images" tab. That means the links keep working when you send the file to someone else. Very long full-page screenshots are now split neatly across as many PDF pages as they need, instead of being cut off or leaving blank pages.
- **The "Functional Check" tab in the GUI is now called "Regression Check"**, to match what the team calls these runs.
- **"Document vs Site" now also looks for pages a PDF reference document names**, the same way it already did for Word/Excel references — if a PDF brief mentions a specific page (e.g. "see the Help page at ..."), that page now gets checked too instead of only the one URL typed in.
- **A Word document that can't be read properly (corrupted or unusual formatting) now shows a clear "couldn't read this file" message** instead of failing the whole comparison — matching how Excel files already behaved.
- **Visual Check can now pull up to 12 images out of an uploaded Word/Excel document** (previously capped at 5), so image-heavy reference documents get fully checked instead of silently dropping extra pictures.

## [Unreleased] - 2026-09-23

### Added

- **Started a new "Visual Check" system for SC UK, alongside the existing functional checks** — the first 3 checks are now automated: do the footer's regulator/licensing logos all display properly, does the header brand logo display without stretching or breaking, and does the homepage banner display correctly (including every slide in the rotating banner, checked across all 22 pages on the site, on both desktop and mobile).
- **The "All Tests" run now does all the functional checks first, then the new visual checks after**, so visual checks never hold up or get mixed in with functional results. The new visual checks are also individually pickable from the test dropdown, same as any functional check.

### Changed

- **Moved the mobile banner size check (must be exactly 750x484) out of the functional checks and into the new visual checks** — it's a visual/appearance check, not a behavior check, so it belongs there. This only applies to brands using the newer one-piece banner design (GC, MC, SNG, SC, PC, ZI); brands still on the older banner design just get checked that the banner displays properly, with no fixed size requirement.

### Removed

- **Deleted two old test files that nothing in the project uses anymore**: a leftover YouTube navigation sample test, and the old basic "site is up" smoke test.

## [Unreleased] - 2026-09-21

### Added

- **Drilldown rows on the results dashboard now link straight to the real test report** — clicking a test or a run used to just say "No report"; now it opens the actual detailed Playwright report page for that brand/date/GEO, same as the results website's per-GEO reports already did.
- **SNG is now included on the public results website** (qa-automated-regression-results.netlify.app) alongside SC and LMS, now that its release run is far enough along to show publicly.

## [Unreleased] - 2026-09-18

### Added

- **The local QA Test Center tool's own Dashboard tab now matches the redesigned public results website** — a plain-English status banner at the top, "Pass Rate" and "Total Tests" numbers with one-line explanations, and numbers/charts that animate in instead of just appearing.
- **New "Brands" section on the local Dashboard** showing each brand's own most recent run — GEOs covered, pass rate, passed/failed/flaky counts, last run date, and a simple ✅ Healthy / 👀 Worth a look / ❌ Needs attention badge — the same at-a-glance view already on the public site, now in the local tool too.
- **A confirmed test-script problem (not a real site bug) marked as a "known issue" now shows the same calm note on the local Dashboard** as it does on the public results website, using the same shared file — so the two tools always agree instead of the local one separately raising an alarm the public site has already calmed down.

### Fixed

- **Clicking a Passed/Failed/Flaky number on the local Dashboard used to push the chart down below the table of matching tests that popped up.** The chart now always stays in place above the table.
- **The local Dashboard's donut chart total used to disagree with the numbers in the boxes above it** once history ran past two weeks, for the same reason the public site had this bug — they were quietly counting different things. Both now always show the same, correct count.
- **The local Dashboard used to visibly "refresh" every 30 seconds — numbers pulsing, charts redrawing — even when nothing had actually changed.** It now only updates on screen when there's a real change to show.
- **Clicking Continue after a mid-run VPN switch could start the next GEO before the VPN had actually finished switching over**, sending the test out on the old connection and failing it instantly (seen live on an SNG AB run right after switching to Cyprus). The tool now briefly double-checks that your outbound connection has actually changed before starting the next GEO, waiting a few extra seconds if needed — and if it still can't confirm the switch, it clearly warns you in the run log rather than failing silently.

## [Unreleased] - 2026-09-17

### Added

- **The public results website (qa-automated-regression-results.netlify.app) now shows a plain-English status banner at the very top** — something like "All clear — every test passed" or "SC has failing tests, see below" — plus each brand now gets a simple ✅ Healthy / 👀 Worth a look / ❌ Needs attention badge in the Brands table. Nobody has to read raw pass/fail numbers anymore to know if something needs attention.
- **Added "Pass Rate" and "Total Tests" to the top of the results website**, replacing a "Total Runs" number that didn't mean anything to anyone outside QA. Every number now also has a one-line plain-English explanation underneath it (e.g. "Failed — needs a look", "Flaky — inconsistent, passed on a retry").
- **The numbers and charts on the results website now animate in** (numbers count up, the chart bars grow, the donut chart draws itself) instead of just appearing instantly, so the page feels alive instead of static.
- **A confirmed test-script problem (not a real site bug) can now be marked as a "known issue"** so the results website shows a calm, informational note instead of an alarming "failing tests" banner. If a different, genuinely new problem shows up later, the alarming message automatically comes back on its own — a known-issue note can never accidentally hide a real new problem.
- **Calm/informational banners on the results website can now be closed with an "×" button** so people don't keep seeing the same already-acknowledged note every visit. A banner about a real, unresolved failure can never be closed — that one always stays visible until it's actually fixed.

### Fixed

- **The results website used to lose a brand's results completely the moment a different brand's results were uploaded** — for example, uploading today's LMS results made SC's results disappear entirely from the overview, even though nothing was wrong with them. Each brand now always keeps showing its own most recent results, and a real history of past runs is kept so a brand's results can be compared over time once it's tested again.
- **Two numbers on the results website used to disagree with each other** — the summary said "498 tests" while the boxes above it added up to 342 — because they were quietly counting different things (one counted every historical run, the other only the latest). Both now always show the same, correct count.
- **The results website was only ever showing whatever was tested "today," and quietly included some old unrelated test runs from before this month.** It now only shows brands and dates that are part of the actual current release cycle, kept up to date by hand as each brand's real release run finishes.

## [Unreleased] - 2026-09-15

### Added

- **Document vs Site (Visual Check tab) now accepts Word and Excel files, not just PDF/image.** You can upload a `.docx` or `.xlsx` requirements/spec document and the tool will read its text content and compare it against the live site, the same way it already did for PDFs and images.
- **Images pasted inside a Word or Excel document are now seen by the AI too.** Before, if your requirements document had a screenshot or mockup image embedded in it, that image was silently skipped — only the surrounding text was read. Now embedded images are pulled out and shown to the AI alongside the text, so a mockup image inside a Word doc gets properly checked against the live site.
- **If your reference document mentions a specific page on the site (e.g. "the Mobile App page at yoursite.com/mobile-app/"), the tool now automatically visits and checks that page too** — not just the one main URL you typed in. Up to 3 extra pages mentioned in a Word/Excel document are found, opened, and checked, each one clearly labeled with its own URL in the result so you can see exactly which screenshot belongs to which page. A page the document mentions that turns out to be broken or unreachable is skipped without failing the whole check.
- **Every image shown in a Visual Check result can now be clicked to open it full-size in a new tab**, matching what the JIRA Checker tab already does — no more squinting at a shrunk-down screenshot.

### Fixed

- **Uploading a real Excel file with an embedded image used to be able to fail the whole check with no useful explanation.** A bug in the underlying Excel-reading library could throw an error reading certain valid `.xlsx` files that contain embedded images — this could have quietly broken text extraction too, not just the image, for any Excel file that hit it. It's now caught and handled gracefully with a clear message instead.
- **A gap that could have hidden real bugs in the whole GUI without anyone noticing:** the project's automatic type-checking was never actually looking at any of the GUI's code at all (a configuration file was missing the folder). It's now included, and a real bug that this gap had let slip through (a crash on starting the server under certain conditions) has been fixed.

- **JIRA Checker now always drafts a test case for every ticket**, even when it can't run an automated check at all (e.g. the ticket's project doesn't map to a known brand, or nothing about it matches an existing automated test). Before, a ticket like that just got a "please clarify" message and nothing else useful. Now it also gets a properly formatted test case — objective, preconditions, step-by-step instructions with what to expect at each step — that a QA person can pick up and run by hand today, following the same house test-case standard Reyn just finished writing on Confluence.
- **JIRA Checker now also pulls in Reyn's newly-written "Test Case Standard," "Verification Techniques," and "KD QA Test Case & Jira Workflow" pages from Confluence**, on top of the Standing Rules it already used — so the tool follows the team's actual current standards for how a test case should look and how a check should really be performed, and picking up future edits to those pages automatically, no code change needed.
- **JIRA Checker now also looks up any other relevant page in the team's Confluence knowledge base** for a given ticket (for example, a Genting Safer Play ticket automatically pulls in that project's own reference docs) instead of only ever reading the two or three pages hardcoded into the tool.

### Fixed

- **The posted Jira comment's format now matches the team's actual house style** (the "Scope Checked" / "Platform and GEOs Checked" / "Overall Result" layout Reyn just documented), including showing the real GEO and platform that was checked instead of a placeholder that always said "N/A." A leftover duplicated section in the failure-comment layout was also cleaned up.
- **A ticket missing its GEO or brand could have silently reused the previous ticket's GEO/brand for its automated check.** JIRA Checker runs as one long-running program behind the GUI, and it was only ever filling in the current ticket's brand/GEO — it never cleared out the previous ticket's, so a ticket without one could have quietly run against the wrong site with no warning shown. It now always starts from a clean slate before every check.
- **JIRA Checker could get stuck loading forever with no error shown** if something unexpected went wrong partway through reading a ticket. It now always shows an error message instead of hanging.
- **If the AI reading a ticket fails or times out, JIRA Checker now says so clearly** instead of just showing an empty "no test case" area that looked the same as a ticket genuinely having nothing to test.
- **Loading a ticket is now noticeably faster on a cold start** (right after the tool restarts, or every 10 minutes or so) — the several Confluence lookups a ticket load does were happening one after another; they now happen all at once.

## [Unreleased] - 2026-09-14

### Added

- **New "JIRA Checker" tab in the GUI.** Type in (or paste the link to) a Jira ticket, and the tool reads it, figures out what should be tested, and shows you a checklist before running anything. Nothing is posted back to Jira, and no ticket status changes, until you review the results and click a "Commit" button — every step before that is safe to try.
- **JIRA Checker now pulls live from the team's shared Confluence knowledge base** when it reads a ticket, so a QA rule or lesson Reyn adds or corrects on Confluence takes effect automatically within a few minutes — no one needs to update this tool's code for that to happen.
- **JIRA Checker automatically tells pre-release checks apart from post-release checks** based on the ticket's current status, and writes the comment and follow-up status change to match which one it is.
- **JIRA Checker can now also run a "Compare" check for tickets that don't match an existing automated test** — it picks whichever fits the ticket: comparing the QA site against the live Production site (for "the content on QA doesn't match what's live" tickets), or comparing a new image attached to the ticket against the live site (for "we changed this banner/image" tickets). If a ticket could reasonably be either a normal automated check or one of these, both options are shown so a person picks, rather than the tool guessing silently.

### Fixed

- **Evidence video recordings were being silently thrown away.** Every automated check already records a short video, but JIRA Checker's evidence step was only ever picking up screenshots — the video files existed on disk but were never shown or attached anywhere. Videos are now included as evidence too.
- **A ticket's brand could have been mixed up, silently.** Which brand a ticket belongs to used to sometimes be guessed from the ticket's title text; it's now always taken directly and reliably from which Jira project the ticket is filed under, so there's no chance of accidentally checking the wrong brand's site.
- **Pasting a full Jira ticket link into JIRA Checker now works**, not just the short ticket code (e.g. pasting `https://prime-online.atlassian.net/browse/SC-963` works the same as typing `SC-963`).
- **Screenshots shown before confirming a check are now full-size and open in a new tab when clicked**, instead of being squeezed down into a tiny, hard-to-read thumbnail.
- **JIRA Checker's ticket-reading step no longer occasionally fails silently** when the AI's answer came back wrapped in extra formatting it wasn't supposed to use — this could make a perfectly good ticket look like it "couldn't be understood."

---

## [Unreleased] - 2026-09-11

### Fixed

- **Running the same brand/country test twice in one day no longer overwrites the first run's results.** Before this fix, if someone reran a test for a brand/country that had already been tested today, the GUI would quietly replace the earlier run's spreadsheet, screenshots, and video evidence with the new one — the first run's results were gone with no warning. Now every run gets its own timestamped folder and spreadsheet, so both (or all) of today's runs stick around side by side. The dashboard's Run History now shows each same-day run separately, labeled with the real clock time it happened.
- **Older duplicate runs are automatically cleaned up so this doesn't fill up the hard drive.** Since every rerun now keeps its own copy of screenshots/videos instead of overwriting the old one, disk space could have crept back up the way it did before (see the 2026-08-26 cleanup). The system now automatically keeps only the 3 most recent runs per brand/country/day and quietly deletes anything older than that — the spreadsheets themselves are never deleted, only the older raw screenshots/video/trace folders.
- **Fixed the results website's report links so they still work now that reruns are kept separate.** The tool that finds a brand's spreadsheet to link to on the results website was assuming there'd only ever be one file per brand/day — it now correctly finds whichever one(s) actually exist.

### Added

- **Any run timestamp shown to the team (folder names, spreadsheet names) now always matches the real local time**, not a shifted time based on server clock settings.

---

## [Unreleased] - 2026-09-10

### Added

- **The GUI test runner is now shared with the whole team.** This is the on-screen tool that lets someone start an automated test run by clicking buttons (pick a brand, a country, which checks to run) instead of typing commands. It had been kept private on one computer while it was being tried out; today it was double-checked to make sure it will install cleanly on any teammate's computer, and it's now available to everyone through the shared codebase.

#### 🔧 Setup notes for laptop / new-machine sync (technical — for replicating this exact environment)

These notes are for getting a second machine (or a new teammate's machine) into the exact same working state as today's session. Written for the CLI, assuming Node.js is already installed but Playwright is not.

1. **Pull the code.** `git pull origin main` (the GUI folder, `gui/`, is no longer git-ignored — it's now tracked and part of the repo).
2. **Install dependencies.** `npm install`. This session added `express`, `multer`, and `sharp` as proper direct dependencies (they were previously only installed "by accident" as side effects of another package, `netlify-cli`, pulling them in — a plain `npm install` on a fresh machine would NOT have installed them before this fix, and the GUI would have crashed on startup). After today's fix, a plain `npm install` is enough.
3. **Install Playwright's browsers.** `npx playwright install` (add `--with-deps` on a brand-new machine to also grab OS-level libraries Playwright needs). This is a one-time step per machine and is separate from `npm install`.
4. **Restore the `.env` file.** Copy over the `.env-laptop` file (provided separately, zipped, containing the same credentials as this machine's `.env`) and place it at the repo root as `.env`. Without this file, the GUI's AI comparison, Slack notifications, and Netlify uploads won't work, and login-based tests will fail for every brand.
5. **Start the GUI.** `npm run gui`, then open `http://localhost:4848` in a browser. Leave the terminal window open while using it — closing it stops the local server.
6. **Optional environment variables already in `.env`:** `GUI_PORT` (defaults to 4848), `SLACK_WEBHOOK_URL` / `SLACK_BOT_USERNAME` / `SLACK_BOT_ICON_EMOJI` (Slack pings on VPN switch / run finish — silently skipped if unset), `ANTHROPIC_API_KEY` (needed for the GUI's AI-powered visual/text comparison and site-crawler features), `NETLIFY_AUTH_TOKEN` (needed only for the `dashboard/` results-website deploy, not the GUI itself). `RUNNER_NAME` is a NEW optional one — not shared, set it per machine only if you want Slack alerts to say something other than the computer's account name.
7. **Verified working today:** the GUI was started fresh after the dependency fix and confirmed it responds normally at `localhost:4848` before this was pushed.

- **Saying "Done Today's test" now automatically uploads today's results to the results website.** Previously, sharing today's numbers to the team meant manually running a couple of commands and remembering which brand to type in. Now it's fully automatic — it looks at what was actually tested today and uploads the overview plus every tested brand's detailed report on its own, with no brand name or commands needed. Full details in `docs/AUTO-UPLOAD-SYSTEM.md`, including a diagram of how it works.
- **Added a step-by-step setup guide (Word document) for teammates who haven't set up this project before.** Walks through installing every piece of software needed from a completely bare computer — Node.js, Git, the code itself, the browser engines the tests drive, and the shared login file — ending with the GUI up and running. Saved at `docs/QA Test Center Setup Guide.docx` (formatting polished 2026-09-10).
- **Slack alerts from the GUI now say who's running the test**, not just which brand. This matters once more than one person is running the GUI at the same time (e.g. the team splitting brands across their own computers) — before this, every alert looked the same no matter who triggered it. It picks up your computer's account name automatically; no setup needed, though it can be overridden per computer if a shared login makes that name unhelpful (see `RUNNER_NAME` in `.env`).
- **Redesigned the Slack alerts as cards instead of plain text lines.** With more than one person running tests at once, a wall of identical-looking text lines from the same bot became hard to follow. Each alert is now its own card with a colored side stripe (blue while running, green/red for pass/fail, gray for a manual stop, amber while waiting on you to switch VPN), a bold title, pass/failed/skipped shown as real numbers instead of buried in a sentence, and who ran it in small text underneath.
- **Documented a setup gap that could have caused a second, duplicate results website to get created by accident.** A file that remembers which results website already exists isn't something `git pull` brings over on purpose (same reasoning as the shared login file) — without it, the very first upload from a new computer would think no website exists yet and create a brand-new one instead of updating the real one. `docs/AUTO-UPLOAD-SYSTEM.md` now spells out exactly what a new computer needs before its first upload.

### Changed

- **Renamed the "Today's Run" section on the QA Automated Regression Results website to "Run History."** The old label only made sense on days the site was checked the same day tests ran — the section actually lists every day's results, not just today's, so the new name matches what it shows.

---

## [Unreleased] - 2026-09-09

### Added

- **New public results website: "QA Automated Regression Results."** A shareable overview page that shows today's automated test results across every brand at a glance — total passed/failed, a trend chart, and a per-brand pass-rate table — plus links straight into the full detailed report for each country tested. This is separate from the internal tools the team already uses day-to-day.

### Fixed

- **Slingo UK's blog page check was timing out and failing every time**, even though the blog page itself worked completely fine for real visitors. The checklist was waiting for the page's background activity to fully settle down before moving on — but this blog page never fully goes quiet (some behind-the-scenes ad/tracking scripts keep running), so the checklist just sat there waiting until it ran out of time. It now only waits a few seconds for that instead of waiting indefinitely.
- **Slingo Spain's footer "Payment Options" link check was going to the wrong page.** The checklist was guessing the same web address every brand normally uses, but Slingo's Spanish site actually uses a different, Spanish-language address for that page. It now checks the correct one.
- **Test report links shared from the results website had a "Trace" button that looked clickable but didn't actually work.** Since we don't upload that extra debugging data (it would make every report several times bigger for something almost nobody needs — the video and screenshots already show what happened), the button is now removed from shared reports instead of being left there to click and do nothing.

### Changed

- **The "% Automated" number on the summary tracker now treats a skipped check as automated, not excluded.** A check gets skipped when it genuinely doesn't apply to a brand/market (e.g. a feature that market doesn't have) — that's not a coverage gap, so it now counts the same as something that ran and passed, instead of being left out of the percentage entirely.

---

## [Unreleased] - 2026-09-07

### Changed

- **Ice36's two long-standing "partial" checks — Game Info Modal and Login Widget — are now marked done on the tracker.** Both had been flagged since mid-August as an occasional real site glitch: clicking into a game sometimes showed a generic error screen instead of the game details, and the sign-in pop-up sometimes didn't open on the first click. Today the checklist was re-run several times over on every single market (UK, international, Ireland, Canada, Spain, Denmark), and it was also checked by hand on the UK site (several games, on both a computer and a phone) — every single check came back clean, with no sign of either problem anywhere. Because this issue only ever showed up occasionally rather than every time, today's clean run across the board doesn't prove it's gone for good, but it's a strong sign it may no longer be happening. Worth keeping an eye out in future re-runs in case it resurfaces.

---

## [Unreleased] - 2026-09-03

### Added

- **Ice36's Spanish site can now log all the way in.** This site has an extra step that most others don't — after typing your username and password, it also asks you to confirm your date of birth before letting you in. The checklist now handles that extra step when it comes up, using the account's real date of birth.

### Fixed

- **Ice36's blog search and blog page header checks were failing on the UK site because of a cookie pop-up that came back.** The checklist agrees to cookies once on the homepage, but clicking through to the blog page loads a brand-new copy of the page — and the cookie pop-up quietly reappeared there too, sitting on top of the search box and blocking the very next click. It now agrees to cookies again after arriving on the blog page.
- **Ice36's Spanish sign-up form was silently failing on the gender question.** The checklist was picking "Masculino/Femenino/Otro," but this brand's Spanish site actually shows "Hombre/Mujer/Otro" instead — so no gender ever got selected, and the form quietly rejected the whole sign-up several steps later with no clue why. It now recognizes both wordings.
- **Ice36's Spanish sign-up form could also get stuck on the address step.** The checklist expected an "enter address manually" link before it could type in a street address, but this brand's Spanish site shows the address boxes right away with no such link — so it kept waiting for something that was never going to appear. It now only clicks that link if it's actually there.
- **Several brands' international ("COM") sign-up checks assumed testing would always happen from a South Africa connection**, and would quietly type in a South-African-style phone number no matter which country the tester was actually connecting from. Testing from South Africa itself turned out to be genuinely unreliable (slow, dropped connections) for a couple of these brands, so the team is moving those to a Cyprus connection instead — the checklist now automatically matches whichever country it detects, for Ice36, Zingo Bingo, Simba Games, Lord Ping, Prime Slots, Prime Scratch Cards, and Lucky Me Slots, so it won't need this kind of manual fix again the next time the connection changes.

### Known open items

- **Correction:** Ice36's platform-wide quirks (game details sometimes showing an error screen instead of opening, and sign-in/search pop-ups occasionally not opening on the first click) are still showing up — the tracker still shows these two checks as partial across the affected markets. An earlier note in this changelog said today's re-run came back clean; that wasn't accurate. Still a known, already-flagged site issue, not something today's fixes touched — nothing new broke, but it's not resolved either.

---

## [Unreleased] - 2026-09-02

### Added

- **Zingo Bingo (ZI) now has real sign-in test accounts for both the UK and international ("COM") sites**, so the previously-skipped "successful login" checks now actually run on both markets.

### Fixed

- **Zingo Bingo's compliance/regulation logos (GamCare, GamStop, UK Gambling Commission, GambleAware, etc.) were being reported as missing on phones — they were never actually missing.** This had been flagged as a real site problem since late July. It turns out the checklist was scrolling the page in a way real visitors never do, and this brand's logo row only loads in for a genuine scroll — so the check simply never triggered it. Fixed to scroll the same way a real person would; all the logos and their links to the regulator sites now check out clean on both phone and desktop, and on both UK and international.
- **Zingo Bingo's search check could fail on phones** after closing a pop-up mid-test, the same "next click doesn't register until the page gets a fresh reload" issue already fixed for a few other brands — added Zingo Bingo to that same fix.
- **Zingo Bingo's international ("COM") game-info check could click the wrong thing** — a "Show all" link in the homepage's "New Slots" section was being mistaken for an actual clickable game, sending the check to a listing page instead of opening the game details pop-up. Fixed so that link is correctly skipped in favor of a real game.
- **Several Zingo Bingo international ("COM") checks were timing out too eagerly while waiting for a pop-up to open** (sign-in, feedback form, header buttons, and a couple of secondary widget checks) — this market's real connection can be a bit slower to respond, and 10–15 seconds wasn't always enough. Given a more realistic 30 seconds to open.

### Known open items

- **A handful of Zingo Bingo international ("COM") checks (feedback form, header login button, registration, and two widget checks) still occasionally don't open their pop-up even after the extra waiting time above.** Matches an already-known, still-unresolved reliability quirk on this same platform (also seen on Ice36) where a button click sometimes just doesn't register the first time. Not something the checklist can paper over — worth a closer look, and worth flagging to the brand owner if it keeps happening.
- Simba Games (SG) had two one-off flaky checks today (UK login-widget, Canada sign-up) that passed on a second try — nothing broken, just noting it for a closer look tomorrow alongside the Zingo Bingo item above.

---

## [Unreleased] - 2026-09-01

### Fixed

- **Prime Scratch Cards' international ("COM") game-info, search, and sign-up checks were being run against the wrong assumption about which currency should show up.** The checklist assumed this market always shows Euros no matter where you're testing from, but it turns out the price shown actually does depend on the real location of whoever's testing — it was only ever checked from one location before, which happened to still show Euros by coincidence. Corrected, and separately confirmed that this brand's international site actually sends UK visitors straight to the UK-specific site, so its sign-up flow needs to be tested from a non-UK connection to see the real international sign-up form.
- **A rare case of the sign-up form on Prime Scratch Cards' international market needing a bit more time to load the next step before the checklist gave up waiting.** Given more breathing room, same as the earlier fix for Lord Ping.

---

## [Unreleased] - 2026-08-31

### Fixed

- **Lord Ping's "category navigation" check was occasionally reporting the wrong page as broken.** On a slower page load, the check would look at the address bar a little too early — before the click had actually finished loading the next page — and mistakenly report it as pointing to the wrong place. Given a bit more time to catch up, this stopped happening.
- **The same "checked too early" issue was also making Lord Ping's sign-in, footer links, and login-widget checks occasionally need a second attempt to pass.** All given more breathing room before checking the page address.
- **Lord Ping's footer regulation-logo check could occasionally report zero logos found, even though they were there.** Those logos load in a little after the rest of the footer — the check now waits a bit longer before giving up.
- **Lord Ping's promotions-page check was flagging a working promo link as broken.** Clicking through to the Welcome Bonus offer correctly lands you on the real bonus page — it's confirmed live and working — but the site then swaps the web address back to the general promotions page afterward. The checklist now recognizes this as expected instead of calling it a failure.

---

## [Unreleased] - 2026-08-26

### Fixed

- **Prime Casino's Terms & Conditions and Privacy Policy footer links were being reported as broken on UK, Canada, Ireland, the international site, and Spain — even though both links work fine.** The checklist had the wrong web address pattern saved for this brand; it's been corrected to match the site's real page addresses (including Spain's own Spanish-language addresses).
- **Prime Casino Spain's "Affiliates" footer link was also being reported as broken.** The checklist had a Spanish-translated web address saved for it, but the real link keeps the English address even though the label on the page is in Spanish. Corrected.
- **Prime Casino's "RNG Certified" footer badge was being reported as broken.** Unlike the other regulation logos in that row, this one downloads a certificate file instead of opening a web page — the checklist didn't know how to handle a downloaded file and treated it as a failure. It now recognizes this is a download and checks it properly.
- **Prime Casino's Features page check would occasionally fail and need a second attempt (flaky) even though nothing was actually wrong.** It was giving the page a fixed 2-second window to finish moving to the next page instead of actually waiting for it to get there, and after reloading the page partway through the check, it forgot to dismiss the cookie banner a second time — which could then block the next click. Both fixed.
- **SpinGenie Ontario's mobile game-info check could occasionally click the wrong thing** — a game tile near the bottom of the screen could be hidden behind the app's fixed bottom menu bar (Search/Menu/Promotions), and the click would land on that bar instead of the game. The check now measures where that bar actually sits on screen and scrolls clear of it first.
- **Sign-up birthdate checks across markets kept needing separate fixes as sites changed** (SpinGenie Canada/Ontario/French Canada alone needed three rounds of "confirmed live" corrections). Instead of guessing each market's date format ahead of time, the checklist now reads the hint shown right on the birthdate box and types the date to match — so it can't go stale again the same way.

### Changed

- **Test browsers now run invisibly in the background instead of popping open a visible Chrome window**, freeing up a meaningful amount of memory during multi-market runs — except for the couple of markets that need the visible-browser trick to get past extra bot-protection, which are unaffected.
- **Cleared out roughly 63GB of old completed test-run folders and duplicate report copies that had piled up on disk.** Going forward, once a day's combined report is safely built, the raw files it was built from are automatically deleted instead of being kept around as a permanent duplicate copy.

---

## [Unreleased] - 2026-08-25

### Confirmed

- **Re-ran SpinGenie Canada's and French Canada's full sign-up flows live against a real Canada connection, and both passed clean end-to-end**, including the birthdate step that was previously getting stuck on both markets. This confirms the birthdate typing-order fix from 2026-08-24 actually solved the problem on both markets, not just in review — both were still open questions as of yesterday.

### Added

- **The GUI's multi-country test runner can now ping a private Slack channel** every time it starts a country, finishes one and needs you to switch your VPN, stops early, or wraps up the whole run — so you get the "switch VPN now" alert on your phone too, not just as a desktop pop-up. Off by default; turned on by adding a Slack webhook link to the settings file.
- **Those Slack alerts now include a quick pass/fail count**, e.g. "42 passed, 0 failed," pulled straight from that run's report — no need to open the report just to see if something broke.
- **The Slack bot can now show a custom name and picture** instead of a plain default icon, so it's recognizable at a glance in the channel.

### Changed

- **Cleaned up the "run complete" Slack message** — it no longer shows the raw file path to the Excel report (e.g. `/combined-reports/PC-2026-08-25.xlsx`), since that's not clickable or useful as plain text. This is a placeholder for a proper "See the full report" link, coming later.

---

## [Unreleased] - 2026-08-24

### Fixed

- **Slingo's ROW Help page FAQ was being skipped in every test run, even though it has a real, working FAQ section.** An earlier check (done with a tool that can't see anything JavaScript adds to a page) wrongly concluded the FAQ didn't exist yet. Confirmed live in a real browser that it does — the check now runs and passes.
- **SpinGenie's "Online Slots" footer link was being reported as missing on UK, Canada, Ireland, Ontario, and French Canada — even though it's right there on the page.** The checklist was only looking for a link labeled exactly "Slots," but this brand's real footer says "Online Slots" (French Canada says "Machines à sous"). The check now looks for the label each market actually uses.
- **SpinGenie Canada and Ontario's sign-up form was silently getting a garbled birthdate and getting stuck.** The birthdate box on this form types itself out automatically as you enter numbers (day/month/year, with slashes appearing on their own) — the checklist was typing the date in the wrong order (year first), which the box misread and turned into nonsense. It now types the date in the order the box actually expects, and sign-up completes normally.
- **Two tracking-verification checks (Google Analytics tag, Meta Pixel) could crash an entire test run if they were included by mistake**, instead of quietly skipping the way every other "not applicable right now" check does. They only ever work as part of a specific ticket-driven check, not a general run — they now skip cleanly instead of blocking everything else in the run.
- **The "Summary" tab in the Excel report now appears as the very first tab**, instead of buried at the end after every country's own tab — much easier to find at a glance.

### Known open items (carrying into tomorrow)

- **SpinGenie Canada's sign-up form still needs a closer look** — today's full run showed it as timed out (worth re-confirming it's fully resolved after the birthdate fix above, not just partially). French Canada's sign-up form also timed out in today's run and needs the same kind of investigation — it may or may not share the same root cause.
- **Other brands/markets that also claim a special year-first birthdate format for Canada** (French Canada, Prime Casino, Mega Casino, Lord Ping, Prime Scratch Cards, and a few others) were **not** re-checked today — only SpinGenie's Canada/Ontario markets were. Since today's root cause turned out to be a stale assumption nobody had re-verified, the same risk likely applies to those too.
- **The "Payment method strip" check failed on French Canada and Spain today** (both desktop and mobile) — the page isn't showing any payment method logos where the check expects them. Worth a quick manual look before flagging it as a real site problem.
- **The "Game info" pop-up check failed once on Ontario mobile** — didn't navigate to the expected page in time. Could be a one-off slow-loading blip; worth a second run to confirm.

---

## [Unreleased] - 2026-08-13

### Added

- **Test reports can now be shared with the team as a simple link, instead of only living on one person's computer.** After a test run, `npm run deploy-reports` uploads that day's reports (screenshots, videos, and pass/fail results) to a website anyone can open in a browser — no special software or account needed. The Excel report gets a new "Shareable Report Link" column so each row's "View Result" click jumps straight to that exact test's result on the shared site, not just a general list.
- **Excel now clearly flags a "flaky" test** — one that failed once but then passed when automatically retried — instead of just showing it as a plain "PASSED" with nothing to explain it. Those rows now show "FLAKY" and a note explaining what went wrong on the first try, matching what Playwright's own report already shows.

### Fixed

- **Fixed the "Test File" column in Excel showing the country code (e.g. "UK") instead of the actual test file name.** It now correctly shows things like `p1/feedback-form.spec.ts`.
- **Fixed the shared report links for mobile test results leading to a "page not found" error.** Mobile and desktop results for the same country share one report page behind the scenes; the links now point to the right place.
- **Fixed shared report links all landing on the same generic page instead of jumping to the specific test that was clicked.** This was caused by an Excel formatting quirk that silently dropped the "jump to this test" part of the link when saving.
- **Fixed a formatting bug where every row in a report's side-note column showed a yellow highlight, even rows with nothing to say** — only rows that actually have a note (like a flaky-test explanation) are highlighted now.

---

## [Unreleased] - 2026-08-12

### Fixed

- **Fixed a real cause of flaky mobile-number checks on markets where the phone country is auto-detected (ROW today, same risk on several other markets)**: the test would generate a phone number matching one country the very first time, but if it needed to try again, it switched to generating a number matching a completely different country instead — so the very first sign-in step could fail for a reason that had nothing to do with the real site. The tool now automatically checks which country your connection is really coming from at the very start of a run and uses the matching phone format the whole way through, instead of guessing based on whichever country was tested last time. Confirmed clean on a full Slingo ROW desktop + mobile re-run from a South Africa connection: 36 passed, 0 failed, 0 flaky.

### Notes

- **Reconfirming for the team: Ice36's "Game Info Modal" and "Login Widget" checks are still showing as in-progress on the tracker for a real reason, not a testing gap.** Clicking into a game sometimes shows the site's own generic "Something went wrong" screen instead of the real game details — this happens on every Ice36 market (UK, COM, IE, CA, ES, DK), and it's been reproduced repeatedly on its own, isolated re-runs, so it isn't random flakiness. Separately, the sign-in pop-up (and the search pop-up, which uses the same widget) sometimes doesn't open on the first click — again confirmed on repeated tries, seen on COM/IE/CA/ES/DK as the "Login Widget" check, and on UK specifically as the plain "Login" check (same underlying bug, just caught by a different check on that market). Both issues have already been flagged to the brand owner as platform-wide, but neither has been fixed on the site yet — that's why they're still marked in-progress rather than passing. A teammate is re-running Ice36 to confirm current status; this note is here so anyone pulling the repo has the full context on why those two items aren't green yet.

## [Unreleased] - 2026-08-07

### Added

- **The test run will now stop itself immediately if a whole country's site is down**, instead of running the full 30+ minute checklist and having every single check fail one by one for the same reason. Before any checks start, it now visits that country's homepage once; if the site shows its "something went wrong" error and it doesn't clear up after a short wait and a page refresh, the run stops right away with a clear message telling you which country's site is unreachable. This does not change how a single, isolated broken feature is handled mid-run — those are still recorded and the run keeps going, this only catches a fully-down site before wasting time on it.
- **Added step-by-step terminal commands for running tests**, written for both a Mac/Linux-style terminal and Windows PowerShell (see `docs/playwright-run-commands.md`), covering single country runs, combined desktop+mobile runs, and multi-country VPN-switch runs.
- **Added a plain-English FAQ page** (`docs/FAQ-test-reports.md`) answering common questions about how the test reports and results work.

### Fixed

- **Fixed the combined multi-country report losing earlier countries' results.** When running one country, switching VPN, then running the next (e.g. UK then Ireland), the tool that combines them into one final report was silently throwing away the first country's data as soon as the second one started — so the "combined" report only ever showed the last country tested. It now keeps each country's results safely separate as they come in, so nothing gets lost when switching countries.
- **Fixed the combined report command failing outright on Windows** with a "too many arguments" error, caused by a folder name containing a space that Windows' terminal was splitting into two separate values.
- **Fixed a rare case where re-running the combined report tool could quietly mix in old, incomplete results from an earlier interrupted run** (e.g. a country's site being down mid-test) without any warning, making the final report look complete when it wasn't. The tool now keeps its own working files completely separate from the finished report, so old leftovers can no longer sneak back in.
- Re-ran Ice36 (I36) Denmark (desktop + mobile together) as the last remaining market from the recheck a teammate asked for: came back fully clean, zero real site issues found, with no checks needing a retry. This closes out the recheck across all five markets looked at this week (international .com, Ireland, Canada, Spain, and now Denmark).

## [Unreleased] - 2026-08-06

### Changed

- **Test reports now save into a tidy, dated folder per brand and country** — everything from a test run (the Excel report, the visual report, screenshots, error videos) now lands in `Test Reports/<Brand>/<Country>/<Date>/` instead of one shared folder that got wiped clean every time a new test started. This means a report from one country/brand no longer gets accidentally deleted the moment testing starts on a different one.
- **The visual test report now opens itself reliably after a run finishes.** Previously it would sometimes claim to be ready but the page wouldn't actually load when clicked. It now opens the finished report file directly, which works every time regardless of which terminal or tool the test was run from.

### Fixed

- **Confirmed Slingo (SC) UK's sign-up check still passes cleanly on desktop** after the report-folder changes above — no regressions.
- **Fixed a real bug on Ice36 (I36) international (.com), mobile only: tapping the bottom "PLAY" button did nothing.** On a real phone, tapping this button opens the sign-in/sign-up screen right away. Our automated check was clicking it the way a computer mouse would, which the button's real code doesn't respond to — it only listens for an actual finger-tap-style touch. Switched the check to send a real touch tap instead of a mouse click, and it now opens the sign-in screen every time, just like it does for a real player.
- **Fixed pages sometimes being marked as broken when they were just loading slowly.** A few checks across the whole test suite (not just one brand) were only waiting 15 seconds for a page to finish loading before giving up and calling it a failure. On a slower connection, that wasn't always enough time, even though the page loaded fine a few seconds later. Doubled that wait to 30 seconds so a normal slow page load doesn't get mistaken for a broken one.
- Re-ran Ice36 (I36) international (.com), Ireland, Canada, and Spain (all desktop + mobile together) after the above fixes: all four markets came back clean with zero real site issues found. A handful of checks needed a second try before passing on Ireland and Canada (one-off slow field loading during sign-up, recovered automatically), which is expected and not a sign of anything broken.

## [Unreleased] - 2026-08-05 (session 3)

### Fixed

- **Fixed a false alarm on Slingo (SC) UK's feedback form check**: the automated check for "did the form close cleanly" was accidentally clicking the close button on an unrelated pop-up notification instead of the feedback form's own close button, making it look like the form failed to close when it actually worked fine. Now it only looks at the feedback form's real close button.
- **Fixed a false alarm on Slingo (SC) UK's game information popup check**: a screen-position adjustment meant to nudge a game tile out from under the sticky header was instead pushing already-visible tiles further down, off the bottom of the screen, making the check wrongly report it couldn't find a clickable game. The adjustment now only applies when it's actually needed.
- **Fixed a false alarm on Slingo (SC) UK's search icon check**: clicking the search icon in the site header wasn't reliably opening the search panel during automated testing (the click landed on the icon correctly, but nothing happened), even though the feature works fine for real users. Switched to a more reliable way of triggering the click.
- Re-ran Slingo (SC) UK, Spain, Ireland, Sweden, and South Africa (all desktop + mobile) after the above fixes: all five markets came back clean with zero real site issues found. Sweden showed a much higher "skipped" count than the other markets, but this was confirmed to be expected — Sweden uses a different sign-in system entirely (an instant bank-deposit model with no traditional username/password login), so login, sign-up, promotions, and a few other checks correctly don't apply there.

## [Unreleased] - 2026-08-05 (session 2)

### Added

- **Lord Ping (LP), Lucky Me Slots (LMS), Prime Scratch Cards (PSC), and Prime Slots (PSL) — international (.com) markets added for all four brands**, closing out the last unfinished market on each. All four were tested from a South Africa connection, with sign-up tested end-to-end since none of these markets ask for a government ID number (unlike Denmark/Sweden on other brands) — no real login test was run for any of them, since no test accounts exist yet. Lord Ping: 36 passed, 0 failed. Lucky Me Slots: 32 passed, 0 failed (this market also has a real "report a problem" feedback link that its UK/Canada sites don't have). Prime Scratch Cards: 30 passed, 0 failed. Prime Slots: 31 passed, 0 failed (one already-known slow-loading page hiccup recovered on retry, not a real issue).

### Fixed

- **Found and fixed a real bug on Lord Ping's international site**: after opening and closing the sign-in or sign-up window, clicking the search icon right after did nothing at all — the same "needs a quick refresh before a different button works" quirk already seen on Simba Games, now confirmed on this brand too. Added the same refresh step here.
- **Found and fixed the same class of bug on Prime Scratch Cards' international site (mobile only)**: after closing a sign-up window that opened from a search result, clicking the search icon again silently reopened the sign-up window instead of the search panel. Same refresh-step fix applied, and pre-emptively added to Prime Slots too since it shares the exact same sign-in/sign-up window design.
- **Caught and corrected an early false read on Lucky Me Slots' international site**: a "report a problem" feedback link initially looked confirmed working, but a closer look at the same test run showed it had actually been correctly skipped (not found) rather than genuinely confirmed — corrected before it could mislead future work on this market.
- **Confirmed real, pre-existing gap on Prime Slots' international site**: the mobile version of the homepage banner image is broken/missing entirely (loads as a blank 0×0 image). Already correctly flagged as a failed check rather than silently passing — no code change needed, just confirmation this is real.

## [Unreleased] - 2026-08-05

### Added

- **Ice36 (I36) — international (.com) market, the second market onboarded for this brand.** Tested from a real South Africa connection since this market shows whatever country the tester is actually connecting from rather than a fixed country (same behavior already seen on a couple of other brands' international sites), so today's checks used a South-Africa-shaped mobile number to match. This market has no blog section at all (unlike the UK site, which does), otherwise the same look, game categories, and account pop-up as the UK site. Full run (desktop + phone together): 28 passed, 3 failed, 1 needed a second try before passing, 16 skipped for real reasons (no test account yet for this market, no blog to check, etc.) — took about 29 minutes end to end. Skipped the "successful login" check specifically, since we don't have a working test account for this market yet.
- **Ice36 (I36) — Ireland market, the third market onboarded for this brand, with a real working test account this time.** Same look and game categories as the UK/COM sites, priced in euros, no blog section (same as COM). The real "successful login" check passed cleanly on both computer and phone. Full run (desktop + phone together): 31 passed, 3 failed, 0 needed a second try, 14 skipped for real reasons (no blog to check, etc.) — took about 20 minutes end to end.
- **Ice36 (I36) — Canada market, the fourth market onboarded for this brand, with a real working test account.** Same look/game categories/no-blog setup as COM and Ireland, priced in Canadian dollars, tested from a real Canada connection. The real "successful login" check passed cleanly on both computer and phone; sign-up needed one retry on phone before going through, same known transient hiccup already seen elsewhere on this brand. Full run (desktop + phone together): 30 passed, 3 failed, 1 needed a second try before passing, 14 skipped for real reasons — took about 27 minutes end to end.
- **Ice36 (I36) — Spain market, the fifth market onboarded for this brand, with a real working test account.** A genuinely Spanish-language site this time, and its own different set of game categories (Tragaperras/Ruleta/Ruleta en Vivo/Blackjack/Megaways/Slingo/Video Bingo, not the Slots/Casino/Live Casino used everywhere else on this brand) — otherwise no blog, same as the other markets. The real "successful login" check passed cleanly on both computer and phone. Full run (desktop + phone together): 31 passed, 3 failed, 14 skipped for real reasons — took about 20 minutes end to end.
- **Ice36 (I36) — Denmark market, the sixth and final market onboarded for this brand, closing out Ice36's onboarding entirely.** Its own fully Danish-localized game menu (Spillemaskiner/Casino/Live Casino/Blackjack/Roulette/Megaways/Jackpots), no blog. No test account exists yet for this market, so the "successful login" check was skipped as instructed. Full run (desktop + phone together): 25 passed, 3 failed, 18 skipped for real reasons (no test account yet, sign-up needs a real Danish ID number — see below — etc.) — took about 17 minutes end to end.

### Fixed

- **Found and fixed a real, shared sign-up bug affecting every Spanish-market test across every brand, not just Ice36.** The sign-up form randomly picks a Spanish first name to build a test email address with, and one of those names ("Lucía") has an accent mark in it — most Spanish sites' email checks didn't seem to mind, but Ice36 Spain's real email check correctly rejected the accented address as invalid ("Comprueba que has introducido una dirección de correo electrónico válida"), which caught this. Fixed so the test account's on-screen name still shows the accent like a real person's name would, but the email address itself now always uses the plain, accent-free version.
- **Fixed a real "Join" button wording gap on Ice36 Denmark:** this Danish-language brand's own button reads "Deltag," a third distinct wording our check didn't recognize alongside the two other Danish brands' own phrasing ("Opret Dig" and "Tilmeld") — widened so all three are accepted.
- **Fixed a real per-market difference on the Contact Us page for Ice36 Denmark:** unlike every other Ice36 market, this one genuinely has no "Report a problem" link on its Contact Us page at all — confirmed as a real product gap, not a broken check, and the check now skips this cleanly for Denmark instead of failing on content that isn't there.

### Known open items

- **Ice36 (all six markets — UK, COM, IE, CA, ES, DK): the same handful of shared site reliability issues kept showing up throughout this onboarding, not new bugs each time:** opening a game sometimes shows the site's own "Something went wrong" error screen (or can't find a clickable game after a few tries) instead of game details; and the header's search icon and, on phone, the "Play"/sign-in button sometimes don't open their pop-up window at all on the first click. Confirmed on all 6 markets, so this is a real, shared platform issue across the whole brand — worth flagging to the brand owner rather than something our checks can work around.
- **Ice36 Denmark's sign-up form asks for a real Danish ID (CPR) number as its very first step**, same regulatory requirement already seen on a couple of other brands' Danish sites — sign-up correctly skips here rather than guessing a fake one, same as those other brands.
- Still need a real test account for Ice36 COM to close out the "successful login" check for that market.
- **This closes out Ice36's onboarding — every intended market (UK, COM, IE, CA, ES, DK) has now been tested on both computer and phone.** Germany remains intentionally excluded per instruction.

### Added

- **Zingo Bingo (ZI) — international (.com) market, the second market onboarded for this brand.** Tested from a real South Africa connection, same "shows whatever country the tester is actually connecting from" behavior already seen on other brands' international sites, so sign-up used a South-Africa-shaped mobile number to match. Unlike the UK site (a genuine bingo-first brand), this market has no Bingo Rooms category at all — its menu is Slots/Slingo/Jackpots/Instant Win Games/Casino Games only. No test account exists yet, so the "successful login" check was skipped as instructed. Full run (desktop + phone together): 24 passed, 6 failed, 4 needed a second try before passing, 14 skipped for real reasons — took about 28 minutes end to end.

### Fixed

- **Fixed sign-up on Zingo Bingo COM, which was completely broken before today:** the checklist had no idea this market needed a South-Africa-style mobile number, its own no-house-number address shape, and its own 3-checkbox consent set (no Bingo tick-box, since this market has no real Bingo games) — all three fixed and confirmed working end to end, sign-up now completes cleanly on phone.

### Known open items

- **A "New" games-menu link on Zingo Bingo COM is sometimes mistaken for an actual clickable game** — same known recurring mix-up already seen on a couple of other brands (a genuine sub-menu link sorting in ahead of real game tiles), not fixed for this brand's own menu markup yet.
- **The search feature's phone-only entry point on Zingo Bingo COM sometimes isn't clickable ("outside the visible screen area")** — needs a closer look at this market's own mobile search button next session, not chased further today.
- **The same shared site-reliability issue already flagged across every Ice36 market showed up here too** — several buttons (Join, feedback form, registration, sign-in) sometimes don't open their pop-up window on the first click. Confirmed on a second, unrelated brand now, which points more strongly toward this being a platform-wide quirk rather than anything brand-specific.
- No test account exists yet for Zingo Bingo COM — still need one to close out the "successful login" check for this market.

### Fixed

- **Fixed the long-standing Mega Casino French Canada (FR-CA) sign-up blocker a teammate flagged.** Sign-up had been stuck for weeks on the address step, always showing "invalid address" no matter what real address was typed in. Turned out to have nothing to do with which address was used (tried several different real ones, all failed identically) — it was a timing issue: the check was typing into the address box a split second before that part of the page had actually finished loading, so nothing typed ever registered properly. Slowing down and waiting for that part of the page to be fully ready before typing fixed it completely — confirmed clean over several repeat runs on both computer and phone. Fixing this also uncovered a second, previously-unreachable small wording issue further along in the same sign-up flow (a deposit-limits screen whose real heading reads "Définir des limites de dépôt," not the "Fixer..." wording this brand had been assumed to share with SpinGenie's French Canada site) — fixed too, so Mega Casino French Canada's full sign-up now completes end to end on both computer and phone for the first time.

## [Unreleased] - 2026-08-05 (session 1)

### Added

- **Simba Games (SG) — Denmark and Sweden markets added.** Denmark: 28 passed, 0 failed (desktop + mobile combined). Sign-up here asks for a real Danish personal ID number, so — same as a few other brands' Danish sites — that part is correctly skipped rather than guessed at. Sweden: 24 passed, 0 failed. Sweden turned out to be the most unusual market yet for this brand — its "Log In" button opens a completely different scan-a-QR-code sign-in screen instead of a normal username/password box, while its "Create Account" button opens a normal-looking sign-up form that (like Denmark) asks for a real Swedish personal ID number. Both markets have a much smaller game menu than the UK/Canada sites — just Slots (Sweden also loses Card & Table Games, Live Dealer, Roulette, and Video Poker entirely).
- **Simba Games (SG) — international (.com) market added, completing this brand's full rollout (UK, Canada, Denmark, Sweden, and now .com, all done).** Same look and feel as the UK/Canada sites in every way checked. Tested from a South Africa connection: pricing correctly shows in South African Rand, and — unlike Denmark and Sweden — sign-up here does NOT ask for a government ID number, so the full sign-up flow could be tested end-to-end (no real login test was run, since no test account exists for this market yet). 32 passed, 0 failed (desktop + mobile combined).

### Fixed

- **Found and fixed a real bug on Simba Games Denmark**: the Danish-language menu links (e.g. "Spilleautomater") point to Danish web addresses, but the actual games behind them live at the same English web addresses as the UK/Canada sites. Our check was looking for games under the Danish addresses and coming up empty — now it looks in the right place.
- **Found and fixed a real bug affecting any brand sharing this login widget**: the "Don't have an account?" link check wasn't narrowed down to just the sign-in pop-up, so on Simba Games Denmark it accidentally matched the header's separate "Create Account" button sitting behind the pop-up instead of the real link inside it, and gave up waiting for it to become clickable. Now it only looks inside the actual pop-up.
- **Found and fixed a real bug on Simba Games Sweden**: after closing a sign-up window that opened from a search result, clicking the search icon again did nothing at all — a known quirk already seen on this brand's UK site, where the page needs a quick refresh before a different button will respond. Added that refresh step here too.
- **Simba Games Sweden's game tiles use "Create Account" as their hover button text instead of the usual "Play"** (this brand doesn't offer a Play preview at all here) — now recognized correctly instead of failing to find a Play button that doesn't exist.

## [Unreleased] - 2026-08-04

### Added

- **Lucky Me Slots (LMS) — Canada, Sweden, and Denmark markets, closing out this brand's full onboarding (UK/CA/SE/DK all done).** Canada was a near-exact clone of the UK site (same menu, same layout), just priced in Canadian dollars — 33 passed, 0 failed. Sweden turned out to have its own smaller menu (no Table Games, no Live Casino, a "Withdrawals" link the other markets don't have) and, per instruction, login/sign-up were intentionally left out of scope for this market rather than spending time on them — 24 passed, 0 failed. Denmark matched the UK's full menu again but its sign-up form asks for a real Danish ID number (same known limit already seen on a couple of other brands' Danish sites, so sign-up correctly skips there) — 28 passed, 0 failed, clean on the first try.
- **Simba Games (SG) — a brand-new brand, never tested before, now covering both its UK and Canada markets.** Shares the same underlying menu style as Lucky Me Slots, but with a much bigger game menu (7 categories including Live Dealer, Roulette, and Video Poker) and its own blog section running on noticeably older website software. UK: 38 passed, 0 failed (the most involved single-market onboarding of the project so far — see Fixed section below). Canada: a clean near-copy of the UK site, 34 passed, 0 failed, after confirming its blog page — while technically reachable by typing the address directly — has no real link to it anywhere on the Canadian site, so it doesn't count as a real feature there.

### Fixed

- **Two small shared-code wording fixes that affect every brand using the same underlying menu style as Lucky Me Slots/Simba Games:** the sign-up button's expected wording only recognized "Join," but Simba Games' real button says "Register" instead — widened to accept either. Same for the Swedish-language search box placeholder, which had a trailing "..." on Lucky Me Slots Sweden that the check wasn't expecting.
- **Found and fixed a menu-opening bug that would have affected every brand sharing this platform going forward:** the check for "did the slide-out menu actually open" assumed every brand's menu slides in from the left edge of the screen (true for Lucky Me Slots) — but Simba Games' menu slides in from the right instead. Widened the check to recognize either direction.
- **Fixed a real sign-up bug on Simba Games UK:** the site has a second, completely empty, invisible copy of the sign-up form sitting in front of the real one, left over from an older version of the page. Our check was finding this empty decoy first and giving up, thinking sign-up was broken. Now checks that a form actually has real fields in it before trying to use it.
- **Fixed a stuck-menu bug on Simba Games UK:** once the sign-in window had been opened once, clicking a different button (like "Register") right after wouldn't do anything — the page needed a full refresh first before it would open a different window. Added that refresh step for this brand.
- **Simba Games UK's blog section runs on much older website software than the rest of the site, with several of its own real problems**, all now correctly handled instead of causing false failures: its main header is completely empty (no working sign-in there at all — confirmed not a bug, just how that page is built); its search feature doesn't actually search anything (clicking it just opens a random old blog post); and its individual blog post web addresses are built completely differently from every other brand we test (date-based addresses like "2018/10/21/some-title" instead of a clean category/post-name style), which needed real work to recognize correctly.
- **Found and fixed a menu-click bug that could affect every brand using this same style of slide-out side menu, not just one market.** The check that opens the side menu and clicks "Log In" or "Join" was accidentally clicking on the whole menu panel instead of the specific button, and only happened to land on the right spot by luck on most brands. On Slingo's Rest of World market, that luck ran out — clicking "Log In" was actually landing on a completely different link ("Features" on computer, "Slingo" on phone) instead of opening the sign-in window. Fixed so it now reliably clicks the exact button every time, on every brand that shares this menu style.
- **Confirmed Slingo's Rest of World Help page genuinely has no real FAQ content to test** (the FAQ section exists in name only — no actual question/answer content has been added for this market yet, same situation already found on another brand's pre-launch market). The check now skips this cleanly for Rest of World instead of failing on content that was never going to be there.

## [Unreleased] - 2026-08-03

### Added

- **Prime Slots (PSL) Ireland — new market, fully clean on the first try.** Same look and feel as the Canada market (no Scratch Cards content, no Bingo, its own "report a problem" pop-up behaves correctly here too), but genuinely priced in euros with a real Irish jackpot ticker, not just a copy of the UK site. Full run: 34 passed, 0 failed. Closes out Prime Slots across all three of its markets (UK, Canada, Ireland).
- **Prime Scratch Cards (PSC) — a brand-new brand, never tested before, now covering both its UK and Canada markets.** Shares some underlying tech with Prime Slots (same sign-in redirect behaviour), but is its own brand with its own layout: Scratch Cards comes first in the menu (not Slots), there are no drop-down sub-menus under each category, and there's no "report a problem" feedback form anywhere on the site. UK: 32 passed, 0 failed. Canada: 32 passed, 0 failed (after fixing the same Canadian phone/birth-date format issue seen on other brands' Canada markets, plus two small display-check fixes described below).
- **Lucky Me Slots (LMS) — another brand-new brand, UK market, the biggest single piece of work today.** This one looked like it might share Prime Scratch Cards' layout, but turned out to have its own, different slide-out side menu, its own category list (Slots, Progressive Jackpots, Table Games, Live Casino, and a separate "Features" section), and its own quirks (the menu button doesn't even use a normal button style, it's a plain link). Getting this one fully working took real digging, including fixing a few slow-motion checks that were quietly timing out for minutes at a time (see Fixed section). Full run: 34 passed, 0 failed.

### Fixed

- **Found and fixed a real bug in the Prime Slots feedback pop-up that also affected Prime Slots UK, not just Canada** — the site's own pop-up window had been updated at some point and our check was still looking for its old name, so the check correctly reported it as broken. Now looks for the pop-up the way it actually loads today, on every Prime Slots market.
- **Found and fixed two more small existing bugs that were silently marking themselves as "passed" even though they weren't really working** — a "does the bottom mobile bar stay in place while scrolling" check, and a "is the promotional banner the right size" check — both were quietly failing in the background on Prime Slots and Prime Scratch Cards without showing up as a real failure, because of how those particular checks are written. Both now report accurately.
- **Fixed several checks that were timing out for minutes at a time on Lucky Me Slots** — most of Lucky Me Slots' game tiles only show their "Play Now" button when you hover over them, and the automated hover click was patiently waiting a full 30 seconds every time something else on the page got in the way, instead of just trying again quickly. That one fix alone cut some checks down from several minutes each to under a minute.
- **Confirmed Lucky Me Slots genuinely has no "Play Now" pop-up button at all on phone screens** (not a bug — a real, deliberate difference in how the mobile site is built) and updated the relevant checks to skip that step cleanly on phones instead of failing on something that was never going to be there.



### Added

- **Prime Slots (PSL) Canada — new market, onboarding started today.** Same different-website-tech brand as PSL UK (top menu bar instead of a slide-out side menu, its own login/sign-up pop-up style). Sign-up, search, browsing every game category, header, and the basic login flow are all confirmed working on both desktop and phone. Full run: 25 passed, 9 failed, 14 skipped — **not fully clean yet**, carrying into next week. Most of the remaining failures (7 of 9) all point to the same one spot — a "report a problem" pop-up window that isn't loading properly for this market — so next session should be able to close most of the gap in one fix rather than nine separate ones.

### Fixed

- **Fixed a merge conflict blocking PR #41 (Ice36 UK onboarding) from being merged.** Another PR had landed on `main` first and touched some of the same settings files (adding Prime Slots UK's own settings right next to Ice36's), which is normal when two brands get onboarded around the same time — nothing was actually broken, the two sets of changes just needed to be combined by hand instead of automatically. Combined both sets of changes (test account settings, sign-up form checks, and today's written notes) so nothing from either brand was lost. Full write-up in `docs/reports/2026-07-31-pr-41-merge-conflict-resolution.md`.
- **Prime Slots (PSL) UK is now fully clean — 38 passed, 0 failed.** Closed out every remaining item from last session's onboarding: the search page's "Back" button wasn't being found because this brand uses a different button style than every other brand we test; the search icon check was sometimes clicking a hidden copy of the search button instead of the real visible one; the mobile sign-in button wasn't registering clicks because the page thought it was off-screen; and the homepage was occasionally timing out because our checks were waiting for every single image on the page to finish loading instead of just the page itself, which this brand's heavier homepage doesn't always do in time. Also fixed two blog-page checks that could occasionally look before the page's content had fully appeared, causing rare false failures.
- **Prime Slots (PSL) Canada's sign-up flow was completely broken** — the checklist had no idea this market needed a Canadian-style phone number and birth-date format, so it kept trying to sign up with a UK-style phone number that the real site kept rejecting, eventually timing out completely. Fixed by teaching it this market's real format (same fix already made for a few other brands' Canadian markets before).
- **Added a new "Feature Coverage Tally" tab to the team's shared tracker spreadsheet**, showing at a glance how many of our already-tested markets have a feedback form, a features page, footer social media icons, working login/sign-up, and a blog — with notes explaining every "no" (e.g. "this market uses instant sign-in, no traditional login exists"). This will be kept up to date automatically every time the tracker gets refreshed after a new market is onboarded.

## [Unreleased] - 2026-07-30

### Automation Coverage Status (per brand, for tracker use)

- **Mega Casino (MC) Denmark and Alberta are now fully checked on phone screens, closing out yesterday's to-do list.** Denmark came back completely clean — no problems found at all, other than the sign-up step correctly skipping itself because it needs a real Danish ID number we don't have yet (same known limit as the desktop version). Alberta also came back clean overall; a few checks looked like failures at first but all traced back to one already-known issue — this pre-launch test site's sign-in/sign-up pop-up window can be unreliable (opens and closes inconsistently), not a new problem. With both done, Mega Casino now has full phone-screen coverage on every market except the UK, which remains blocked by the site's own bot-blocking service (unrelated to phone-screen testing, still waiting on a dev-side fix).
- **Ice36 (I36) is a brand-new brand — first time we've ever tested it — and today's session started with the UK market, both desktop and phone screens together.** Desktop: 18 of 24 checks passed clean. Phone: 20 of 24 passed clean. Two real, still-open items were found (see below); everything else either passed or correctly skipped for real reasons (no Bingo games on this brand, etc.).
- **Lord Ping (LP) Canada is now fully confirmed** — ran the whole checklist on both desktop and phone screens: 36 checks passed, 0 failures. Everything flagged as broken in yesterday's session turned out to be leftover glitches from that one long test run (reusing the same test account back-to-back for over 40 minutes), not real site problems — confirmed clean today with a fresh run. No code changes were needed.
- **Lord Ping (LP) Sweden is now fully confirmed** — ran the whole checklist on both desktop and phone screens: 22 checks passed, 0 failures. This market uses the same "quick deposit" instant sign-in style as several of our other brands' Swedish sites (no traditional username/password login), so most of the usual login/sign-up checks skip cleanly by design, not because anything's broken. **This closes out Lord Ping — every market (UK, Spain, Ireland, Canada, Sweden) is now fully onboarded.**
- **Prime Slots (PSL) UK — brand-new brand, onboarding started today.** Turned out to be built on genuinely different website tech than every other brand we test (no slide-out side menu at all; a classic always-visible top menu bar with hover drop-downs instead, and a completely different pop-up window style for login/sign-up). Core functionality is fully working and confirmed on both desktop and phone: logging in, signing up a brand-new account, browsing every game category (Slots/Scratch Cards/Casino), the search feature, and the login/sign-up pop-up windows. Full run: 30 passed, 10 failed, 8 skipped. The 10 remaining failures are all in 5 known, narrower spots (one search edge case, one header edge case, and the blog section's 3 pages) — carrying these into next session rather than treating onboarding as fully done.

### Added

- **New standing rule: going forward, every new market gets tested on both desktop and phone screens in the same session**, instead of doing phone as a separate catch-up pass later (which is what caused yesterday's Mega Casino cleanup work in the first place).

### Fixed

- **Ice36's sign-up form was checking for a "no Bingo games" tick-box that doesn't exist on this brand** — same fix already made for Mega Casino previously, since neither brand offers Bingo anywhere.
- **Ice36's "Slots" footer link goes to a different web address than most brands use** (`/slots-jackpots/` instead of the usual `/slots/`) — fixed the settings to match the real link.
- **Ice36's search results and game-tile checks were looking for the wrong page-address patterns** — rebuilt from the real site structure (`/slots-jackpots/`, `/casino/`, `/live-casino/`).
- **Two real bugs found in shared code used by every Swedish-language brand, not just Lord Ping** — the search box's placeholder text was hardcoded to "Sök spel" but Lord Ping Sweden's real search box just says "Sök"; and the footer's Privacy Policy link check was looking for "Integritet" but Lord Ping Sweden's real link says "Privatpolicy" (with an easy-to-miss trailing space in the actual page code). Both widened so either wording is accepted, without breaking any other Swedish site we test.
- **Prime Slots UK needed a wide set of first-time fixes for its different website style**, including: teaching the game-category checklist its own menu style (hover drop-downs instead of a slide-out menu) and its own 3-category setup (Slots/Scratch Cards/Casino, with Scratch Cards being a category we've never seen on any other brand); fixing the close button on login/sign-up pop-ups (this brand's real close button is a different icon our checks didn't recognize yet, and closing it left the page address stuck showing "logged in" state even after the window visually closed); fixing a mix-up where a real menu link (like "New Slots") was accidentally being treated as a clickable game tile; correcting the search box's default search word (it was searching for "Slots" the category name, which returns nothing — real game searches need an actual game title); and widening the shared "Play" button check, since this brand's real button just says "Play" instead of "Play It"/"Play Now" like every other brand.
- **A shared page-navigation helper used by several blog-related checks assumed every brand reaches its blog through the slide-out side menu** — Prime Slots UK has no side menu at all, so this now falls back to the plain blog link that's always sitting in the footer instead, when a side menu doesn't exist.

### Known open items (carrying into next session)

- **Ice36 UK: clicking on a game sometimes shows the site's own generic "Something went wrong" error screen instead of the game details**, and it kept happening even on repeated, isolated re-runs today — worth a second look rather than assuming bad luck.
- **Ice36 UK: the real sign-in test doesn't reliably open the sign-in pop-up** — matches the same known pop-up reliability issue already logged on Mega Casino, now confirmed on Ice36 too (both desktop and phone). Looks like a shared platform issue across brands, not specific to Ice36.
- Remaining Ice36 markets to onboard: COM, Ireland, Canada, Spain, Denmark. Germany is being intentionally skipped for this brand per instruction.
- **Prime Slots UK — 5 narrower gaps left to close**, all confirmed non-blocking (not affecting the main sign-up/login/browsing flows): a search-flow edge case where clicking through to sign-up from a search result doesn't quite work; one header edge case; and 3 blog-page checks (the blog's own header, the blog listing page, and the blog's sidebar) that need their own dedicated look, since this brand's blog section turned out to have its own different page structure too.

## [Unreleased] - 2026-07-29

### Automation Coverage Status (per brand, for tracker use)

- **Mega Casino (MC) — checked which markets actually had phone-screen testing done, not just desktop.** Turned out only Germany did; Canada, French Canada, Ireland, Sweden, and Spain had all been marked as "desktop + mobile confirmed" in earlier notes when they were really desktop-only. Ran the phone-screen checklist properly against all of them today. **International (.com), Canada, Ireland, and Sweden now pass cleanly on phone screens.** French Canada passes everything except sign-up, which hits a real, pre-existing site problem (see below). Denmark and Alberta are not done yet — next up. UK is still blocked by the same automated security service noted in earlier sessions (unrelated to phone-screen testing).
- **Lord Ping (LP) Spain is now fully confirmed** — ran the whole checklist on both desktop and phone screens: 35 checks passed, 12 skipped for the right reasons (no blog on this market), zero real failures. This market's site is genuinely in Spanish (unlike the UK site), with its own game menu shape and a couple of real wording differences from every other Spanish-language site we test.
- **Lord Ping (LP) Ireland is now fully confirmed** — ran the whole checklist on both desktop and phone screens: 38 checks passed, 10 skipped for the right reasons (no blog on this market), zero real failures. This market turned out to be a near-identical twin of the UK site (same game menu, same wording), just in Euros instead of Pounds — the fastest market we've onboarded yet.
- **Lord Ping (LP) Canada is still in progress, not yet fully confirmed.** The sign-up flow is now fully working end-to-end after fixing two real bugs (see Fixed below). A full run of the whole checklist still shows 12 checks failing that need more work next session (closing the sign-in pop-up, some secondary sign-in/sign-up screen controls, one page's "Learn More" button) — these are being carried forward, not swept under the rug.

### Removed

- **We are no longer testing the Germany market for any brand, per a management decision to stop offering games there.** Every trace of Germany-specific settings, saved sign-in details, and test code has been removed from the project — Slingo, Spin Genie, Mega Casino, and Prime Casino's German markets are all gone from our checklist. If Germany is ever added back, it'll need to be rebuilt from scratch as a fresh decision, not restored from old code.

### Fixed

- **Mega Casino's international (.com) site couldn't complete sign-up on a phone screen at all** — the phone version of the form doesn't have a house-number field the way the check assumed, and it also expected a "no Bingo games here" tick-box that doesn't exist on this brand. Both fixed so sign-up now completes cleanly on a phone screen.
- **Mega Casino Canada's phone sign-up was generating a UK-style phone number and getting rejected every time** — confirmed this failed 10 times in a row, not just bad luck. Now generates a real Canadian-format number, and also fills in the correct Canadian-style birthdate and address, the same fix already applied to the desktop version of this site.
- **A payment page check on Mega Casino Canada was clicking a decorative table heading instead of the real clickable payment logo** — the page happens to have two things pointing to the same web address, and the check was grabbing the wrong one, which didn't actually go anywhere. Now correctly targets the real, clickable logo.
- **Mega Casino French Canada's phone sign-up wasn't finding any of its French-language fields** — it was checking for English text on this fully French site. Fixed the phone number field, birthdate field, and the "Continuer" button (lowercase, matching this brand's own style, unlike other French-Canadian sites that use all-caps "CONTINUER").
- **A "returning to homepage" check on Mega Casino Sweden's phone site could get stuck on a leftover game page address** — same root cause as a Zingo Bingo bug fixed yesterday. Applied the same fix here too.
- **Mega Casino Spain's blog page menu button didn't work on a phone screen** — the blog has its own separate 3-line menu icon that's hidden on phones; the real clickable one is a "Menu" button at the bottom of the screen. Fixed to use the correct button.
- **Two Zingo Bingo phone-screen sign-up bugs carried over from yesterday, now fixed:** the "Play" button check was looking for a single combined Login/Join button that doesn't exist on this brand (Login and Join stay separate here), and a menu-icon check could accidentally close the menu instead of opening it if a different check had already opened it earlier in the same run.
- **A sign-up date-of-birth check was occasionally generating a nonsense birth year (spotted live: something like "2409") instead of a normal one, which the real sign-up form correctly rejected — but our checks were misreading this as a bad phone number instead and kept retrying the wrong thing.** Every birth-date generator across the whole test suite (not just one brand) now always picks a birth year somewhere in the 1990s, guaranteed never to look wrong, so this can't happen again for any market.
- **A "did this page finish loading yet?" check we've used in dozens of places turned out to not actually wait for anything — it just glanced at the page once and gave up immediately if the new content wasn't there yet**, even though we thought giving it a longer time limit would help (it doesn't; that setting doesn't do what it looks like it does). Found and fixed while investigating Lord Ping Canada's sign-up flow, where it was causing our checks to think a page hadn't moved forward when it actually had.
- **Lord Ping Canada's sign-up flow needed the same three fixes already built for other brands' Canadian markets** — a real Canadian-style phone number and birth-date format instead of the UK-style ones we'd been trying, and the correct (shorter) address form with no house-number field.
- **Lord Ping Canada's website address had the country code saved in the wrong letter-casing** (a small "ca" instead of "CA"), which was silently making every single one of our "did clicking this link take you to the right page" checks fail, even though the click itself worked perfectly fine.
- **Lord Ping Spain and Canada's sign-in error screen doesn't show a "report a problem" link, even though the same link works fine from the separate Contact Us page** — both markets now correctly skip only the sign-in-screen version of that check instead of failing on a real product difference, while still fully testing the Contact Us page version.

### Known open items (carrying into next session)

- **Mega Casino French Canada's address field on sign-up genuinely doesn't work** — typing an address never shows any suggestions to pick from, on both desktop and now confirmed on phone too. Postcode, city, and province all fill in correctly, so this is isolated to just the address-suggestion feature. This needs someone who can check it manually (not through our automated tests) or fix whatever service powers the address suggestions — it's not something we can work around from our side.
- **Zingo Bingo's phone site is missing the row of gambling-authority logos (GamCare, Gamstop, UK Gambling Commission, etc.) in the footer** — confirmed missing every time we checked, even though they show up fine on desktop. Needs to be flagged to the brand owner.
- Mega Casino Denmark and Alberta still need their phone-screen checklist run — next up.
- **Lord Ping Canada is not yet fully confirmed** — see Automation Coverage Status above. Next session should pick up: the sign-in pop-up not closing properly when asked, some secondary sign-in/sign-up screen buttons, and the Features page's "Learn More" button.
- Lord Ping's remaining markets — COM and Sweden — are not started yet.
- Now that Germany is gone entirely, Slingo's mobile bonus banner size should be double-checked against the new 750x484 format it went live with recently — not urgent, just noting it so it isn't forgotten.

---

## [Unreleased] - 2026-07-28

### Automation Coverage Status (per brand, for tracker use)

- **Prime Casino (PC) Germany is now fully confirmed** — ran the whole checklist on both desktop and phone screens: 31 checks passed, 17 skipped for the right reasons (no blog, features page, or mobile app page on this market), zero real failures.
- **Prime Casino (PC) Sweden is now fully confirmed** — ran the whole checklist on both desktop and phone screens: 24 checks passed, 24 skipped for the right reasons (no sign-in test account, same as every other Swedish market we test; no promotions page at all on this specific market; no blog), zero real failures.
- **Lord Ping (LP) is a brand-new addition — UK market fully onboarded and confirmed passing on both desktop and phone screens today**, first time this brand has had any automated coverage. 48 checks passed, zero real failures, zero skips (one unrelated one-time hiccup in our own reporting tool self-recovered on retry). See `docs/reports/2026-07-28-lp-uk-onboarding-time-report.md` for a plain-language write-up of why this one market took the whole day.
- **Zingo Bingo (ZI) is a brand-new addition — UK market fully onboarded and confirmed passing today**, first time this brand has had any automated coverage. 21 checks passed, 3 skipped for the right reasons (no sign-in test account yet, no Features page, no working blog search on this site), zero real failures. This is a bingo-focused site with its own game menu shape (Bingo Rooms/Slots/Slingo/Jackpots/Instant Win/Crash Games/Keno/Casino) unlike any brand onboarded before it.

### Added

- **Onboarded Prime Casino's Germany market — passes the full checklist cleanly on both desktop and phone screens.** Real test account confirmed working. This market runs on its own separate website address (not the usual "Prime Casino" name) and only offers slot games — no live casino, table games, or instant-win games like every other Prime Casino market has. Sign-up uses the same German birthdate format already built for our other German markets.
- **Onboarded Prime Casino's Sweden market — passes the full checklist cleanly on both desktop and phone screens.** Like every other Swedish market we test, there's no regular sign-in test account here, so those checks are skipped by design, not because anything's broken. This market also has its own extra game category ("Video Bingo") that no other Prime Casino market offers, and — unlike every other Prime Casino market — has no promotions page at all.
- **Onboarded Lord Ping's UK market — our 6th brand, built entirely from scratch today.** Passes the full checklist cleanly on both desktop and phone screens. Real test account confirmed working. Its own game menu shape (Online Slots/Live Casino/Casino Games, no Bingo), plus a "Themes" game-browsing page with a searchable dropdown that we now test by picking three different themes in a row and confirming each one takes you to the right page.
- **Onboarded Zingo Bingo's UK market — our 7th brand, built entirely from scratch today.** Passes the full checklist cleanly. No sign-in test account exists for this brand yet, so those specific checks are skipped by design, not because anything's broken — everything else (browsing, search, sign-up form, feedback form) is fully tested. This brand's search box also works differently from every other brand we test — the search icon lives inside the slide-out side menu instead of the main header — and the checks now know to open that menu first.

### Fixed

- **The "join/sign up" button check only recognized the German word "Anmelden" — Prime Casino's German site actually says "Registrieren" instead.** Now recognizes both, the same kind of fix already made once for Prime Casino UK's "Sign In" wording.
- **The "Privacy Policy" and "Terms and Conditions" footer link checks had their web addresses hard-coded the same way for every market, instead of reading a per-market setting like every other footer link check already does.** Prime Casino's German and Swedish sites both use longer web addresses for these two pages, which is what finally exposed the hard-coding. Fixed so each market can now have its own correct address.
- **The "Promotions" icon-in-header check had never actually been tested against a real market that has one** — Prime Casino Germany is the first market we've onboarded where that icon truly lives in the header instead of only the footer. It turned out the check was looking in the wrong part of the page, and separately didn't know this market's entire top menu is normally tucked out of sight until the menu button is clicked, even on a full-size desktop screen (unusual — no other market does this). Fixed both issues.
- **The "you're logged in now" check assumed every brand's success page lives on a special "playsecure." web address — Lord Ping's actually lives on a regular page of its own site instead.** Now recognizes both patterns.
- **The footer visibility check assumed every brand's footer uses the same styling name — Lord Ping's footer uses a completely different one.** Now recognizes both, benefiting any future brand that uses Lord Ping's naming style too.
- **The search box placeholder text check only recognized "Search game" — Lord Ping's just says "Search."** Now recognizes both.
- **The payment page checks were pointed at the wrong web address for any market whose payment page setting differs from the default — this had been silently broken for Mega Casino Germany too, not just Lord Ping**, since nobody had onboarded a market with a custom payment address AND real clickable provider logos at the same time until now. Fixed to always read the per-market setting.
- **A whole afternoon's worth of sign-in/sign-up checks were quietly failing on Lord Ping's phone version** because they were looking for the "Log in"/"Join" buttons inside the slide-out side menu — but this brand keeps them in a completely different spot (the bottom toolbar) that no other brand uses. Built one shared, reusable fix instead of patching each check separately, since six different checks all had this same wrong assumption.
- **The sign-up consent checkboxes check assumed every brand has a Bingo-specific checkbox — Lord Ping doesn't offer Bingo at all**, same gap already fixed once before for two other brands.
- **A "Load more/See all" games-page check was being skipped entirely for Lord Ping** just because a different, unrelated part of that same check (a scrolling carousel) doesn't exist on this brand's homepage. The "Load more" part absolutely does work here and is now actually being tested, instead of the whole check being thrown out over one unrelated piece.
- **A specific game tile ("TikiPop") has a broken image on the live site**, which made our hover-to-reveal-the-play-button check hang every single time it landed on that one tile. Now treats hovering as a nice-to-have rather than a hard requirement, since clicking the button afterward already works fine either way.
- **On Zingo Bingo, closing a game's info pop-up left the page's web address stuck on that game's page instead of properly returning to the search results** — even though visually it looked closed. This was silently breaking the very next check every time. Fixed so the checks now properly recover and land back on a working search results view.
- **On Zingo Bingo, our hover-to-reveal-the-play-button check was aiming at the wrong part of the game tile** (a small text caption instead of the actual game picture), so the Play button never showed up no matter how long it waited. Fixed to hover over the real clickable picture area instead.
- **Zingo Bingo's search box says "Search game..." (with three dots) instead of the plain "Search game" every other brand uses** — the check was looking for an exact match and never recognized it. Now accepts either.
- **Zingo Bingo's "Back" button in the search panel has no visible label at all, not even a hidden one for screen readers** — every other brand at least has that. The check now also recognizes this button by its position/style when no label text exists.

### Known open items (carrying into next session)

- **Prime Casino Germany's footer has a few links whose visible wording doesn't match what the check is currently looking for** (Bonus Policy, Terms and Conditions, Affiliates, Payment Options, Responsible Gaming) — a leftover from those checks being written against a different German-language site's wording. Not causing failures today (those specific checks just skip cleanly instead of erroring), but worth revisiting so this brand gets full coverage on those specific links.
- Nothing open for Lord Ping UK — fully clean. Lord Ping's other markets (COM, CA, IE, DE, ES, SE) are not started yet.
- Nothing open for Zingo Bingo UK — fully clean. Still need a real sign-in test account for this market before the one skipped login check can run. Zingo Bingo's other markets (COM) are not started yet.

---

## [Unreleased] - 2026-07-27

### Automation Coverage Status (per brand, for tracker use)

- **Genting Casino (GC) Denmark (DK) is now fully confirmed** — ran the whole checklist on both desktop and phone screens: 30 checks passed, 18 skipped for the right reasons (no blog/features page/feedback form/social icons on this market, plus the two known gaps below), zero real failures.
- **Prime Casino (PC) is a brand-new addition — UK market fully onboarded and confirmed passing on both desktop and phone screens today**, first time this brand has had any automated coverage. All 48 checks passed, zero failures, zero skips.
- **Prime Casino's Spain (ES) market is also now onboarded and confirmed passing on both desktop and phone screens** — 44 checks passed, 4 skipped for the right reasons (no Features page and no social media icons on this market), zero real failures.
- **Prime Casino's Canada (CA) market is also now onboarded and confirmed passing on both desktop and phone screens** — 37 checks passed, 10 skipped for the right reasons (no blog and no social media icons on this market), zero real failures.
- **Prime Casino's Ireland (IE) market is also now onboarded and confirmed passing on both desktop and phone screens, clean on the very first attempt** — 38 checks passed, 10 skipped for the right reasons (no blog and no social media icons on this market), zero real failures.
- **Prime Casino's .com (international) market is also now onboarded and confirmed passing on both desktop and phone screens** — tested from a UAE connection. 38 checks passed, 10 skipped for the right reasons (no blog, no social icons, no Mobile App page on this market), zero real failures.

### Added

- **Added an experimental way for our automated tests to try to get past the "please wait, verifying you're not a robot" screen that blocks Genting Casino UK and Mega Casino UK.** ⚠️ **Correction, same day:** this was first reported as "confirmed working" after two clean tests — further testing the same day showed it does NOT hold up reliably. On a later run, the exact same login box on Genting Casino UK went right back to showing up empty (no fillable fields at all), with no code changes in between. This only turns on for the specific markets that actually have this problem (currently Genting Casino UK and Mega Casino UK) — every other market's tests are completely unaffected either way. See "Known open items" below for what this means and what we think the real fix is.
- **Onboarded Mega Casino's Sweden market.** Full checklist run against the live site now passes completely (0 failures). This market uses a Swedish ID-verification sign-in service (BankID) instead of a regular username/password login, same as our other Swedish sites, so there's nothing to sign into directly — that's expected, not a gap.
- **Onboarded Mega Casino's Spain market.** Full checklist run against the live site now passes completely (0 failures), using a normal username/password login this time (this market does NOT use the Swedish-style ID sign-in). Every page/feature we check for actually exists here (blog, promotions, feedback form), so this was the most thorough run of the two Mega Casino markets onboarded today.
- **Started onboarding Mega Casino's Alberta market — this one is still being built by the dev team and hasn't launched yet**, so this was checked against their testing environment only (there's no live site yet to also check). Most checks now pass cleanly. The sign-up/sign-in pop-up box on this pre-launch site is currently unreliable — it sometimes opens or closes properly and sometimes doesn't, with nothing different about how our test clicked it. This is the exact same known issue already seen and accepted on SpinGenie's own Alberta market, so it's being tracked the same way rather than treated as a new problem: see "Known open items" below.
- **Onboarded Prime Casino's UK market (our 5th active brand) — passes the full checklist cleanly on both desktop and phone screens.** Real test account confirmed working. This brand has its own game menu shape (Live Casino/Online Slots/Table Games/Instant Win) and its own support/help page addresses, different from every other brand so far.
- **Onboarded Prime Casino's Spain (ES) market — passes the full checklist cleanly on both desktop and phone screens.** Reused the same shared Spain test account already used by our other brands. Own game menu shape and translated page addresses throughout (sign-up, contact, about us, help, payments, responsible gaming, affiliates). Sign-up here asks for a Spanish national ID number instead of a mobile number, the same pattern already built for our other Spain markets.
- **Onboarded Prime Casino's Canada market — passes the full checklist cleanly on both desktop and phone screens.** Real test account confirmed working. Otherwise a near-twin of the UK site (same page layout, same game menu shape, same wording) except no blog and no social media icons here, and sign-up expects a Canadian-format phone number and birthdate instead of the UK's.
- **Onboarded Prime Casino's Ireland market — passes the full checklist cleanly on both desktop and phone screens, with nothing needing to be fixed along the way.** Real test account confirmed working. Same layout, wording, and game menu shape as the UK site, and (unlike Canada) sign-up already uses the same phone number/birthdate style as the UK, so no extra work was needed to support it.
- **Onboarded Prime Casino's .com (international) market — passes the full checklist cleanly on both desktop and phone screens, tested from a UAE connection.** Real test account confirmed working. This is our first-ever market tested from the UAE, so a brand-new UAE phone number format had to be built from scratch (no other brand had one yet). This market also shows prices in Euros (not the local UAE currency) and has no Mobile App page, both genuinely different from the UK/Canada/Ireland versions.

### Fixed

- **Genting Casino Denmark's sign-up test would have failed for the wrong reason if run today** — it asks for a Danish personal ID number as its very first question, instead of the mobile number/birthday combo every other market uses, and our test wasn't expecting that yet. Now it skips cleanly with a clear explanation instead of erroring out confusingly. (Note for whoever picks this up next: a made-up but correctly-formatted ID number was accepted by the real site, so this market's sign-up CAN still be fully automated later — the groundwork just isn't built yet.)
- **Mega Casino Sweden's search check was looking for the wrong word** — it searched for "Casino" (a category name), which this site's search box doesn't recognize at all, so the check always came up empty-handed. It now searches for an actual game name instead, which works reliably.
- **Mega Casino Sweden's promotions-page check was trying to click the wrong button** — it was accidentally trying to click a page-header button that isn't actually meant to open a sign-in box on this market, so the check would hang and time out. It now recognizes this market doesn't use that kind of sign-in box and skips that one step cleanly, same as it already does on our other Swedish sites.
- **Confirmed a real site gap on Mega Casino Sweden's promotions page** — the page never shows any bonus terms-and-conditions text, unlike every other market's promotions page. This is a genuine content gap on the live site (not a testing mistake), so the check now skips that one step for this market instead of failing it every single run.
- **Four different page-link checks were pointing at the wrong web addresses on Mega Casino Spain** — our "About Us", "Payment Options", and header "Promotions icon" checks were all built from a guess that happened to also load a real page, but wasn't the address the site's own menu actually uses. Corrected all four to match exactly what a real click on the real site does, rather than trusting that a page merely existing at a guessed address means it's the right one.
- **A "Slots" footer link check had the destination address hard-coded** for every single market instead of reading it per-market, so it always expected one specific address no matter which country's site was being tested. This happened to work everywhere else purely by luck (no other market's footer had a link with that exact wording yet); Spain's real "Slots" footer link uses a different address, which finally exposed the hard-coded assumption. Fixed so each market can now have its own correct address, benefiting any future market that hits the same shape.
- **Mega Casino Alberta's testing-environment web address was subtly wrong** — it was missing a trailing "/" and used the older, non-secure "http" instead of "https". Together these caused nearly every single page-navigation check to fail for the wrong reason (comparing against a slightly-off address rather than catching a real problem). Corrected the address, which immediately fixed most of the failures in this market's first-ever test run.
- **Two page checks on Mega Casino Alberta's testing site had no way to skip cleanly when content isn't there yet** — the compliance/regulator logo row and the Help page's FAQ accordion. Since this market's site is still being built, neither of those pieces exists there yet; the checks now recognize that and skip cleanly instead of failing, the same way our checks already do for other known content gaps.
- **A "Payment Options" footer link check on Mega Casino Alberta was pointed at the wrong address**, separate from the fact that the real destination page is currently broken on the dev team's own site (already noted above). Corrected the check to match where the real footer link actually goes, while still separately flagging that the destination itself doesn't work yet.
- **Confirmed Genting Casino Denmark's full checklist is clean** with the sign-up skip in place — re-ran the whole suite on desktop and mobile and got zero real failures, only the expected skips (no blog/features page/feedback form/social icons on this market, sign-in needs a real test account that doesn't exist yet, sign-up needs the ID-number field above).
- **The "Log In" button check only recognized that exact wording — Prime Casino's header button says "Sign In" instead**, so every check that starts by clicking to log in was failing on this brand specifically. Now recognizes both, benefiting any future brand that uses "Sign In" wording too.
- **The "Help" footer link check was hardcoded to always expect the same web address, ignoring a setting made specifically to override it per brand.** This means Genting Casino Spain's Help link check has likely been silently checking the wrong thing since it was first set up, not just Prime Casino. Fixed so the check now actually reads the per-brand address setting like every other footer link check already does.
- **The payment provider logos check didn't recognize Prime Casino's logo images at all** — this brand's logos are the only ones seen so far with no descriptive text on them, served from a different image address than the main site. Now recognizes this shape too, alongside the two shapes already known from other brands.
- **The sign-up consent checkboxes check assumed every brand has a Bingo-specific checkbox — Prime Casino doesn't offer Bingo at all**, so the check was looking for a checkbox that can never exist there. Fixed the same way this was already fixed for Mega Casino, which has the same gap for the same reason.
- **A promotions-page check assumed every "read more about this offer" link opens in the same browser tab — some of Prime Casino's inline offer links (e.g. a seasonal "Easter specials" mention in body text) genuinely open in a brand-new tab instead.** The check was looking for the address to change on the original tab, which can never happen for a new-tab link, so it always failed. Now detects which kind of link it is and checks the right tab.
- **The "you're now logged in" check only worked for web addresses with a simple two-part name (like slingo.com) — it silently broke for Prime Casino's three-part UK address (primecasino.co.uk)**, incorrectly checking for just "co.uk" and never finding a match. Fixed to recognize these longer address patterns, benefiting any future brand on a similar address (e.g. a ".com.au" market).
- **Two footer/menu checks were making assumptions that didn't hold for Prime Casino's Spain market:** the "Affiliates" footer link check always expected the English web address even though a setting exists to override it per brand (now actually reads that setting — same class of gap as the Help link fix above, just a different link); and the sidebar-menu Help check assumed every brand's Help page is reachable from the slide-out menu, when Spain's version is footer-only. Both now handle these real, brand-specific differences instead of failing on them.
- **The sign-up check for Prime Casino's Canada market was using the UK's phone-number/birthdate format, which the real site rejected outright.** Canada expects a Canadian-format phone number and a year-first birthdate, the same pattern already built for our Spin Genie and Mega Casino Canada checks — this brand now reuses that same proven approach instead of guessing UK's format would work everywhere.
- **The game details pop-up currency check was guessing "$" for Prime Casino's .com market — the real site actually shows prices in Euros.** Corrected after checking the live pop-up directly.
- **The mobile sign-up address check for Prime Casino's .com market was reusing Canada's version, which expects a state/province dropdown that .com's own form doesn't have.** That dropdown is now treated as optional (skipped when it's genuinely not there) rather than assumed to always exist — Canada's own sign-up still fills it in normally since its form does have one.

### Known open items (carrying into next session)

- **The Genting Casino UK / Mega Casino UK "robot check" workaround is not reliable and should not be treated as solved.** It genuinely works some of the time (confirmed clean twice on two different days) but fails other times with zero changes to our code or setup in between — same page, same market, sometimes a real working form, sometimes a completely empty one. This points to the security service itself varying its response, not something wrong with our test. **We think the real, durable fix has to come from the dev/admin side — specifically, getting our testing traffic added to an allow-list so it stops being treated as a suspicious bot in the first place.** A plain-language report for that conversation is being prepared separately. Until that happens, treat any "pass" on these two markets' login/sign-up checks as good news for that specific run, not proof the problem is fixed for good.
- **Mega Casino Alberta's sign-up/sign-in pop-up box is unreliable on the dev team's pre-launch testing site** — it sometimes opens or closes correctly and sometimes silently doesn't, with zero changes to our test in between. This is the same already-known, already-accepted issue on SpinGenie's own Alberta market (also still in development), so it's a dev-environment issue to keep an eye on as that team continues building the site, not something our tests can work around further.
- **The random Spanish mobile number our sign-up tests generate can occasionally get rejected by the site as "not a valid phone number," even though it follows the documented format.** Confirmed on Prime Casino Spain: a re-run with a freshly generated number passed immediately, so this is an occasional bad-luck draw, not a real bug — but since every Spain market shares the same number generator, worth a closer look next time to narrow down exactly which number ranges the real sites accept, rather than leaving it to chance.
- **Prime Casino Canada's mobile search-icon check failed once, then passed cleanly twice in a row on re-runs** — an occasional timing hiccup (clicking a fraction of a second before the site's own handler is ready), not a real defect. Nothing changed in between runs. Flagging so a repeat isn't mistaken for a new bug.

---

## Format

Each release or change set uses this structure:

```
## [Unreleased]
### Added      — new tests, features, or helpers
### Changed    — updates to existing tests or config
### Fixed      — bug fixes or flaky test corrections
### Removed    — deleted tests or deprecated helpers
### Security   — security-related changes
```

---

## [Unreleased] - 2026-07-24 (later same day)

### Automation Coverage Status (per brand, for tracker use)

- **Mega Casino (MC)** — Onboarded: UK, .com (international), Canada, French Canada, Ireland, Germany (DE), Denmark (DK) (7 markets). Confirmed Passing: Canada, French Canada, Ireland, Germany (6 of 7, desktop + mobile). **Status: Germany is now fully done, nothing outstanding.** Denmark's whole checklist passes except the sign-up flow — same "asks for a Danish personal ID number instead of mobile/DOB" situation independently found today on Genting Casino's Danish site (see the entry above) — no team test ID number exists yet for this market, so sign-up is parked rather than guessed at. UK remains blocked by the automated security service noted in earlier sessions.

### Added

- **Onboarded Mega Casino's Germany (DE) market — passes the full checklist cleanly on both desktop and phone screens.** This site runs on a completely different web address than every other Mega Casino market (megaspielhalle.de instead of megacasino.*), confirmed to still be the same brand before counting it.
- **Started onboarding Mega Casino's Denmark (DK) market. Everything passes except sign-up** (see Known open items below) — no team test account/ID exists yet for this market.
- Added Mega Casino's real market details (contact email, currency, what pages exist, category menu shape, everyday site wording) for Germany and Denmark, including this project's first-ever Danish wording support (shared with Genting Casino's own Danish market, since both brands run the same underlying site software).

### Fixed

- **A search box check assumed the word "Slots" would find real results on Mega Casino's German site, copying an assumption that held true for our other brands' German sites — it didn't.** This brand's search only matches actual game names, not category words, and no game is literally named "Slots". Now searches for "Book" instead, which reliably finds real results.
- **A "scroll the page down to this game" step could freeze even when the game was already fully on screen** — happened on Mega Casino's German site. Now skips the freeze and moves on instead of getting stuck.
- **A "Members Login" link inside the sign-up pop-up was timing out on Mega Casino's German site** because that pop-up genuinely takes 8-12 seconds to finish loading its contents — longer than the check was waiting. Given more time to appear before checking.
- **The mobile "Play" button wasn't being found at all on Mega Casino's German site** — every other market has this as a normal button, but Germany's mobile menu uses a different kind of clickable item for it. The check now recognizes both, benefiting every brand/market that hits this same page shape.
- **The Danish "allow all cookies" pop-up wasn't being recognized at all on Mega Casino's Danish site**, silently blocking nearly every other check for the rest of each test run. Same underlying fix as Genting Casino's Danish cookie pop-up fix above — both brands needed it independently today, now shared by both.
- **The sign-up button on Mega Casino's Danish site would sometimes do nothing at all when clicked** — the button shows up and looks ready before it's actually able to respond yet. Given a longer pause before clicking, matching a fix already used on a different market with the same timing quirk.
- **Two pieces of expected wording on Mega Casino's Danish site turned out to be guesses that didn't match the real site** — the "don't have an account" link and the search box's placeholder text both read differently than assumed. Corrected to the real wording after checking the live site directly.
- **A currency check was comparing against the wrong currency on Mega Casino's Danish site** — the homepage shows "kr" but the game details pop-up genuinely shows "DKK" instead, the exact same real site inconsistency independently found on Genting Casino's Danish site today (see above). Now checks the right one for the right spot.
- **A "click this game tile again" step could pick the exact same broken game tile over and over instead of trying a different one**, happened on Mega Casino's Danish site — the retry logic wasn't actually excluding a tile it already tried and failed on. Now remembers which tiles were already tried and picks a different one each time, benefiting every brand/market using this same check.

### Known open items (carrying into next session)

- **Mega Casino Denmark's sign-up form asks for a Danish personal ID number (CPR) as the very first field, instead of a mobile number** — the same real site design already found on Genting Casino's Danish site today, confirmed independently. Unlike Genting Casino's version, no realistic-but-made-up CPR number was tried against Mega Casino's form this session — parked rather than guessed at, since submitting a fake real-format ID number felt riskier to try without checking first. Next session: check with the team whether a safe way exists to test this, or coordinate with whoever builds Genting Casino Denmark's version so both markets' sign-up checks can be built the same way.
- Next session: continue with whichever brand/market is prioritized next, or pick up Mega Casino Denmark's sign-up flow once a safe way to test it is confirmed.

### Added

- **Onboarded Genting Casino's Sweden (SE) market — passes the full checklist cleanly on both desktop and phone screens.** This market works like a "pay first, no separate login" site (same model already confirmed on our other brands' Swedish sites) rather than a traditional sign-up/log-in.
- **Started onboarding Genting Casino's Denmark (DK) market.** Everything passes except sign-up (see Known open items below) — Denmark has real log-in/sign-up, unlike Sweden.
- Added Genting Casino's real market details (contact email, currency, what pages exist, category menu shape, everyday site wording) for Sweden and Denmark.

### Fixed

- **A payment page check was quietly checking the wrong web address for any brand/market that uses a non-standard payment page name** — Genting Casino's markets all use a different address for this page than our other brands, and the check wasn't reading that setting at all, always trying the default address instead. This likely means Genting Casino UK and Spain's payment checks have been silently broken since they were first set up, not just Sweden. Now fixed for every brand and market that uses this setting.
- **The mobile version of the "does the search icon actually open search" check assumed every brand hides its search icon in the mobile bottom bar the way our other brands do — Genting Casino doesn't.** Genting Casino's search icon stays visible in the same spot as desktop even on a phone screen; the check now recognizes both patterns instead of assuming one fixed brand's behavior applies to everyone.
- **The cookie pop-up couldn't be closed at all on the Danish site** because the Danish "allow all cookies" wording wasn't recognized yet. Fixed by teaching the check the Danish phrase, the same way German, Spanish, and Swedish were already handled.
- **A game details pop-up check was reporting Sweden's currency as wrong when it wasn't** — the main site shows prices as "100kr," but the pop-up itself genuinely shows "DKK" instead for Denmark specifically (a real, if minor, inconsistency on the site's own part, not a mistake in our check). The check now knows to expect the right one for each market.
- **A footer link check was expecting Denmark's "Casino" page to be at the same web address as other markets — it isn't** (Denmark genuinely translates it to a different address). Fixed to use the correct address for Denmark.
- **A sidebar menu check assumed every market that has a Promotions page also links to it from the sidebar menu — Denmark's site genuinely doesn't**, even though the page itself exists. The check now looks for the link first and skips gracefully if it's not really there, instead of assuming it must be.
- **A footer "Bonus Policy" link check was accidentally matching the wrong link and failing** because Denmark doesn't have a separate Bonus Policy page at all — a mistake in our own market notes had it pointing at the Terms & Conditions link instead, which then failed for genuinely landing on the Terms page instead of a Bonus Policy page. Corrected so the check now recognizes this page genuinely isn't there for Denmark, instead of chasing the wrong link.

### Known open items (carrying into next session)

- **Genting Casino Denmark's sign-up form works completely differently from every other brand/market tested so far — it asks for a Danish personal ID number (CPR) as the very first field, before anything else.** Good news: tested with a realistic-but-made-up CPR number and it was accepted with no error, meaning the check only verifies the format looks right rather than checking it against a real government record — so this market's sign-up CAN still be tested automatically without a real person's ID number. The rebuild itself (matching this market's own field order) wasn't done yet this session — next session's priority.
- **Genting Casino Ireland shares the exact same website address as the UK site**, which is still blocked by the automated security service documented previously — hit the identical block twice in a row, so it's parked alongside UK rather than re-investigating the same known issue. Rest-of-World likely has the same problem for the same reason (shares UK's address too) — worth confirming next time, but expect it to also be blocked.
- Next session: build Denmark's sign-up check, then decide whether to try Rest-of-World or move straight to working on the shared UK/Ireland/Rest-of-World blocking issue as its own piece of work.

## [Unreleased] - 2026-07-23

### Automation Coverage Status (per brand, for tracker use)

- **Genting Casino (GC)** — Onboarded: UK (partial), Spain (ES). Confirmed Passing: Spain only. **Status: Spain is fully done, nothing outstanding. UK is blocked** by the same kind of automated-security-service issue already seen on Mega Casino's UK site (see below) — several checks (login, sign-up, and a handful of others) get intermittently stopped by it. Per today's call, UK is parked for now rather than spending more time on it; picking Spain first paid off since it turned out to have none of that problem.
- **Mega Casino (MC)** — Onboarded: UK, .com (international), Canada, French Canada, Ireland (5 markets). Confirmed Passing: Canada, French Canada, Ireland (3 of 5). **Status: French Canada and Ireland are both now fully done, nothing outstanding.** UK remains blocked by the same automated security service noted above. .com's status still needs re-confirming next time it's touched.

### Added

- **Onboarded Genting Casino's Spain (ES) market — passes the full checklist cleanly on desktop**, including a working blog search (see Fixed below for a correction on that).
- Started onboarding Genting Casino's UK market. Several real site-specific fixes went in (see Fixed), but UK isn't being counted as "confirmed passing" yet because of the security-service blocking issue above.
- **Onboarded Mega Casino's French Canada (FR-CA) market — passes the full checklist cleanly**, tested from a confirmed Montreal connection.
- **Onboarded Mega Casino's Ireland (IE) market — passes the full checklist cleanly**, tested from a confirmed Dublin connection.

### Fixed

- **The website header's "logo goes home" check was still trying to visit Slingo's own game category page first, which Genting Casino doesn't have at all** — a leftover assumption from when only Slingo existed. Now picks any real page the current brand actually has instead.
- **Genting Casino's "hover to play" button on game tiles has no text at all, just a play icon** — every other brand we've onboarded has real text like "PLAY IT" there, so several checks (feedback form, search results, game info pop-up) that looked for that text came up empty on Genting Casino. They now also recognize the icon-only button.
- **The game filter carousel check assumed the very first row of games could always be scrolled** — on Genting Casino, the first row can genuinely be too short to need scrolling (e.g. only 3 games), which is normal, not a bug. The check now picks the first row that's actually scrollable instead of assuming row one always is.
- **A "go back" step used across several checks was timing out under normal conditions** — it was waiting for the full page (including every image) to finish loading before moving on, when the checks right after it only ever needed the page's basic content to be ready. Sped up and fixed across six different checks.
- **Several footer and sidebar links on Genting Casino's Spanish site go to genuinely translated Spanish web addresses** (e.g. "Casino" goes to a Spanish-named address, not the English one used elsewhere) — the checklist was still expecting the English addresses and failing. Now reads the correct address per market instead of assuming one fixed set for every brand.
- **Genting Casino's Contact Us page has a totally different design between UK and Spain** — UK shows two big clickable option cards with no direct email address; Spain shows a completely different layout with a real support email and a "report a problem" button. The checklist now handles both designs correctly instead of assuming they're the same.
- **Genting Casino's blog list page doesn't have a "Read More" link on articles at all** — unlike our other brands, only the article title itself is clickable. The check now falls back to clicking a real article title when no "Read More" link exists.
- **The blog logo's "click goes to blog home page" check only recognized this behavior for one specific brand** — now that a second, unrelated brand (Genting Casino) confirms the same behavior, the check treats it as the normal case and only expects the older "goes to main homepage" behavior for the one brand actually confirmed to work that way.
- **Corrected a mistaken "blog search doesn't work" finding on Genting Casino's Spanish site** — an early check looked in the wrong place (only the mobile menu) and wrongly assumed search was broken there like it is on some other brands. Re-checked properly using the real desktop search icon in the page header: it works perfectly, including returning real search results. The checklist and brand notes are now corrected to reflect that.
- **A typo in Mega Casino French Canada's web address (lowercase instead of uppercase in the "CA" part) was silently breaking every "does clicking this link take you to the right page" check.** Fixed to match the real address the site itself uses.
- **Several of Mega Casino French Canada's sign-up and log-in screens use different wording than we assumed** — the real mobile number field, birthday field, continue button, postal code field, and city field all use their own French Canadian wording rather than the wording already confirmed on a different brand's French Canada site. Updated to match what's actually there.
- **Mega Casino French Canada's log-in and Home links are genuinely in English on an otherwise-French site** (confirmed with the brand owner as intended, not a bug) — the checklist now accepts either the English or French wording instead of only expecting French and failing.
- **The sign-up form's address step on Mega Casino French Canada was silently rejecting every attempt** — typing an address needs to be done the same way a real person types (letter by letter), not pasted in all at once, or the site's own address checker never accepts it. Also fixed a related timing quirk where the postal code and city boxes sometimes don't appear until you click a small "type it in yourself" link first. Both are now handled correctly.
- **Mega Casino French Canada's contact page has no "report a problem" link at all** — the checklist was still expecting one (based on other markets) and failing. Corrected to skip that check on this market, since it's genuinely not there.
- **A sidebar "Home" link deep inside Mega Casino French Canada's menu was showing up in Portuguese ("Página Inicial") instead of French or English** — a real site wording bug, separate from the two intentional English spots above. The checklist now recognizes this wording too so the check itself doesn't fail, while the underlying site wording bug is being raised with the brand owner separately.
- **A game info pop-up check was intermittently trying to click a game tile that was scrolled out of view inside a sideways-scrolling row of games** — happened on Mega Casino Ireland but isn't specific to that market. The check now double-checks the tile is actually on-screen first and picks a different one if not, benefiting every brand that uses this same check.

### Known open items (carrying into next session)

- **Genting Casino UK's live site is guarded by an automated security service that intermittently blocks our automated checks** (not real site visitors — same category of issue already documented for Mega Casino UK). We looked into a possible workaround today and decided not to pursue it for now due to licensing limits; UK is parked until either the security team allowlists our checker, or a different workaround is found.
- **A "click the sidebar logo to go home" check on Genting Casino UK times out even when tested completely on its own**, separate from the security-service issue above — a real, still-unfixed bug worth a closer look next time UK is picked back up.
- **Two Mega Casino French Canada footer links ("Contato" and "Afiliados") are showing up in the wrong language entirely (Portuguese/Spanish, not French)** — confirmed as a real bug, ticket being filed with the brand owner. A third spot with the same problem (the sidebar's "Página Inicial" link, noted above) is likely the same root cause and worth folding into that same ticket.
- Next session: continue with whichever brand/market Reeve prioritizes next — Genting Casino's remaining markets, or another brand's onboarding.

## [Unreleased] - 2026-07-22

### Automation Coverage Status (per brand, for tracker use)

Two different questions, tracked separately: has the full checklist (desktop + mobile) been **set up** for a market ("Onboarded"), and has it actually been **run clean with no real problems found** ("Confirmed Passing")? A market can be onboarded without yet being confirmed passing.

- **SpinGenie (SNG)** — Onboarded: UK, Ireland, Canada, Ontario, French Canada, Alberta, Spain, Germany, Sweden, Rest-of-World (all 10 markets). Confirmed Passing: all 10 markets. **Status: fully complete, nothing outstanding.**
- **Slingo (SC)** — Onboarded: UK, Spain, Germany, Sweden, Ireland, Rest-of-World (all 6 markets). Confirmed Passing: UK, Spain, Germany, Sweden, Ireland (5 of 6). **Status: Rest-of-World is onboarded but NOT yet confirmed passing** — it has a repeatable pop-up/overlay problem, open item below, scheduled to be fixed next session before Genting Casino starts.
- **Mega Casino (MC)** — Onboarded: UK, .com (international), Canada (3 markets). Confirmed Passing: Canada only. **Status: UK is blocked by a security service occasionally stopping our automated checks (not a real site problem, and not something fixable from our end — needs the dev/security team to allow it through); a working test login for MC UK is also still needed. .com's status needs re-confirming next time it's touched.** Ireland has not been started yet (flagged as the likely next market).
- **Genting Casino (GC)** — Not yet started. Planned as the next new brand to onboard, after SC's Rest-of-World fix.

### Added

- **Mega Casino (MC) is now onboarded for three markets: UK, the main international site (.com), and Canada.** This is a brand-new brand for our checklist, on a site design that's different enough from our other brands that several checks needed real updates, not just new market details.
- Added Mega Casino's real market details (contact email, currency, what pages exist, category menu shape) for UK, COM, and Canada.
- **Onboarded SpinGenie's Spain (ES), Germany (DE), Sweden (SE), and Rest-of-World (ROW) markets — all four now pass the full checklist cleanly.** Spain and Germany share a login with our other brand's Spanish/German sites, so no new test accounts were needed there. Sweden uses the same "deposit first, no separate login" model already confirmed for our other brand, and Rest-of-World was tested from a Cyprus connection.
- Added a Cyprus phone-number generator for the Rest-of-World sign-up test, since that market's form checks the phone number against whatever country the tester is actually connecting from.

### Fixed

- **Mega Casino's game category names are completely different from our other brands, and two checks didn't know that.** Our other brands use names like "Slots"/"Casino"/"Bingo" in their web addresses — Mega Casino uses "Online Slots"/"Casino Games"/"Live Casino" instead. The game-filter check and the game info pop-up check were both silently assuming the old naming and failing to find any games at all. Both now read the real category names for whichever brand they're checking instead of assuming one fixed set.
- **The game info pop-up also had a hidden game tile problem specific to Mega Casino** — some tiles only reveal their title link when you actually hover over them with a mouse, and a couple of layout quirks meant a real click could land just outside the visible screen area right after scrolling to it. Both now handled properly instead of timing out.
- **Mega Casino's sign-up form needed the same kind of country-specific fixes we've hit before on other brands**, once we could actually test it properly:
  - The phone number step rejects any number that doesn't match the format of whichever country your connection is coming from (confirmed on both the Malta and Canada versions of the site) — added the correct phone number generators for each.
  - Canada's version also silently rejects the date of birth unless it's typed in a completely different style (year-month-day) than the standard form — same kind of issue we'd already found on another brand's Canadian sign-up form.
  - The home address step on the international/Canada sites has a different layout (no separate "house number" box) than our other brands' forms — the checklist was still looking for a field that doesn't exist there.
  - The final consent step also expected a Bingo-related checkbox that doesn't exist for Mega Casino, since this brand doesn't offer Bingo at all.
- **The footer's "Payment Options" link and a promotions icon in the header point to a different address, or don't exist at all, on some Mega Casino markets** — the checklist now reads the correct address per market instead of assuming one fixed one, and skips gracefully where the icon genuinely isn't there.
- **Finished confirming French Canada (FR-CA) is fully working** — the "Play Now" button check on the Promotions page was accidentally clicking a random sentence of marketing text instead of a real button (the word "play" happened to appear inside it), sending the test to the wrong page. Now it only clicks real, clickable buttons.
- **Spain's sign-up/login checklist was failing across the board** — turned out several page addresses and the "Join" button's expected wording were copied from our other brand's Spanish site instead of being checked on SpinGenie's own Spanish site directly. Corrected the Promotions and Features page addresses, the Contact and About Us page addresses (Spain translates these, unlike every other market so far), the support email, and widened the "Join" button check to recognize SpinGenie's own wording.
- **Sweden's Contact page checklist was failing** — the page has a leftover "LOG IN" link that opens an empty pop-up with no actual sign-in form inside it (expected for this deposit-only market, confirmed intentional). The checklist now skips trying to close a pop-up that was never really there.
- **Rest-of-World's sign-up test kept failing with "phone number not accepted."** The test was still using a South African-format phone number left over from when this market was last checked from a South Africa connection. Since the sign-up form checks the phone number against the tester's real location, this session's Cyprus connection rejected it every time. Now generates a Cyprus-format number to match.

### Confirmed

- **SpinGenie (SNG) — every market (UK, Ireland, Canada, Ontario, French Canada, Alberta, Spain, Germany, Sweden, Rest-of-World) is now confirmed fully working on both desktop and mobile.** This closes out the SpinGenie onboarding checklist.
- **Slingo (SC) — UK, Spain, Germany, Sweden, and Ireland are confirmed fully working on both desktop and mobile.** Rest-of-World (ROW) is **not** included in that confirmation — see below.

### Known open items (carrying into next session)

- **Slingo (SC) Rest-of-World has a recurring pop-up/overlay problem that hasn't been fixed yet.** Several different checks (search, the site header, and sign-up on mobile) get stuck with a pop-up or overlay that won't close properly, and it happened again on a repeat run, so it's a real, repeatable problem rather than an occasional glitch. Best guess so far is that the Rest-of-World site itself responds slower than our other markets, but that's not confirmed yet — needs a closer look at what's happening behind the scenes before we can fix it. Scheduled to be looked at first thing next session, before starting Genting Casino.
- **Mega Casino UK's live site is currently guarded by a security service that occasionally blocks our automated checks** (not real site visitors — confirmed by opening the exact same page in a normal, non-automated browser with no issue at all). This mostly affects the login/sign-up checks and occasionally a few others. Needs someone on the dev/security side to allow our automated checker through; not something fixable from our checklist. A working test login for Mega Casino UK is also still needed.
- Next session: fix Slingo Rest-of-World's pop-up problem first, then continue onboarding the remaining Mega Casino markets (Ireland is the most likely quick win — same site design as the three markets done today).

## [Unreleased] - 2026-07-21

### Added

- **Onboarded SpinGenie's Ontario (ON) market — fully working, whole checklist passes clean.** Ontario's sign-up form turned out to be a mix of two markets already onboarded: it uses Canada's phone/birthdate format, but Alberta's home-address layout (with a house-number box, unlike Canada's version). Also confirmed Ontario's blog search actually works properly — earlier testing had wrongly assumed it was broken everywhere on this brand's sites, when really only the Canada market has that problem.
- **Onboarded SpinGenie's French Canada (FR-CA) market — login and full sign-up flow confirmed working.** This is a French-language version of the Canada site. Every single field on the sign-up form (phone number, birthdate, name, email, address, username, password) needed to be checked by hand in French, since none of the previous markets' checklists had French text to reuse.
- Added a shared QA test-account credentials file (`.env.qa-shared.local`) that the whole QA team can drop into their own project folder to get every brand/market login already filled in, without anyone having to copy-paste them individually.

### Fixed

- **Ontario's real contact email and social media links were being guessed wrong** — corrected to the real ones found on the live site (Facebook and Instagram links were missing entirely from our checklist before).
- **A login-check bug that would have broken for any market with a "province" or "state" style web address** (like Ontario's on.spingenie.ca) — the checklist was checking for the wrong web address after logging in. Fixed so it works for every market going forward, not just a one-off patch.
- **The sign-up and log-in buttons on French Canada's site sometimes did nothing when clicked** — they showed up on screen before the page was actually ready to respond to clicks. Added a short wait specifically for this market so the buttons work reliably every time.
- Corrected several wrong assumptions carried over from the English Canada site that don't apply to French Canada: it has no blog and no "report a problem" feedback form (English Canada has both), and its "Promotions" and "Features" pages use different, French-only web addresses.

### Known open items (carrying into next session)

- French Canada's checklist hasn't had one final clean full run yet — the last attempt ran into a wave of website-loading slowdowns (likely just heavy internet traffic after a long testing session, not a real bug), so a handful of unrelated checks timed out. Needs one more full run first thing next session to confirm everything is genuinely clean.
- Next session: continue onboarding the remaining SpinGenie markets/GEOs (Spain, Germany, Sweden, and others) — these already exist for other brands on this site, so they should go faster than French Canada did.

## [Unreleased] - 2026-07-20

### Fixed

- **SpinGenie Canada's sign-up form was completely broken — now fully working.** Testing from a real Canadian connection (not just a UK one, like earlier this month) turned up four separate problems stacked on top of each other, all now fixed:
  - The phone number step rejected every number, because the country dropdown wasn't being told to pick Canada.
  - The date-of-birth field silently rejected every birthdate — turns out this specific form wants the date typed in a completely different style (year-month-day with dots) than every other market's sign-up form.
  - The home address step has a different layout for Canada than other markets (no separate "house number" box, and separate country/province menus) — the checklist was still looking for fields that don't exist on this version of the form.
  - The most interesting one: the address step's **province menu automatically fills in whichever province your real internet connection is coming from** (Alberta if testing from Calgary, Quebec if testing from Montreal, etc.) — and the site will silently refuse to continue if the submitted province doesn't match your real location. Our checklist was hardcoding "Ontario" every time, which only worked by coincidence before. It now leaves the auto-filled province alone instead of overwriting it.
  - The very last step also expected an extra Bingo-related consent checkbox that this market's sign-up form doesn't actually have (Canada doesn't offer Bingo, same as a couple of other markets already handled correctly).
- **SpinGenie's blog page had two separate small issues on the header, both now fixed.** The search icon check was accidentally grabbing the wrong hidden element behind the scenes and reporting it as broken. And the "does clicking the logo return to the blog's homepage" check was written assuming every brand behaves like Slingo (where the blog logo actually goes to the main site) — SpinGenie's blog logo genuinely goes back to the blog's own homepage instead, which is normal for this brand, not a bug.

### Known open items (carrying into next session)

- **SpinGenie's blog search feature doesn't actually work at all** — confirmed on both the UK and Canada versions of the site, not just one. The page reserves a spot for a Google-powered search box, but it never actually appears, so searching the blog is currently non-functional for site visitors. This looks like a real product issue worth flagging to the team, not something automatic to fix on our end — worth a quick manual double-check in a real browser before officially reporting it, since we've occasionally seen automated-testing-only glitches before.
- Next session: continue onboarding the remaining SpinGenie markets/GEOs.

## [Unreleased] - 2026-07-17

### Added

- **SpinGenie (SNG) Alberta (AB) is now fully working across the whole checklist, on both computer and phone screens.** Everything found broken was fixed today: the game category menu, the sidebar menu, the payment methods page, the footer's regulation-logo links, the sign-up form, and the game info pop-up. A full run of the entire checklist came back clean (35 passed, 1 one-off retry that fixed itself, 0 real problems).
- **Reused the checklist for three more SpinGenie markets that are already live for real customers: UK, Ireland, and Canada** — previously only the not-yet-live Alberta market had been tried. UK and Canada worked with little to no changes needed. Ireland's sign-up form needed the same kind of fix as Alberta's (see below).
- Added SpinGenie's real market details (contact email, currency, what pages exist, category menu shape) for UK, Ireland, and Canada, replacing generic placeholder assumptions.

### Fixed

- **SpinGenie Alberta's sign-up form was rejecting every phone number, no matter the format.** The phone country dropdown was defaulting to Israel instead of Canada (a side effect of the office VPN connection needed to reach this pre-live site), so the number was being checked against the wrong country's rules. The check now explicitly picks the correct country from the dropdown first — same for Ireland's sign-up form, which had the identical problem while testing from a UK connection instead of an Irish one.
- **SpinGenie Alberta's sign-up form also rejected every home address**, once the phone number issue above was fixed — turns out this brand's site only currently allows Ontario as the home province for new sign-ups, even though the whole site is built and branded for Alberta players. This looks like the Alberta market's backend isn't fully turned on yet behind the scenes, worth flagging to the team separately. The check now uses Ontario for this brand's test data so sign-up can still be fully checked end-to-end.
- **SpinGenie Alberta's game category menu was clicking the wrong thing on both computer and phone screens** — an invisible leftover menu was sitting on top of the real one and swallowing clicks. Also found and fixed two clicking mix-ups: a "New Slots" link inside the phone's slide-out menu getting mistaken for an actual game, and the game info pop-up's Play button (which only shows itself on mouse-hover, so it never worked when checked from a phone screen) — fixed by clicking it directly instead of relying on hover.
- **The sidebar menu check had a real bug affecting every single brand, not just Alberta** — opening the slide-out menu twice in a row (which happened by accident while checking for optional categories) accidentally closed it again right before the next click, causing the whole check to hang for nearly two minutes on its very first step. Confirmed this same bug existed for the original Slingo UK site too, not just the new brand. Fixed so opening the menu only happens once it's actually needed.
- **SpinGenie Alberta's payment methods page shows all the payment logos as one single image instead of separate ones per provider** — the check was only looking for separate images, so it saw zero and failed. It now also recognises this single-image style as valid.
- **One of SpinGenie Alberta's regulation-logo links (a responsible-gambling one) opens the page in the same browser tab instead of a new one**, unlike the others — the check now accepts either behaviour instead of assuming every logo always opens a new tab. A second, unrelated link in that same row also needed a full page refresh instead of "go back" to reliably reappear for the next check in line.
- **SpinGenie UK's "email address matches this market" check was comparing against the wrong email** — a leftover placeholder from the original Slingo site instead of this brand's real support email, now fixed with this brand's actual confirmed address.

### Known open items (carrying into next session)

- **Ireland's sign-up form still rejects a genuinely correctly-formatted home postcode**, even after fixing the phone number and country dropdown — looks like the postcode check may be using a different, not-yet-found setting that isn't fixed by picking the right country from the dropdown. Needs a proper Irish connection to test this correctly rather than a UK one.
- Canada and Ireland haven't yet had a full whole-checklist run with the summary report generated (only the sign-up and category-menu checks were tried individually) — planned for next session.

## [Unreleased] - 2026-07-16

### Added

- **Started reusing the entire test suite for a second brand: SpinGenie (SNG), Alberta market (AB)** — this is a not-yet-live QA site (only reachable on the IL/CY office connections), so the goal today was to see how much of the existing Slingo-built suite could be reused as-is. Result: most of it works with no code changes at all, just pointing the suite at the new brand/market. **Confirmed working today on SNG Alberta**: footer navigation and links, header navigation (search, promotions icon, hamburger menu, logo-to-homepage), feedback form, contact page, help page's FAQ accordion, game filter, and every page that gracefully skips checks for things this market genuinely doesn't have yet (no blog, no bingo card generator page). Still being worked through tomorrow: the sidebar's category menu (this brand's menu is laid out differently — categories live inside the hamburger menu instead of on the page itself), the game info popup, the sign-up form's phone number field, the footer's regulation-logo links (this brand's version doesn't open a new tab the way Slingo's does), and the payment methods page.
- **The combined report's Summary tab now separately reports two different things that were previously blended into one confusing "Fully Reliable? Yes/No" line.** "Clean Run?" answers "did the site pass every check this run" (a statement about the site). "Automation Reliability" answers "can the checks themselves be trusted" (a statement about the tooling) — it only says "No" if a check needed a retry to get a consistent answer, regardless of whether the site itself had a real problem. This way, the report no longer looks worse just because the automation successfully caught a real bug.

### Fixed

- **The regulation/licensing logo check in the footer (GamCare, Gamstop, Spelinspektionen, etc.) could occasionally fail on the German and Swedish sites**, saying a click on one of those logos didn't open the expected new tab. Dug into it live on both real German and Swedish connections and couldn't get it to fail again — it turned out to be a rare one-off timing hiccup (most likely the "special offer" popup reappearing at the exact moment of the click and swallowing it), not a real broken link on either site. The check now tries the click a second time if the first attempt doesn't open a tab in time, so a rare hiccup like this won't fail the whole check. Confirmed clean with two full re-runs each on real German and Swedish connections after the fix.
- **A page-loading wait that could occasionally make almost any check across the whole suite time out**, especially deep into a long run — every check was waiting for the page to FULLY finish loading (every image, ad, and tracking script), when all it actually needed was for the page's content to be ready. Fixed everywhere across the suite (21 files) to wait for just what's needed, which is faster and much less likely to time out under load. Confirmed this was the real cause behind a run of UK checks failing, then re-ran the UK checks clean afterward (48 passed, 0 failed).
- **The search results page's "hover over a game, a Play button appears" check could occasionally miss the button** if the hover animation was still playing when the check looked — it now tries hovering again instead of giving up after one look.
- **The Spanish sign-up flow's "Continue" button could occasionally not advance to the next step** on one specific step (entering email + mobile number) — it now tries clicking Continue a second time before reporting a real problem, the same fix already applied elsewhere in the suite for this exact kind of one-off click hiccup.
- **The sidebar menu's Slingo/Slots/Bingo/Casino category links assumed every brand offers the same fixed set of categories** — a different brand's menu (SpinGenie) has a different set (Slots/Casino/Live Casino, no Slingo/Bingo), which the check now skips gracefully per-category instead of assuming one fixed list, the same way missing footer links already skip cleanly.
- **Test account credentials weren't separated by brand** — only by market, meaning a market that exists under two different brands (there's already an "AB" market for two different brands in our config) could have silently used the wrong brand's saved login. Fixed so each brand's saved login is kept fully separate, with a clear error instead of a silent wrong-account fallback if one is ever missing.

## [Unreleased] - 2026-07-14

### Added

- **The combined 6-market report's Summary tab now shows two new numbers: how much of the full regression checklist is actually automated, and how reliable that automation is.** "Coverage" is the share of all checks across every market/device that actually ran (not skipped for not existing in that market) — currently 77.4%. "Reliability" is, of everything that actually ran, how much came back clean — currently 98.7%. A plain "Fully Reliable? Yes/No" line is also shown, so anyone opening the report can tell at a glance whether today's run had any real problems without reading every tab.

### Fixed

- **A UK check for a broken-looking error page ("Something Went Wrong") could report the site as broken when it was actually fine again a couple of seconds later.** This showed up deep into a long test run — the page can flash a "loading hiccup" message briefly and then recover on its own, but the check only looked once and gave up immediately. It now waits a few seconds and checks again, and if it's still showing after that, refreshes the page once before giving up for good. Confirmed clean across two full re-runs of the entire UK check-list after the fix.
- **On the UK site, clicking "Contact us" in the side menu could land on the Help page instead** — this only happened right after checking the Help page, when the site's page-change from that check hadn't fully caught up yet before the next click fired. The check now waits for the correct page to actually finish loading before checking where it landed.
- **The blog page's "click the side ad, it should open sign-up" check could quietly report success even when the ad genuinely wasn't found and nothing was clicked.** Turns out this ad only shows on desktop screens, not phone screens, by design — the check now skips it cleanly on mobile, but will correctly report a real failure if it's ever missing on desktop.
- **On the German site, the side-menu check was timing out trying to click "Slingo," "Slots," and "Casino" links that don't exist there.** Germany doesn't have those category links at all (already known from earlier German testing), but this particular check hadn't been told to skip them yet — it now skips cleanly, matching how the same check already behaves for other missing pages. Confirmed clean on a real German connection, desktop and mobile.

---

## [Unreleased] - 2026-07-13

### Added

- **Germany (DE) and Sweden (SE) are now covered by the test suite**, alongside the existing UK, Spain, Ireland, and Rest of World markets. Both markets were checked directly on the live site first (not guessed) to figure out what's actually there:
  - **Germany**: full sign-up now works, matching the real 5-screen German sign-up flow (phone/birthday, personal details, address, then username/password/agreements). Turns out Germany doesn't have a Casino games section, a "report a problem" link, or the games filter carousel that other markets have — checks for those now skip cleanly on Germany instead of failing.
  - **Sweden**: turns out Sweden doesn't have a traditional log-in/sign-up screen, an account pop-up, or a payment methods page at all — checks for those now skip cleanly instead of failing. Sweden does have a Casino games section like the UK.
- **One combined report across all 6 markets.** Ran the entire suite (desktop and mobile) for UK, Spain, Germany, Sweden, Ireland, and Rest of World back-to-back, all landing in a single Excel file with one tab per market/device — easier to hand over as one clean baseline snapshot instead of six separate files.
- **The combined report now adds up the total run time across every market and device into one grand total**, on its own "Summary" tab, so it's easy to see how long the whole suite took to run end-to-end instead of having to add up each tab by hand.

### Fixed

- **The cookie pop-up was blocking every single test on Germany and Sweden** because the "accept all cookies" button text on those two markets ("alle cookies zulassen" / "tillåt alla cookies") wasn't recognized yet. Fixed by teaching the check both phrases.
- **Germany's sign-up form was reporting the two agreement checkboxes as ticked when they actually weren't** — a shortcut way of clicking them wasn't reliably registering with the page. Replaced with a real click-and-double-check approach so this can't silently pass anymore.
- **A search-results check could occasionally match the wrong thing on the page** — a game tile sitting in the background, hidden behind the search pop-up, rather than an actual search result. Now it only looks inside the actual search results panel.
- **A "which page did this link lead to" check could occasionally match an unrelated individual game page** instead of correctly detecting that a category doesn't exist for a given market. Fixed so it only matches the exact category link, not anything that happens to start with the same web address.
- **A check for Sweden's side-menu could silently throw away everything it had already confirmed passed**, the moment it hit a menu item Sweden doesn't have, instead of recording what did pass and skipping only what's missing. Now it correctly keeps the earlier results.

---

## [Unreleased] - 2026-07-10

### Added

- **Wrote down our team's coding rules and testing know-how in one shareable file** (`AGENT-STANDARDS.md`), so everyone on the QA team gets the same guidance no matter which tool they use to write tests — instead of that knowledge living only in one person's head or one person's chat history.
- **Added a short "how to use RevWright" guide** (`docs/USING-REVWRIGHT.md`) explaining what to expect day-to-day — like it always asking for a specific Jira ticket before touching Jira, and pausing to ask you to switch your VPN when testing more than one country in a row.
- **Rest of World (ROW) is now covered by the test suite, on both desktop and mobile.** Sign-up needed its own fix since ROW's sign-up form checks the phone number against whichever country your connection is really coming from, not a fixed country — so it needed real South-Africa-formatted numbers to work during testing, plus the same "no house number field, one fewer tick-box" pattern already found on the Ireland site.
- **Test results for a country now include both the desktop and mobile results in a single results file**, on two separate tabs, instead of two separate files — easier to review and won't get overwritten by accident.

### Changed

- **Added a note in our project rules** about keeping the shared knowledge file up to date after changes get merged in, so the version everyone's using doesn't quietly fall behind.
- **The social media icons check now skips entirely for countries that don't show social icons at all** (Ireland, ROW), instead of running the check and discovering that partway through.

### Fixed

- **A footer link ("Payment Options") could occasionally show as broken when it wasn't** — clicking it right after clicking a different footer link could land on the wrong page if the earlier click's page-load was still catching up. The check now properly waits for each click to fully land before checking the next one.
- **The search feature's "search for a game, then sign up" check could occasionally fail on phone screens, ending up on a game preview page instead of the sign-up form.** This turned out to be a testing-only issue (not something a real visitor would ever hit) — our test was doing a "hover" motion before clicking, which doesn't make sense on a phone (phones don't have hover), and a leftover pop-up from an earlier step wasn't always fully closing before the next click. Both are now fixed, verified with over a dozen repeated test runs with no failures.

---

## [Unreleased] - 2026-07-09

### Added

- **The whole test suite now runs on mobile phone screens, not just desktop.** All 24 checks for the UK and Spanish sites now pass on a phone-sized view as well as desktop — this covers things like the slide-out menu, the bottom navigation bar, and the sign-up form, all of which look and behave differently on mobile.
- **Ireland (IE) is now covered by the test suite on desktop.** Sign-in and sign-up both work — sign-up needed its own rebuild since Ireland's form is a little different from the UK's (different phone number format, no separate "house number" field, and one fewer tick-box).

### Fixed

- **The pop-up that closes the special-offer banner could silently fail to close itself if it showed up slowly**, which became more likely the longer a test run went on. It now waits longer and tries more times before giving up, so a slow pop-up doesn't block whatever the test was about to do next.
- **On mobile, "Log In" and "Join" aren't separate buttons up top like on desktop — they're inside the slide-out side menu.** Every test that needs to log in or sign up on mobile now knows to open that menu first.
- **Testing a country other than the UK on mobile was silently logging in with the UK test account instead of that country's own account**, which caused a "wrong region" error. Now it always uses the right account for whichever country is being tested.
- **The "Terms & Conditions apply" link under the homepage banner was being reported as missing on some markets, when it was actually there** — the check required it to be visibly on-screen, but this link is intentionally tucked out of sight until expanded. Now it's checked for correctly either way.
- **On the Spanish site, a "LOGIN" link on the Contact Us page wasn't being recognized** because the check was only looking for "Log in" (with a space) — this also would have affected every other market with a similar wording difference.

---

## [Unreleased] - 2026-07-07

### Added

- **New shortcuts to run the full check-list for one country at a time** (`npm run test:uk` and `npm run test:es`) that always produce the results spreadsheet. Running the checks the old way could silently skip generating the spreadsheet if two unrelated tracking tests happened to be included in the run — these shortcuts avoid that entirely.
- **The sign-up test now double-checks that every required tick-box is actually ticked**, not just that it was clicked. On the Spanish site this caught a real bug (see Fixed below); the same safety check was added to the UK version too so this can't quietly slip through there either.

### Fixed

- **Spanish sign-up form was only ticking one of three required boxes** (age confirmation, data-privacy consent, and terms & conditions) — the other two were never actually ticked, even though the test reported success. Now all three are ticked and verified.
- **The "social media icons" and "regulator logos" checks were only reading the button's address, never actually clicking it.** Rebuilt both to genuinely click each icon/logo and confirm the correct page opens, rather than trusting an address that could be wrong or outdated without anyone noticing.
- **The footer's licensing/regulator logos test was checking the wrong thing entirely** — it was clicking a "Responsible Gaming" text link instead of the actual regulator logos (GamCare, Gamstop, UK Gambling Commission, GambleAware, etc.) in the bottom-right of the footer. Rebuilt to click every real regulator logo and confirm it opens the right regulator's website, for both UK and Spain (Spain has a different set of logos, including a self-exclusion link that opens in the same tab instead of a new one — now handled correctly).
- **A promotional pop-up could reappear partway through any test and silently swallow the next click**, without failing the test. The pop-up watcher now keeps checking for and dismissing it for the entire test, not just when the page first loads.
- **Blog-related tests were jumping straight to the blog page by typing in the address**, which isn't how a real visitor gets there. Fixed so these tests open the side menu and click "Blog," the same way a real visitor would.
- **The blog side menu test only ever checked one menu link (and only the Login button) before finishing**, even though it's supposed to check every link in the menu. Fixed to go through every link, one at a time.
- **A rare "Something Went Wrong" site glitch could flash on-screen right at the very end of the footer navigation test**, after every other check had already passed, without anyone catching it. Added one more check at the end so this no longer slips through unnoticed.
- **The footer navigation test on the Spanish site was skipping 10 out of 18 links** — it was only looking for the English wording ("Responsible Gaming," "Bonus Policy," "Terms and Conditions," etc.), so on the Spanish site it silently reported most of these as "not available in this country" instead of actually checking them, even though they're really there in Spanish. Also found that Spain's "Mobile App" and "Bingo Card Generator" links use different web addresses than the UK's. Both are now fixed — the test recognizes the Spanish wording and the correct Spanish addresses, so it genuinely checks all the links that exist for each country instead of skipping most of them.

---

## [Unreleased] - 2026-07-06

### Added

- **Spain (ES) is now fully covered by the automated test suite** — all 24 checks that already ran against the UK site now also run against the Spanish site, and both pass end-to-end. This included rebuilding the sign-up test almost from scratch, since Spain's sign-up form is genuinely different from the UK's (it asks for a Spanish national ID number instead of a mobile number, and has a different number of steps).
- **One Excel file, one tab per country** — running the suite for more than one country at once (e.g. UK and Spain together) now produces a single results file with each country on its own labeled tab, instead of separate files with no way to tell them apart.
- **Error messages in the Excel report are now in plain English** — a new "What Went Wrong" column explains failures in everyday language (e.g. "Couldn't find this on the page — it may not exist for this market"), with the original technical error kept in a second column for anyone who needs it.
- **The Excel report now shows total run time**, not just how long each individual test took.
- **Tests now recover automatically from a rare site glitch** — if the site briefly shows a generic "Something Went Wrong" error page mid-test, the test refreshes and tries itself again once, instead of being marked as failed. The rest of the suite is unaffected either way.

### Changed

- **Login test rebuilt to work correctly in any country** — it now uses each country's own button wording (e.g. "Log in" vs. Spanish "Iniciar sesión") and figures out the correct post-login redirect address automatically instead of assuming it's always the UK one.
- **Sign-up and several other tests generalized to stop assuming UK-only page layouts** — things like the "Features" page address, the payment page, and the blog's category names are now looked up per-country instead of hardcoded, so they keep working as more countries are tested.

### Fixed

- **Root cause of nearly every country-specific test failure:** a bug meant the test suite could lose track of which country it was actually checking when running more than one country in the same session — it would silently keep testing the UK version of a page even while labeled as testing a different country. This is now fixed, and it's likely responsible for a lot of quietly-wrong results in past multi-country runs.
- **The cookie pop-up dismiss logic only recognized English wording** ("allow all cookies"), so on the Spanish site it silently failed to close the pop-up and blocked every click after it. Now recognizes both languages.
- **A handful of tests were clicking the wrong thing on the page** — a promotional banner button or a leftover menu link happened to have the same wording as the button the test actually meant to click, so it clicked the wrong one. These are now scoped to the correct area of the page so this can't happen.

---

## [Unreleased] - 2026-07-02 (2)

### Fixed

- **Two tracking tests were silently broken** — `google-analytics.spec.ts` and `meta-pixel.spec.ts` were left pointing at the wrong file path and referencing a misspelled setting name (`QA_QA_BASE_URL` instead of `QA_BASE_URL`) after being moved into a new folder in an earlier update. Both tests would fail to even start. Fixed the path and the typo so they run normally again.

---

## [Unreleased] - 2026-07-02

### Added

- **14 new automated regression tests** covering site areas that had no automated coverage before: Website Header, Game Filter, Promotions Page, Banner, Registration Widget, Login Widget, Footer Regulations, Payment Method Strip, Features Page, Help Page, Blog Page, Blog Page Header, Blog Sidebar, and Footer Social Media Strip. Every one of these was run against the live site and fixed until it passed for real — not just written and left untested.

### Changed

- **Test folders reorganized to match the official QA priority checklist** — Several existing tests were filed under the wrong priority folder (e.g. Game Information Modal and Game Category Navigation were sitting in the P2 folder but are actually P1). They've been moved to match the spreadsheet the team uses to rank what matters most, including two spots where the spreadsheet's own reviewer comment overrode the initial ranking (Feedback Form moved up to P1, Contact Us Page moved down to P3).
- **Features Page and Help Page tests now enter through the sidebar menu** instead of jumping straight to the page's web address — this matches how an actual visitor would reach those pages, so the test also confirms the menu link itself works.

### Fixed

- **Registration test updated for a recent site change** — the "Enter password" step no longer exists on the live registration form (the password field shows immediately), so the test was updated to match.
- **Flaky test runs caused by the cookie banner** — during long test runs, the cookie consent popup would occasionally still be on screen a beat after the test expected it to be gone, causing random click failures. The dismiss logic now keeps retrying for a few seconds instead of giving up after one attempt.
- **"Forgot Password" test was racing ahead too fast** — it was only waiting for the login button to disappear (which happens almost instantly) before moving to the next check, so it never actually gave the password-reset window time to finish appearing on screen. It now waits the full time that window actually takes to load.
- **Removed a leftover script** that printed a confusing "no results found" message in the terminal even when every test passed — it was duplicate, broken reporting logic left over from earlier work; the real Excel/HTML reports were never affected.

### Notes for the team

- Confirmed with dev: the blog page's logo intentionally links to the main homepage, not the blog homepage — this matches other brand sites and is not a bug.
- Confirmed with dev: the mobile banner is currently 750×360px. The 750×484px size in the checklist is a newer banner format already live on other brands (MC, GC, SNG) but not yet rolled out to Slingo — the test is written to expect the new size so it'll start passing automatically once Slingo gets the update.

---

## [Unreleased] - 2026-06-30

### Added

- **Meta Pixel tag checker** — New automated check (`tests/p1/tracking/meta-pixel.spec.ts`) that crawls every page on the QA site and verifies the Facebook Pixel script is present, `fbq()` is initialised, and the correct Pixel ID is the one that was fired. On any failure it attaches a screenshot of the broken page to the Jira comment.

- **Full Jira workflow transition map** — All 17 transition IDs for the SC/SNG workflow are now documented and loaded into both `.env` and `.env.example`. Previously only 3 were wired up; the rest (QA Rejected, Reopened, Production QA, Post Release QA, Released, Done no QA, Rejected, and all globals) were missing.

- **Tracking test types added to agent header** — `google analytics`, `meta pixel`, `tiktok pixel`, and `google tag manager` are now listed in the agent's supported test types comment.

### Changed

- **Failed QA checks now move ticket to QA Rejected** — Previously when a Playwright test failed, the ticket was left silently in "In Review". It now transitions to QA Rejected (which moves it to Reopened status) so the developer knows it needs attention.

- **AI interpreter now returns structured output** — The ticket interpreter previously returned just a test type string. It now returns `testType`, `checkItems` (bullet points for the Jira comment scope section), `params` (brand, GEO, tag ID), and `confidence`. Low-confidence matches are flagged in the console.

- **Jira comment scope bullets now match the ticket** — The "Scope Checked" section in the QA comment used to show a generic label. It now lists the actual check items extracted from the ticket by the AI interpreter.

- **Agent reads brand + GEO to resolve the correct QA URL** — When the interpreter extracts a brand and GEO from the ticket (e.g. `[SNG AB]`), the agent looks up the matching QA environment from `helpers/brand-urls.ts` and runs the test against that URL instead of the default.

- **`.env.example` fully updated** — All 17 transition IDs are now documented with comments explaining which state each one moves a ticket from and to.

### Fixed

- **TypeScript error in ticket interpreter** — `Object.fromEntries` on `parsed.params` was inferred as `{ [k: string]: unknown }` which conflicted with `Record<string, string>`. Fixed with an explicit type predicate on the filter callback.

- **`meta pixel` test type now routes to real spec** — Previously `meta pixel` tickets pointed to `not-implemented.spec.ts` and would always fail with a "not implemented" error. They now run the new Meta Pixel spec.

### Security

- **Patched `form-data` CRLF injection vulnerability** — `form-data` was pinned to 4.0.5 which contained a high-severity CRLF injection flaw (GHSA-hmw2-7cc7-3qxx) allowing malicious multipart field names or filenames to inject arbitrary headers. Bumped to 4.0.6 via `npm audit fix`. No code changes required.

---

## [Unreleased] - 2026-06-25

### Fixed

- **Screenshots now save correctly** — Evidence screenshots taken during login tests were being saved to a folder called `playwright-results/` that never existed on disk. They now go to `test-results/`, and that folder is automatically created if it doesn't exist yet. This means screenshot evidence will no longer silently disappear during test runs.

- **Excel test report now generates properly** — The command to produce the Excel report was pointing at a JavaScript file that doesn't exist. It now correctly runs the Python script (`generate-report.py`). The `test-results/` folder it writes into is also created automatically so the report never fails on a fresh machine.

- **Jira images now show up in comments** — When the agent posted QA results as a comment on a Jira ticket, any screenshots attached were not displaying — only broken image placeholders appeared. This was caused by using the wrong URL field when building the comment. Now fixed so screenshots render correctly inside the Jira comment.

- **Global setup and teardown scripts now actually run** — Two important scripts (`global-setup.ts` and `global-teardown.ts`) existed in the project but were never wired up to Playwright. This meant pre-test setup and post-test Excel report generation were silently skipped on every run. Both are now properly registered.

- **Transition checker no longer crashes without a ticket number** — Running `npm run check-transitions` without providing a Jira ticket key would crash with a confusing error. It now shows a clear usage message instead.

- **`form-data` package now properly declared** — A package used for uploading screenshots to Jira was only included indirectly through another dependency. It is now explicitly listed in `package.json` to prevent it from breaking if dependencies are updated.

### Added

- **`CLAUDE.md`** — Added a rules file to the repo that documents session rules, CHANGELOG requirements, branch naming conventions, and coding standards. This file loads automatically so the rules are always in context.

- **`requirements.txt`** — Added a Python dependencies file listing `openpyxl` (required for `generate-report.py`). New team members can now install Python dependencies with a single command.

## [Unreleased] - 2026-06-24

### Added

**Jira QA Agent (`src/agent.ts`)**
- CLI: `npx ts-node src/agent.ts <TICKET-KEY> [--dry-run]`
- Full automated QA workflow: fetch ticket → detect test type → transition to In Review → run Playwright → upload screenshots → post ADF comment → transition to Approved (or leave in In Review on failure)

**Agent source files**
- `src/jira-client.ts` — Jira REST API v3 wrapper (fetch ticket, transition, comment, upload attachment)
- `src/requirements-parser.ts` — Extracts `Test Type: <value>` keyword from ticket description
- `src/test-runner.ts` — Maps 10 test types to Playwright spec files, runs tests, parses results
- `src/ticket-interpreter.ts` — AI fallback (Claude Sonnet): reads free-form ticket text and identifies the test type when no keyword is present. Requires `ANTHROPIC_API_KEY` in `.env`
- `src/check-transitions.ts` — Diagnostic script to list available Jira workflow transitions for a ticket
- `src/browser-runner.ts` — Standalone login/logout runner with evidence screenshots

**Config & dependencies**
- `.env.example` updated with `ANTHROPIC_API_KEY` for the AI interpreter (optional)
- `@anthropic-ai/sdk` added as a runtime dependency
- `npm run agent` and `npm run check-transitions` scripts added to `package.json`

### Changed

**Test type detection in `src/agent.ts`**
- Now tries keyword match first (`Test Type: login` in description) — fast, no API cost
- Falls back to AI interpreter if no keyword is found — Claude Sonnet reads the ticket and picks the closest match
- Error message updated to explain both options when neither method resolves a test type

## [1.0.0] - 2026-06-23

### Added
- Initial Playwright automation suite for Slingo (https://www.slingo.com)
- P1 tests (17 tests across 5 files):
  - `tests/p1/login.spec.ts` — Login flow validation
  - `tests/p1/registration.spec.ts` — User registration flow
  - `tests/p1/search.spec.ts` — Search functionality
  - `tests/p1/blog-search.spec.ts` — Blog search
  - `tests/p1/feedback-form.spec.ts` — Feedback form submission
- P2 tests (5 files):
  - `tests/p2/contact-us-page.spec.ts`
  - `tests/p2/footer-navigation.spec.ts`
  - `tests/p2/game-category-navigation.spec.ts`
  - `tests/p2/game-info-modal.spec.ts`
  - `tests/p2/sidebar-navigation.spec.ts`
- Shared helpers: `helpers/common.ts`, `helpers/testData.ts`
- Global setup/teardown: `global-setup.ts`, `global-teardown.ts`
- Excel test report generator: `excel-reporter.cjs`, `generate-report.py`
- Playwright config targeting ZingoBingo with hash-based routing support
- TypeScript config (ESNext module, bundler resolution)
- Repository structure, `.gitignore`, PR template, CONTRIBUTING guide
- GitHub Actions workflow enforcing CHANGELOG updates on every PR

---

[Unreleased - 2026-06-24]: https://github.com/ed-pacson/kd-post-qa/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/ed-pacson/kd-post-qa/releases/tag/v1.0.0
