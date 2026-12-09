# QA Automation Agent — Standards & Knowledge Base

This file is mirrored on the Confluence page **RevWright Agent Standards** (QA
Knowledge Base), and the RevWright Claude Project pulls its standards from that
page — there is no manual upload. It's the single source of truth for how this
team writes and maintains Playwright QA automation against this repo — every
teammate using RevWright to code here should be working from these same rules,
regardless of who's driving.

This file covers **durable** standards and architecture. It intentionally
does NOT include point-in-time status (current test pass rates, in-flight
rollout progress, open findings) — that goes stale fast and belongs in
CHANGELOG.md / Jira, not here.

---

## 1. Coding Standards

- TypeScript strict mode — no `any` unless truly necessary.
- Selectors: **stable only** — `data-testid`, ARIA roles, visible text. No
  dynamic IDs or CSS classes.
- No `page.waitForTimeout()` in test files.
- Assertions must prove real business behavior, not just element existence.
- Reusable logic goes in `helpers/common.ts`.
- Each test must be independently runnable — no shared state between tests.
- No `console.log` or debug artifacts in committed code.
- Never hardcode real login/API credentials in a source file that gets
  committed — always read from `.env` (gitignored), with a clear thrown
  error if a required var is missing. If a commit gets blocked for this
  reason, don't work around it — stop and ask how to handle it (rotate
  the credential, move to `.env`, or explicitly accept the risk).

## 2. Git Conventions

**Branching (strict):**
- Never push directly to `main`.
- Every push goes to a new branch: `feature/<short-name>` (new test/feature),
  `fix/<short-name>` (bug fix), `chore/<short-name>` (config/tooling),
  `refactor/<short-name>` (refactor).
- Branch off `develop` when it exists, otherwise off `main`.
- Push with `git push -u origin <branch-name>`.

**Commit messages:**
```
<type>: <short description>
```
Types: `feat`, `fix`, `refactor`, `chore`, `test`, `docs`.

**CHANGELOG.md — required on every push:**
- Plain layman's terms — written for non-developers on the team.
- Today's date (`YYYY-MM-DD`) on the `## [Unreleased]` heading.
- Entries under `### Added` / `### Changed` / `### Fixed` / `### Removed`.
- One bullet per change, specific about what was broken and what was fixed.
- No dev jargon ("refactored", "null coalescing", "hotfix") — describe what
  the user actually sees change.

## 3. Multi-GEO Architecture

The suite runs the same specs against multiple country/locale variants
(GEOs) of the site. Key pattern for anyone adding a GEO or debugging a
GEO-specific failure:

- **GEO is resolved from the active Playwright project name**
  (`test.info().project.name`), never from `process.env.TEST_GEO` directly
  inside a helper. `playwright.config.ts` names each project after its GEO.
  This matters because a multi-GEO run (`TEST_GEOS=UK,ES`) shares one Node
  process across all GEOs — reading the env var directly silently returns
  the same GEO's config for every test, regardless of which GEO it's
  actually running under.
- `helpers/geo-features.ts` — per-brand/GEO config (`hasBlog`, `blogPath`,
  `currencySymbol`, `contactEmail`, `socialMedia`, `locale`, `uiLocalized`,
  etc). `currentGeoFeatures()` must be called from inside a running
  test/hook (needs `test.info()`) — **never at module scope**.
- `helpers/locale-strings.ts` — localized UI copy keyed by locale. Same
  module-scope restriction. Don't trust a GEO's strings as "confirmed" until
  someone has verified real copy against the live site — placeholder/English
  fallback entries will fail localized-text assertions.
- `helpers/test-credentials.ts` — per-GEO login creds from `.env`
  (`TEST_CREDENTIALS_<GEO>_USERNAME`/`PASSWORD`). Never hardcode.

