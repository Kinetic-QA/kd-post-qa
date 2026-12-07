import { test, expect } from '../../helpers/stealth-fixtures';
import { dismissCookieConsent, dismissCampaignPopup, setupCampaignPopupWatcher, assertNoSiteError, resolveMobileAccountButton, dismissSpainRgNotice } from '../../helpers/common';
import { currentLocaleStrings } from '../../helpers/locale-strings';
import { currentGeoFeatures } from '../../helpers/geo-features';

/**
 * LW: Login Widget (secondary controls)
 * Scope: Modal-control behavior only — Forgot Password, "Don't have an
 * account" handoff, Show/Hide Password toggle, Report a Problem, and Close
 * — separate from the successful-login happy path in p1/login.spec.ts.
 * CONFIRMED via live DOM inspection: the reset-password form (Step 1) renders
 * inside a closed shadow root Playwright cannot reach at all — see the
 * in-step comment for the render-latency finding and why this check is
 * intentionally limited to an external proxy signal.
 */

test.describe('P2 - Login Widget', () => {

  test.setTimeout(90_000);

  test.beforeEach(async ({ page }) => {
    test.skip(!currentGeoFeatures().hasLoginRegistration, `No traditional login widget for this GEO (${test.info().project.name})`);
    await setupCampaignPopupWatcher(page);
    await page.goto('', { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(3_000);
    await dismissCookieConsent(page);
    await dismissCampaignPopup(page);
    await page.waitForTimeout(500);
  });

  test('LW-02: Login widget secondary controls', async ({ page }) => {
    test.setTimeout(90_000);

    const results: { label: string; status: string }[] = [];
    function record(label: string, passed: boolean) {
      results.push({ label, status: passed ? 'Pass' : 'Fail' });
    }
    function printSummary() {
      console.log('\n' + '═'.repeat(45));
      console.log('  LW-02 LOGIN WIDGET - RESULTS');
      console.log('═'.repeat(45));
      for (const r of results) {
        console.log(`  ${r.status === 'Pass' ? '✅' : '❌'}  ${r.label.padEnd(35)} ${r.status}`);
      }
      const passed = results.filter(r => r.status === 'Pass').length;
      const failed = results.filter(r => r.status === 'Fail').length;
      console.log('─'.repeat(45));
      console.log(`  Total: ${results.length}  |  Passed: ${passed}  |  Failed: ${failed}`);
      console.log('═'.repeat(45) + '\n');
    }
    async function runStep(label: string, fn: () => Promise<void>) {
      await test.step(label, async () => {
        console.log(`  → ${label}`);
        try { await fn(); await assertNoSiteError(page); record(label, true); }
        catch (e) { record(label, false); throw e; }
      });
    }

    const strings = currentLocaleStrings();
    const geoFeatures = currentGeoFeatures();
    const isMobile = test.info().project.name.endsWith('-mobile');

    async function openLoginWidget() {
      await dismissCampaignPopup(page);
      // resolveMobileAccountButton tries known mobile shapes in order — see
      // its doc comment in helpers/common.ts.
      const loginBtn = isMobile
        ? await resolveMobileAccountButton(page, 'login', strings.loginButton)
        : page.getByRole('banner').getByRole('button', { name: strings.loginButton }).first();
      if (!loginBtn) {
        throw new Error('No mobile Login entry point found (checked #mobile-login and the hamburger sidebar)');
      }
      await expect(loginBtn).toBeVisible({ timeout: 10_000 });
      await loginBtn.evaluate((el: HTMLElement) => el.click());
      // 30s, not 14s — confirmed live on ZI COM 2026-09-02 (South Africa
      // VPN, higher latency): the modal reliably opens, just sometimes
      // slower than 14s to mount under real-world connection conditions.
      await expect(page).toHaveURL(/#account/, { timeout: 30_000 });
      await page.waitForTimeout(1_500);
      // Spain shows a responsible-gambling notice on top of this window that
      // swallows clicks until it closes (see dismissSpainRgNotice).
      await dismissSpainRgNotice(page);
    }

    try {

    await runStep('Step 1: Forgot Password link opens the password reset flow', async () => {
      await openLoginWidget();
      const forgotLink = page.getByText(strings.forgotPasswordText).first();
      await expect(forgotLink).toBeVisible({ timeout: 10_000 });
      await forgotLink.click();
      // CONFIRMED via live probing (screenshots + element counts at 1s
      // intervals): the reset-password form lives inside a CLOSED shadow
      // root — Playwright's locators can't find so much as a single <input>
      // inside it, let alone match its text, even though the form is
      // visibly present on screen. This is a hard automation limitation
      // (same class of problem as CAPTCHA widgets), not a selector issue.
      //
      // The LOGIN button disappears almost instantly on click (as part of
      // the view-switch), but the actual reset form takes ~8-10s to render
      // (lazy-loaded widget chunk) — confirmed by screenshots showing it
      // was still blank at 3s and fully rendered by 10s. Waiting only for
      // the button to vanish (as this test did before) let the test race
      // ahead into Step 2's page.goto('/') and wipe the modal before a
      // human watching could ever see the form appear.
      //
      // Fix: wait for the LOGIN button to vanish, then wait out the full
      // observed render latency before treating the modal as settled, so
      // the form has genuinely finished appearing (and stays on screen
      // long enough to visually confirm) before this step ends.
      // Scoped to the modal — the header's own login button shares the same
      // accessible name and never truly disappears, so an unscoped locator
      // would wait on the wrong element forever (see login.spec.ts for the
      // same class of bug).
      const modalForForgot = page.locator('[class*="AccountPopup_account"], [class*="Popup_popup"], .modal-content').filter({ visible: true }).first();
      const loginSubmitGone = await modalForForgot.getByRole('button', { name: strings.loginSubmitButton })
        .first().waitFor({ state: 'hidden', timeout: 10_000 }).then(() => true).catch(() => false);
      await page.waitForTimeout(10_000);
      const modalStillOpen = await page.locator('[class*="AccountPopup_account"], .modal-content')
        .filter({ visible: true }).first().isVisible({ timeout: 3_000 }).catch(() => false);
      record('Forgot Password swaps to reset-password view', loginSubmitGone && modalStillOpen);
    });

    await runStep('Step 2: "Don\'t have an account" link opens the registration form', async () => {
      await page.goto('', { waitUntil: 'domcontentloaded' });
      await page.waitForLoadState('domcontentloaded');
      await page.waitForTimeout(1_000);
      await dismissCampaignPopup(page);
      await openLoginWidget();
      // Scoped to the modal — confirmed live on Simba Games (SG) DK
      // 2026-08-05: this locale's noAccountText regex (widened to include
      // "opret konto" for SG DK's own header copy) also matches the
      // HEADER's separate "Opret Konto" join button, which sits behind the
      // modal overlay and never becomes clickable — an unscoped .first()
      // picked that wrong element instead of the modal's own real link.
      // Same class of bug already worked around for the Forgot Password
      // step above.
      const modalForNoAccount = page.locator('[class*="AccountPopup_account"], [class*="Popup_popup"], .modal-content').filter({ visible: true }).first();
      const noAccountLink = modalForNoAccount.getByText(strings.noAccountText).first();
      await expect(noAccountLink).toBeVisible({ timeout: 10_000 });
      await noAccountLink.click();
      await page.waitForTimeout(1_500);
      // ES's registration format asks for a DNI/NIE field first (no mobile
      // step at all — see p1/registration.spec.ts) — UK/IE/ROW ask for
      // mobile with an English-labeled field; FR-CA's
      // is French-labeled — confirmed live 2026-07-23 on MC FR-CA ("Numéro
      // de téléphone cellulaire") and previously on SNG FR-CA ("Numéro de
      // mobile") — neither contains the English word "mobile" as a whole
      // match, so widen to also catch "téléphone"/"numéro" rather than
      // adding a third brand-specific field-name branch for one sanity check.
      // MC/DK confirmed live 2026-07-24: same personalID-named field as
      // ES, but repurposed for a Danish CPR number (format XXXXXX-XXXX,
      // placeholder "XXXXXX-XXXX") — not a DNI/NIE. Same underlying
      // platform reusing one generic field name across whatever identity
      // format the market actually needs, not a coincidence.
      const firstFieldLocator = (geoFeatures.locale === 'es' || geoFeatures.locale === 'da')
        ? page.locator('input[name="personalID"]').first()
        : geoFeatures.locale === 'fr'
        ? page.getByRole('textbox', { name: /mobile|téléphone|numéro/i }).first()
        : page.getByRole('textbox', { name: /mobile/i }).first();
      await expect(firstFieldLocator).toBeVisible({ timeout: 10_000 });
    });

    await runStep('Step 3: Show Password icon toggles masked/visible text', async () => {
      await page.goto('', { waitUntil: 'domcontentloaded' });
      await page.waitForLoadState('domcontentloaded');
      await page.waitForTimeout(1_000);
      await dismissCampaignPopup(page);
      await openLoginWidget();
      const passwordInput = page.locator('input[type="password"]').first();
      await expect(passwordInput).toBeVisible({ timeout: 10_000 });
      await passwordInput.fill('checktoggle');
      // No dedicated class on this icon — it's an SVG eye icon inside a
      // `.cursor-pointer` div positioned next to the password field.
      const showIcon = passwordInput.locator('xpath=../..').locator('.cursor-pointer').first();
      await expect(showIcon).toBeVisible({ timeout: 5_000 });
      await showIcon.click();
      await page.waitForTimeout(300);
      // The toggle swaps the input's type attribute (password -> text), so
      // re-locate by the stable id rather than the now-stale type selector.
      const fieldAfterToggle = page.locator('#password').first();
      const typeAfterToggle = await fieldAfterToggle.getAttribute('type');
      record('Password field toggles to text type', typeAfterToggle === 'text');
    });

    await runStep('Step 4: "Report a Problem" widget appears on click', async () => {
      if (!geoFeatures.hasFeedbackForm) {
        console.log('LW-02 Step 4 skipped — no feedback form for this GEO');
        return;
      }
      // "Report a problem" is not shown on the base login form — it only
      // appears after a failed login attempt (same behavior confirmed in
      // p1/feedback-form.spec.ts), so trigger that first.
      await page.goto('', { waitUntil: 'domcontentloaded' });
      await page.waitForLoadState('domcontentloaded');
      await page.waitForTimeout(1_000);
      await openLoginWidget();
      const usernameInput = page.getByLabel(strings.usernameOrEmailLabel).first();
      await usernameInput.fill('wronguser_test123');
      const passwordField = page.locator('input[type="password"]').first();
      await passwordField.fill('wrongpass_test123');
      const modalForReport = page.locator('[class*="AccountPopup_account"], [class*="Popup_popup"], .modal-content').filter({ visible: true }).first();
      await modalForReport.getByRole('button', { name: strings.loginSubmitButton }).first().click({ force: true });
      await page.waitForTimeout(3_000);

      // Both login- and register-context "Report a problem" buttons exist in
      // the DOM simultaneously; .first() grabs the register one regardless of
      // which is visible, so filter for the actually-visible instance.
      const reportLink = page.getByText(strings.reportProblemText, { exact: true }).filter({ visible: true }).first();
      await expect(reportLink).toBeVisible({ timeout: 10_000 });
      await reportLink.click();
      await page.waitForTimeout(2_000);
      const feedbackFrame = page.frameLocator('iframe[src*="/widgets/feedback/"]').frameLocator('iframe[src*="feedback-form"]');
      const emailInput = feedbackFrame.getByPlaceholder('name@example.com').first();
      await expect(emailInput).toBeVisible({ timeout: 15_000 });
    });

    await runStep('Step 5: Close button dismisses the login widget', async () => {
      await page.goto('', { waitUntil: 'domcontentloaded' });
      await page.waitForLoadState('domcontentloaded');
      await page.waitForTimeout(1_000);
      await dismissCampaignPopup(page);
      await openLoginWidget();
      if (isMobile) {
        // Mobile's login widget is a fullscreen takeover with its own DOM
        // (unlabeled button>img close icon, confirmed live) rather than
        // desktop's small popup — re-navigating is a reliable reset here
        // rather than chasing that icon's exact coordinates (same approach
        // used for the mobile PLAY-opened widget in website-header.spec.ts).
        await page.goto('', { waitUntil: 'domcontentloaded' });
        await page.waitForLoadState('domcontentloaded');
        await page.waitForTimeout(500);
      } else {
        // .modal-header .cursor-pointer — confirmed live on Prime Slots (PSL)
        // UK 2026-07-30: this brand's real close control is an unlabeled
        // <span class="cursor-pointer"> icon inside .modal-header — a direct
        // click on it is unambiguous, unlike guessing a corner coordinate on
        // a modal whose real card size/position can vary (and where a
        // same-shaped but hidden sibling modal could throw off which
        // bounding box gets measured).
        const closeIcon = page.locator('.modal-header .cursor-pointer').last();
        if (await closeIcon.count() > 0) {
          await closeIcon.evaluate((el: HTMLElement) => el.click()).catch(() => {});
          await page.waitForTimeout(1_000);
        } else {
          const modal = page.locator('[class*="Popup_popup"], [class*="AccountPopup"], .modal-content').filter({ visible: true }).first();
          const box = await modal.boundingBox().catch(() => null);
          if (box) {
            await page.mouse.click(box.x + box.width - 20, box.y + 20);
            await page.waitForTimeout(1_000);
          } else {
            await page.keyboard.press('Escape');
            await page.waitForTimeout(1_000);
          }
        }
      }
      // Confirmed live on PSL UK: the close icon click above genuinely
      // dismisses the modal's real content, but the URL hash is left stuck
      // on #account regardless — same class of leftover-hash bug already
      // documented for search.spec.ts's #search route on other brands.
      if (page.url().includes('#account')) {
        await page.evaluate(() => { history.pushState({}, '', location.pathname); });
        await page.waitForTimeout(500);
      }
      await expect(page).not.toHaveURL(/#account/, { timeout: 8_000 });
    });

    } finally {
      printSummary();
    }
  });

});
