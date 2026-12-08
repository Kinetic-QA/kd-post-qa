/**
 * Unit tests for the VPN/GEO check on the JIRA Checker's start checks: the GEO on
 * the ticket compared with where the connection appears to be. Pure logic — the
 * location lookup itself is not called.
 * Run with: npx playwright test -c gui/tests/playwright.config.ts vpn-check
 */
import { test, expect } from '@playwright/test';
import { vpnVerdict } from '../jira-checker-support';

const at = (country: string, region = '', city = '') => ({ country, region, city });

test.describe('VPN / GEO check', () => {
  test('a matching country is confirmed (UK is GB)', () => {
    expect(vpnVerdict('UK', at('GB', 'England', 'London')).status).toBe('confirmed');
    expect(vpnVerdict('IE', at('IE', 'Leinster', 'Dublin')).status).toBe('confirmed');
    expect(vpnVerdict('ES', at('ES')).status).toBe('confirmed');
  });

  test('the wrong country is a mismatch that says what was found and what is needed', () => {
    const v = vpnVerdict('UK', at('DE', 'Hesse', 'Frankfurt'));
    expect(v.status).toBe('mismatch');
    expect(v.message).toContain('Germany');
    expect(v.message).toContain('United Kingdom');
  });

  test('Alberta needs Canada AND the Alberta region; another Canadian region asks for confirmation', () => {
    expect(vpnVerdict('AB', at('CA', 'Alberta', 'Calgary')).status).toBe('confirmed');
    const v = vpnVerdict('AB', at('CA', 'British Columbia', 'Vancouver'));
    expect(v.status).toBe('needs-confirmation');
    expect(v.message).toContain('Vancouver');
    expect(vpnVerdict('AB', at('US', 'Washington')).status).toBe('mismatch');
    expect(vpnVerdict('ON', at('CA', 'Ontario', 'Toronto')).status).toBe('confirmed');
  });

  test('a GEO that is not one country (COM, ROW) can only be confirmed by hand', () => {
    for (const g of ['COM', 'ROW']) {
      const v = vpnVerdict(g, at('GB', 'England', 'London'));
      expect(v.status, g).toBe('needs-confirmation');
      expect(v.message).toContain('United Kingdom');
    }
  });

  test('a failed lookup, or an unreadable GEO, asks for confirmation instead of failing', () => {
    expect(vpnVerdict('UK', null).status).toBe('needs-confirmation');
    expect(vpnVerdict('', at('GB')).status).toBe('needs-confirmation');
    expect(vpnVerdict('Alberta', at('CA')).status).toBe('needs-confirmation');
  });

  test('any two-letter country code works without a table entry', () => {
    expect(vpnVerdict('DK', at('DK', 'Capital Region', 'Copenhagen')).status).toBe('confirmed');
    expect(vpnVerdict('FI', at('SE')).status).toBe('mismatch');
  });
});