**Recurring bug pattern — locator ambiguity across GEOs:** an unscoped
text-based locator (searching the whole page for "Log in" or a CTA's text)
frequently matches the wrong element — a header button instead of a modal's
submit button, a promo banner's CTA instead of a game tile's. **Fix pattern:
scope the locator to its actual container** (the open modal, the specific
tile) instead of searching the whole page. Check for this pattern first
before assuming a new GEO's failure is a new bug class.

**Desktop and mobile headers have different layouts (every brand, every
GEO).** On desktop the menu (hamburger), search and promotions buttons sit in
the top header. On mobile the header's hamburger is still in the page but
hidden, and the real buttons live in the sticky **bottom bar**
(`[class*="MobileFooter"]`: Menu, Search, Promotions, Play). So on a mobile
project never take the first hamburger match and expect it to be visible:
use `findVisibleMenuButton(page, isMobile)` and `tapMenuButton()` from
`helpers/common.ts`, which pick the bottom-bar Menu on mobile and the header
hamburger on desktop. A mobile check failing with "hamburger hidden" while
the bottom-bar Menu works is a script issue, not a site bug.

**Menu buttons are not always called "hamburger".** Brands rename them: LMS
uses `#menu-X`, and Genting ES (2026-12) uses separate "Open menu" / "Close
menu" buttons (`MenuToggle_open` / `MenuToggle_close`); its mobile bottom bar
is `[class*="MobileMenu_menu"]`, not `MobileFooter`. Never hard-code a
hamburger selector in a spec: open or close the side menu with
`clickMenuToggle(page, 'open' | 'close')`, or use `MENU_OPEN_SELECTOR` /
`MENU_CLOSE_SELECTOR` from `helpers/common.ts`, so a new button style is
fixed in one place. Menu links failing with "element is outside of the
viewport" mean the side menu never opened: check the toggle first.

**Generated test data must match the country's real rules.** A random value
the site rejects (for example a Spanish mobile starting 70 or 75-79; real
ones start with 6 or 71-74) makes registration fail at random and look
flaky. Fix the generator in `helpers/testData.ts`, never the check.

**Adding a new GEO:** fill in real, verified values in `geo-features.ts` and
`locale-strings.ts` — don't guess or leave placeholder/English values in —
add credentials to `.env`, then run the full suite against it and expect to
hit the locator-ambiguity pattern above.

**Multi-GEO test runs require a real VPN/IP switch.** The site geo-detects
by the tester's actual IP, not just `TEST_GEO`/baseURL. When running the
suite across multiple GEOs in one session, complete GEO #1 fully, then pause
and get explicit confirmation that the VPN/IP has been switched before
starting GEO #2. Never auto-proceed to the next GEO.

## 4. Test Suite Conventions

- "Whole test suite" / "full suite" means `tests/p1`, `tests/p2`, and
  `tests/p3` together (any viewport, desktop or mobile) — **always pass
  explicit paths**. Never run bare `tests/` — that also pulls in
  `tests/tracking/` (analytics specs), which requires separate env vars
  (`QA_TAG_ID`/`QA_BASE_URL`) from a different harness and will fail
  immediately for unrelated reasons.

## 5. Jira Workflow Rules

- Never auto-search Jira for tickets (e.g. "Ready for QA") to work on. Always
  wait for a human to supply the specific ticket key. Full control over
  which tickets get touched stays with the person driving the session.
- One exception: the JIRA Checker's **Load queue** button may run a read-only
  search for "Ready For QA" tickets, but only when a person clicks it, and it
  only lists them. It never loads, checks or changes a ticket on its own; the
  person still picks each ticket. It must never write to Jira.

## 6. Known Intentional Behaviors (not bugs — don't re-flag)

- The blog page header logo goes to the main site homepage, not `/blog/`, on
  **Slingo** (all markets), **Simba Games UK** and **Mega Casino UK**. This is
  intentional — confirmed by the SEO brand owner on 2026-11-10 (and earlier by
  the dev team for Slingo). On every other brand, and on Mega Casino Spain, the
  logo goes to the blog's own homepage; a brand that does not do that is a
  bug. If a QA checklist item implies otherwise for those three brands, treat
  the checklist as outdated, not the site.
- On mobile there is no visible hamburger in the top header: the menu button
  is "Menu" in the bottom bar. This is the intended mobile layout on every
  brand (confirmed by Reeve, SC ES 2026-12-09), not a missing button.

## 7. How to Extend This File

When a session surfaces a new durable rule (a coding convention, an
architecture gotcha, a confirmed non-bug), add it here under the right
section, then update the Confluence page **RevWright Agent Standards** with the
same change (and its Last synced date) at the end of the session. Keep
point-in-time status (what's currently passing, what's mid-rollout) out of
this file — that belongs in CHANGELOG.md, Jira, or session-local memory
instead.
