// A pinned run (a release baseline) in the OneDrive results folder:
// Data/<BRAND>/<date>/<GEO>/keep.txt, whose first line is its label, e.g.
// "GC 2.9 release baseline". The retention clean-up never touches a pinned run.
//
// keep.txt is the name to use: the results page reads OneDrive through the
// Microsoft 365 connector, which will not serve a file with no extension, so it
// cannot see ".keep" (Cowork, PLAN.md 2026-12-08). ".keep" is still honoured
// for any run pinned the old way. Uploads also copy the label into the run's
// report.json as "pin", so the page shows the pin without an extra fetch.

const fs = require('fs');
const path = require('path');

const PIN_FILES = ['keep.txt', '.keep'];

/** @returns {{ file: string, label: string } | null} */
function readPin(runDir) {
  for (const name of PIN_FILES) {
    const p = path.join(runDir, name);
    if (!fs.existsSync(p)) continue;
    const label = fs.readFileSync(p, 'utf8').split(/\r?\n/).map(l => l.trim()).find(Boolean) ?? '';
    return { file: name, label };
  }
  return null;
}

module.exports = { PIN_FILES, readPin };
