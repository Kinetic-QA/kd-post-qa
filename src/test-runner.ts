import { spawn, spawnSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { localTimeToken, localDateToken } = require('../helpers/run-token.cjs') as { localTimeToken: (d?: Date) => string; localDateToken: (d?: Date) => string };

export interface TestRunResult {
  success: boolean;
  testType: string;
  testFile: string;
  durationMs: number;
  passed: number;
  failed: number;
  skipped: number;
  errors: string[];
  screenshotPaths: string[];
  videoPaths: string[];
}

export const TEST_MAP: Record<string, string> = {
  'login':                    'tests/p1/login.spec.ts',
  'registration':             'tests/p1/registration.spec.ts',
  'search':                   'tests/p1/search.spec.ts',
  'game category navigation': 'tests/p1/game-category-navigation.spec.ts',
  'game info modal':          'tests/p1/game-info-modal.spec.ts',
  'feedback form':            'tests/p1/feedback-form.spec.ts',
  'website header':           'tests/p1/website-header.spec.ts',
  'game filter':              'tests/p1/game-filter.spec.ts',
  'sidebar navigation':       'tests/p2/sidebar-navigation.spec.ts',
  'promotions page':          'tests/p2/promotions-page.spec.ts',
  'banner':                   'tests/p2/banner.spec.ts',
  'registration widget':      'tests/p2/registration-widget.spec.ts',
  'login widget':             'tests/p2/login-widget.spec.ts',
  'footer regulations':       'tests/p2/footer-regulations.spec.ts',
  'contact us':               'tests/p3/contact-us-page.spec.ts',
  'footer navigation':        'tests/p3/footer-navigation.spec.ts',
  'blog search':              'tests/p3/blog-search.spec.ts',
  'payment method strip':     'tests/p3/payment-method-strip.spec.ts',
  'features page':            'tests/p3/features-page.spec.ts',
  'help page':                'tests/p3/help-page.spec.ts',
  'blog page':                'tests/p3/blog-page.spec.ts',
  'blog page header':         'tests/p3/blog-page-header.spec.ts',
  'blog sidebar':             'tests/p3/blog-sidebar.spec.ts',
  'footer social media strip': 'tests/p3/footer-social-media-strip.spec.ts',
  // Tracking tag checkers
  'google analytics':         'tests/tracking/google-analytics.spec.ts',
  'meta pixel':               'tests/tracking/meta-pixel.spec.ts',
  'tiktok pixel':             'tests/tracking/not-implemented.spec.ts',
  'google tag manager':       'tests/tracking/not-implemented.spec.ts',
};

export const SUPPORTED_TEST_TYPES = Object.keys(TEST_MAP);

export function resolveTestFile(testType: string): string | undefined {
  return TEST_MAP[testType.toLowerCase().trim()];
}

function walkSuites(
  suites: any[],
  out: { passed: number; failed: number; skipped: number; errors: string[]; screenshotPaths: string[]; videoPaths: string[] },
) {
  for (const suite of suites || []) {
    for (const spec of suite.specs || []) {
      for (const t of spec.tests || []) {
        for (const r of t.results || []) {
          if (r.status === 'passed') out.passed++;
          else if (r.status === 'skipped') out.skipped++;
          else out.failed++;

          for (const err of r.errors || []) {
            const msg = (err.message ?? err.value ?? '')
              .toString()
              .replace(/\x1B\[[0-9;]*m/g, '') // strip ANSI colour codes
              .replace(/\n/g, ' ')
              .substring(0, 400);
            if (msg) out.errors.push(msg);
          }

          for (const att of r.attachments || []) {
            if (att.contentType?.startsWith('image/') && att.path && fs.existsSync(att.path)) {
              out.screenshotPaths.push(att.path);
            } else if (att.contentType?.startsWith('video/') && att.path && fs.existsSync(att.path)) {
              out.videoPaths.push(att.path);
            }
          }
        }
      }
    }
    walkSuites(suite.suites || [], out);
  }
}

export function runPlaywrightTest(testType: string, testFile: string): TestRunResult {
  // Must match playwright.config.ts's reportRoot/outputDir formula
  // (`Test Reports/<BRAND>/<GEO>/<YYYY-MM-DD>/test-results`, or
  // `Test Reports/<BRAND>/_combined-<GEOs>/<YYYY-MM-DD>/test-results` for
  // multi-GEO) — it namespaces results.json by brand+GEO+date so a later run
  // for a different GEO (or a later day) doesn't wipe this one's results
  // before we've read them.
  const brand = process.env.TEST_BRAND ?? 'SC';
  const geos = process.env.TEST_GEOS
    ?.split(',').map(g => g.trim()).filter(Boolean) ?? [process.env.TEST_GEO ?? 'UK'];
  const dateStr = localDateToken();
  const reportRoot = geos.length === 1
    ? path.join('Test Reports', brand, geos[0], dateStr)
    : path.join('Test Reports', brand, `_combined-${geos.join('-')}`, dateStr);
  // playwright.config.ts writes results.json (and every screenshot/video) under
  // `run-<PW_RUN_TOKEN>/test-results`, so this run's own token is chosen here
  // and handed to the spawned process — otherwise the config picks one this
  // side can never know, results.json is never found, and the comment goes out
  // with no screenshots, videos or error details.
  const runToken = localTimeToken();
  const runDir = path.join(process.cwd(), reportRoot, `run-${runToken}`, 'test-results');
  const resultsPath = path.join(runDir, 'results.json');

  if (fs.existsSync(resultsPath)) fs.unlinkSync(resultsPath);
  fs.mkdirSync(runDir, { recursive: true });

  const start = Date.now();

  const proc = spawnSync('npx', ['playwright', 'test', testFile], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PW_RUN_TOKEN: runToken,
      CI: 'true', // suppresses HTML report auto-open on failure
    },
    timeout: 300_000,
    encoding: 'utf-8',
    shell: true,
  });

  const durationMs = Date.now() - start;
  const success = proc.status === 0;

  const out = {
    passed: 0,
    failed: 0,
    skipped: 0,
    errors: [] as string[],
    screenshotPaths: [] as string[],
    videoPaths: [] as string[],
  };

  if (fs.existsSync(resultsPath)) {
    try {
      const data = JSON.parse(fs.readFileSync(resultsPath, 'utf-8'));
      walkSuites(data.suites || [], out);
    } catch { /* malformed results.json — use fallback */ }
  }

  // Fallback if results.json was not written (e.g. playwright crashed before writing)
  if (out.passed === 0 && out.failed === 0 && out.skipped === 0) {
    if (success) {
      out.passed = 1;
    } else {
      out.failed = 1;
      const stderr = (proc.stderr ?? '').substring(0, 400).trim();
      if (stderr) out.errors.push(stderr);
    }
  }

  return { success, testType, testFile, durationMs, ...out };
}

