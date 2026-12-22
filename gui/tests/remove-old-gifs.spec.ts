/**
 * Unit tests for the one-off GIF clean-up. Works on a fake Data/ folder in the
 * temp folder — never touches OneDrive.
 * Run with: npx playwright test -c gui/tests/playwright.config.ts remove-old-gifs
 */
import { test, expect } from '@playwright/test';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { planGifs, removeGifs } = require('../../scripts/remove-old-gifs.cjs');

test('removes only GIFs that have a real WebP twin, and stops naming them', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gif-test-'));
  try {
    const dir = path.join(root, 'SC', '2026-11-23', 'ES');
    fs.mkdirSync(dir, { recursive: true });
    const files: Record<string, string> = { 'a.gif': 'x', 'a.webp': 'x', 'a.webm': 'x', 'b.gif': 'x', 'c.gif': 'x', 'c.webp': '' };
    for (const [n, body] of Object.entries(files)) fs.writeFileSync(path.join(dir, n), body);
    const tests = [
      { id: 'A', gif: 'a.gif', anim: 'a.webp', video: 'a.webm' }, // twin: goes
      { id: 'B', gif: 'b.gif' },                                  // GIF only: stays
      { id: 'C', gif: 'c.gif', anim: 'c.webp' },                  // empty WebP: stays
    ];
    fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify({ specs: [{ file: 's', tests }] }));
    const day = path.join(root, 'SC', '2026-11-23', 'report.json');
    fs.writeFileSync(day, JSON.stringify({ specs: [{ file: 's', tests: [{ id: 'A', gif: 'ES/a.gif', anim: 'ES/a.webp' }, { id: 'B', gif: 'ES/b.gif' }] }] }));

    const plan = planGifs(root);
    expect(plan).toHaveLength(1);
    expect(plan[0].gifs.map((g: { name: string }) => g.name)).toEqual(['a.gif']);
    expect(fs.existsSync(path.join(dir, 'a.gif'))).toBe(true); // planning deletes nothing

    expect(removeGifs(plan).files).toBe(1);
    expect(fs.readdirSync(dir).sort()).toEqual(['a.webm', 'a.webp', 'b.gif', 'c.gif', 'c.webp', 'report.json']);
    const rows = (p: string) => JSON.parse(fs.readFileSync(p, 'utf8')).specs[0].tests;
    expect(rows(path.join(dir, 'report.json'))).toEqual([{ id: 'A', anim: 'a.webp', video: 'a.webm' }, tests[1], tests[2]]);
    expect(rows(day)).toEqual([{ id: 'A', anim: 'ES/a.webp' }, { id: 'B', gif: 'ES/b.gif' }]);
    expect(planGifs(root)).toEqual([]);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
