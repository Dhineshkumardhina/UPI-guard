import {
  expect,
  loginAdminViaUI,
  makeTestMerchant,
  registerMerchantViaUI,
  resetLocalTestDatabase,
  test,
} from './fixtures';

test.describe('Admin E2E Workflows (Live Local Stack)', () => {
  test.beforeAll(() => {
    resetLocalTestDatabase();
  });

  test('admin role restriction, login with MFA, incident review & status update, merchants, analytics, and audit logs', async ({
    page,
    monitors,
  }, testInfo) => {
    // 1. Unauthenticated role restriction: /admin/audit-logs redirects to /admin/login
    await page.goto('/admin/audit-logs');
    await expect(page).toHaveURL(/\/admin\/login/);

    // 2. Seed a real merchant & incident through live UI so Admin has real DB records to review
    const acct = makeTestMerchant(testInfo.project.name === 'mobile-chromium' ? '4001' : '3001');
    await registerMerchantViaUI(page, acct);
    await page.goto('/merchant/report');
    await page.getByRole('button', { name: /Continue to Details/i }).click();
    await page.getByPlaceholder('e.g., 240').fill('820');
    await page.getByPlaceholder('435219876543').fill(
      testInfo.project.name === 'mobile-chromium' ? '435299110022' : '435299110011',
    );
    await page
      .getByPlaceholder('Briefly describe what happened at the counter...')
      .fill(`E2E ADMIN REVIEW CASE (${testInfo.project.name}): Edited UPI payment confirmation shown at counter.`);
    await page.getByRole('button', { name: /Continue to Location/i }).click();
    await page.getByRole('button', { name: /Continue to Evidence/i }).click();
    await page.getByRole('button', { name: /Continue to Review & Submit/i }).click();
    await page.getByRole('button', { name: 'Submit Incident Report' }).click();
    await expect(page.getByRole('heading', { name: 'Report Submitted for Review' })).toBeVisible({
      timeout: 15_000,
    });

    // 3. Admin Login form validation + MFA login
    await page.goto('/admin/login');
    await page.getByRole('button', { name: 'Sign In to Admin Console' }).click();
    await expect(page.getByRole('alert')).toBeVisible();

    await loginAdminViaUI(page);
    await expect(page.getByRole('region', { name: 'Admin Metrics' })).toBeVisible();

    // 4. Incident Management -> open submitted incident for investigation
    await page.goto('/admin/incidents');
    await expect(page.getByRole('heading', { name: 'Incident Management' })).toBeVisible();
    await page.getByRole('link', { name: 'Investigate' }).first().click();
    await expect(page).toHaveURL(/\/admin\/incidents\/.+/);

    // 5. Execute Review Decision & verify status update + audit confirmation banner
    await page.locator('textarea').first().fill('Verified via E2E QA review against independent counter narrative.');
    await page.getByRole('button', { name: /Submit|Record|Save/i }).first().click();
    await expect(page.getByText(/written to audit_logs/i)).toBeVisible({ timeout: 15_000 });

    // 6. Verify Merchant Management, Analytics, and Audit Logs render real backend data
    await page.goto('/admin/merchants');
    await expect(page.getByText(acct.shopName).first()).toBeVisible();

    await page.goto('/admin/analytics');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    await page.goto('/admin/audit-logs');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByText(/incident\.status\.changed/i).first()).toBeVisible();

    expect(monitors.pageErrors, `Uncaught page errors: ${monitors.pageErrors.join('; ')}`).toEqual([]);
  });
});