// Same run as runPlaywrightTest, but without blocking the server: the JIRA
// Checker page polls for progress while a check runs, and a blocking spawn
// would freeze every other request (including that progress poll) for up to
// five minutes. runPlaywrightTest itself is left exactly as it was — the CLI
// agent still uses it.
export function runPlaywrightTestAsync(
  testType: string,
  testFile: string,
  onProgress?: (text: string) => void,
): Promise<TestRunResult> {
  const brand = process.env.TEST_BRAND ?? 'SC';
  const geos = process.env.TEST_GEOS
    ?.split(',').map(g => g.trim()).filter(Boolean) ?? [process.env.TEST_GEO ?? 'UK'];
  const dateStr = localDateToken();
  const reportRoot = geos.length === 1
    ? path.join('Test Reports', brand, geos[0], dateStr)
    : path.join('Test Reports', brand, `_combined-${geos.join('-')}`, dateStr);
  const runToken = localTimeToken();
  const runDir = path.join(process.cwd(), reportRoot, `run-${runToken}`, 'test-results');
  const resultsPath = path.join(runDir, 'results.json');

  if (fs.existsSync(resultsPath)) fs.unlinkSync(resultsPath);
  fs.mkdirSync(runDir, { recursive: true });

  const start = Date.now();
  return new Promise<TestRunResult>(resolve => {
    let stderr = '';
    let settled = false;
    const proc = spawn('npx', ['playwright', 'test', testFile], {
      cwd: process.cwd(),
      env: { ...process.env, PW_RUN_TOKEN: runToken, CI: 'true' },
      shell: true,
    });
    const timer = setTimeout(() => { if (!settled) proc.kill(); }, 300_000);
    proc.stdout?.on('data', (chunk: Buffer) => {
      const line = chunk.toString().split('\n').map(l => l.trim()).filter(Boolean).pop();
      if (line && onProgress) onProgress(line.replace(/\x1B\[[0-9;]*m/g, '').slice(0, 160));
    });
    proc.stderr?.on('data', (chunk: Buffer) => { stderr += chunk.toString(); });
    const finish = (status: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const success = status === 0;
      const out = { passed: 0, failed: 0, skipped: 0, errors: [] as string[], screenshotPaths: [] as string[], videoPaths: [] as string[] };
      if (fs.existsSync(resultsPath)) {
        try { walkSuites(JSON.parse(fs.readFileSync(resultsPath, 'utf-8')).suites || [], out); } catch { /* malformed results.json — use fallback */ }
      }
      if (out.passed === 0 && out.failed === 0 && out.skipped === 0) {
        if (success) out.passed = 1;
        else {
          out.failed = 1;
          const msg = stderr.substring(0, 400).trim();
          if (msg) out.errors.push(msg);
        }
      }
      resolve({ success, testType, testFile, durationMs: Date.now() - start, ...out });
    };
    proc.on('error', err => { stderr += String(err); finish(1); });
    proc.on('close', code => finish(code));
  });
}
