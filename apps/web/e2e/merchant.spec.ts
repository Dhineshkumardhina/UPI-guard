import {
  expect,
  makeTestMerchant,
  registerMerchantViaUI,
  resetLocalTestDatabase,
  test,
} from './fixtures';

// Minimal valid 1x1 PNG buffer for real file-input evidence upload testing
const VALID_PNG_BUFFER = Buffer.from(
  '89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de' +
    '0000000c4944415408d763f8ffff3f0005fe02fea7d661a20000000049454e44ae426082',
  'hex',
);

test.describe('Merchant E2E Workflows (Live Local Stack)', () => {
  test.beforeAll(() => {
    resetLocalTestDatabase();
  });

  test('registration validation, onboarding, login, navigation, fraud reporting with evidence, history, and RBAC', async ({
    page,
    monitors,
  }, testInfo) => {
    const acct = makeTestMerchant(testInfo.project.name === 'mobile-chromium' ? '2001' : '1001');

    // 1. Public Landing Page -> Registration form validation
    await page.goto('/register');
    await page.getByRole('button', { name: 'Create Merchant Account' }).click();
    await expect(page.getByText('Please enter the shop owner name.')).toBeVisible();
    await expect(page.getByText('Enter a valid 6-digit Indian PIN code')).toBeVisible();

    // 2. Complete Merchant Registration against live FastAPI + PostGIS
    await registerMerchantViaUI(page, acct);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    // 3. Verify Merchant Login flow (re-authenticating registered merchant)
    await page.goto('/login');
    await page.getByPlaceholder('+91 98401 22419').fill(acct.phone);
    await page.getByRole('button', { name: 'Send Verification OTP' }).click();
    await page.getByPlaceholder('123456').fill('123456');
    await page.getByRole('button', { name: 'Verify & Open Merchant Portal' }).click();
    await expect(page).toHaveURL(/\/merchant\/dashboard/);

    // 4. Unauthorized access check: merchant session cannot access Admin Console
    await page.goto('/admin/overview');
    await expect(page).toHaveURL(/\/admin\/login/);

    // 5. Fraud Reporting 5-Step Wizard: validation + evidence upload + live submission
    await page.goto('/merchant/report');
    await expect(page.getByRole('heading', { name: 'Report Suspicious Activity' })).toBeVisible();
    await page.getByRole('button', { name: /Continue to Details/i }).click();

    // Step 2 validation check (too short description + invalid UTR)
    await page.getByPlaceholder('435219876543').fill('BADUTR');
    await page.getByPlaceholder('Briefly describe what happened at the counter...').fill('Too short');
    await page.getByRole('button', { name: /Continue to Location/i }).click();
    await expect(page.getByText('Please describe what happened (at least 15 characters).')).toBeVisible();

    // Valid details
    const testNarrative = `E2E QA TEST (${testInfo.project.name}): Customer displayed an edited UPI screenshot with no bank SMS received.`;
    await page.getByPlaceholder('e.g., 240').fill('450');
    await page.getByPlaceholder('435219876543').fill(
      testInfo.project.name === 'mobile-chromium' ? '435288776622' : '435288776611',
    );
    await page.getByPlaceholder('Briefly describe what happened at the counter...').fill(testNarrative);
    await page.getByRole('button', { name: /Continue to Location/i }).click();

    // Step 3 Location
    await page.getByRole('button', { name: /Continue to Evidence/i }).click();

    // Step 4 Evidence Upload
    await page.locator('input[type="file"]').setInputFiles({
      name: 'e2e-test-screenshot.png',
      mimeType: 'image/png',
      buffer: VALID_PNG_BUFFER,
    });
    await expect(page.getByText('e2e-test-screenshot.png')).toBeVisible();
    await page.getByRole('button', { name: /Continue to Review & Submit/i }).click();

    // Step 5 Submit
    await page.getByRole('button', { name: 'Submit Incident Report' }).click();
    await expect(page.getByRole('heading', { name: 'Report Submitted for Review' })).toBeVisible({
      timeout: 15_000,
    });

    // 6. Verify Incident History persistence from live PostgreSQL
    await page.getByRole('button', { name: 'View Incident History' }).click();
    await expect(page).toHaveURL(/\/merchant\/history/);
    await expect(page.getByText('Edited UPI Success Screen').first()).toBeVisible();
    await expect(page.getByText('₹450').first()).toBeVisible();

    // 7. Navigate Nearby Alerts, Fraud Map, Profile, and Settings
    for (const route of ['/merchant/alerts', '/merchant/map', '/merchant/profile', '/merchant/settings']) {
      await page.goto(route);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    }

    expect(monitors.pageErrors, `Uncaught page errors: ${monitors.pageErrors.join('; ')}`).toEqual([]);
  });
});
