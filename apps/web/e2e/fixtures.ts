import { execSync } from 'node:child_process';
import { expect, test as base, type Page } from '@playwright/test';

export interface BrowserMonitors {
  pageErrors: string[];
  consoleErrors: string[];
  failedRequests: string[];
}

export function attachBrowserMonitors(page: Page): BrowserMonitors {
  const monitors: BrowserMonitors = {
    pageErrors: [],
    consoleErrors: [],
    failedRequests: [],
  };
  page.on('pageerror', (err) => monitors.pageErrors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      monitors.consoleErrors.push(msg.text());
    }
  });
  page.on('requestfailed', (req) => {
    monitors.failedRequests.push(`${req.method()} ${req.url()} (${req.failure()?.errorText ?? 'failed'})`);
  });
  return monitors;
}

/**
 * Resets local Docker PostgreSQL test tables cleanly so E2E runs are deterministic
 * and never pollute or rely on production data.
 */
export function resetLocalTestDatabase(): void {
  const sql = [
    'TRUNCATE TABLE',
    'audit_logs, notification_logs, community_alerts, verification_reviews,',
    'report_confidence, cluster_members, incident_clusters, incident_analysis,',
    'incident_evidence, fraud_incidents, merchant_locations, shops,',
    'user_devices, users, merchants',
    'RESTART IDENTITY CASCADE;',
  ].join(' ');
  execSync(`docker exec upi-guard-postgis psql -U upi_guard -d upi_guard -c "${sql}"`, {
    stdio: 'pipe',
  });
}

export interface TestMerchantAccount {
  fullName: string;
  shopName: string;
  phone: string;
  pinCode: string;
}

export function makeTestMerchant(suffix: string): TestMerchantAccount {
  const digits = suffix.replace(/\D/g, '').padStart(4, '0').slice(-4);
  return {
    fullName: `E2E Merchant ${digits}`,
    shopName: `E2E Test Tea Stall ${digits}`,
    phone: `+91 98401 9${digits.slice(0, 1)}${digits.slice(1)}`,
    pinCode: '600017',
  };
}

export async function registerMerchantViaUI(page: Page, acct: TestMerchantAccount): Promise<void> {
  await page.goto('/register');
  await page.getByPlaceholder('e.g., Murugan Selvam').fill(acct.fullName);
  await page.getByPlaceholder('e.g., Sri Murugan Tea & Snacks').fill(acct.shopName);
  await page.getByPlaceholder('+91 98401 22419').fill(acct.phone);
  await page.getByPlaceholder('600017').fill(acct.pinCode);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Create Merchant Account' }).click();
  await expect(page).toHaveURL(/\/merchant\/dashboard/, { timeout: 15_000 });
}

export async function loginAdminViaUI(page: Page, email = 'kavitha.ops@upiguard.dev'): Promise<void> {
  await page.goto('/admin/login');
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill('DemoAdminPass!123');
  await page.getByPlaceholder('654321').fill('654321');
  await page.getByRole('button', { name: 'Sign In to Admin Console' }).click();
  await expect(page).toHaveURL(/\/admin\/overview/, { timeout: 15_000 });
}

export const test = base.extend<{ monitors: BrowserMonitors }>({
  monitors: async ({ page }, use) => {
    const monitors = attachBrowserMonitors(page);
    // eslint-disable-next-line react-hooks/rules-of-hooks
    await use(monitors);
  },
});

export { expect };
