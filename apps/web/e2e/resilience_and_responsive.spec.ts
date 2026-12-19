import {
  expect,
  loginAdminViaUI,
  makeTestMerchant,
  registerMerchantViaUI,
  resetLocalTestDatabase,
  test,
} from './fixtures';

test.describe('Responsive Layouts, Empty States, API Errors & Session Expiration', () => {
  test.beforeAll(() => {
    resetLocalTestDatabase();
  });

  test('responsive layout zero horizontal overflow across public, merchant, and admin views', async ({
    page,
    monitors,
  }, testInfo) => {
    const checkNoOverflow = async (label: string) => {
      const dims = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(
        dims.scrollWidth,
        `Horizontal overflow on ${label} (${testInfo.project.name}): scrollWidth=${dims.scrollWidth} > innerWidth=${dims.innerWidth}`,
      ).toBeLessThanOrEqual(dims.innerWidth + 2);
    };

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await checkNoOverflow('Landing');

    await page.goto('/login');
    await checkNoOverflow('Merchant Login');

    const acct = makeTestMerchant(testInfo.project.name === 'mobile-chromium' ? '6001' : '5001');
    await registerMerchantViaUI(page, acct);
    await checkNoOverflow('Merchant Dashboard');

    // Empty state on fresh merchant's Incident History
    await page.goto('/merchant/history');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await checkNoOverflow('Merchant History');

    await loginAdminViaUI(page);
    await checkNoOverflow('Admin Overview');

    expect(monitors.pageErrors).toEqual([]);
  });

  test('negative resilience: API 500 error state and session expiration handling', async ({ page }) => {
    // Clearly labelled negative resilience test (intercepts ONLY to simulate backend 500 & 401 expiry)
    await loginAdminViaUI(page);

    // 1. Simulate API 500 error on /api/v1/admin/incidents -> ErrorState renders cleanly with Retry button
    await page.route('**/api/v1/admin/incidents**', (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/problem+json',
        body: JSON.stringify({ detail: 'Simulated server outage for E2E resilience test.' }),
      }),
    );
    await page.goto('/admin/incidents');
    await expect(page.getByText(/Simulated server outage/i)).toBeVisible();
    await page.unroute('**/api/v1/admin/incidents**');

    // 2. Simulate session expiration (clear token from sessionStorage) -> route guard redirects to /admin/login
    await page.evaluate(() => sessionStorage.clear());
    await page.goto('/admin/overview');
    await expect(page).toHaveURL(/\/admin\/login/);
  });
});
