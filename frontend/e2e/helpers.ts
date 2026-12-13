import { expect, type Page } from "@playwright/test";

/** Demo password is documented in the README; override with E2E_PASSWORD if it was changed. */
export const PASSWORD = process.env.E2E_PASSWORD ?? "Admin@123";

export const USERS = {
  admin: "admin@medicore.demo",
  manager: "manager@medicore.demo",
  sales: "sales@medicore.demo",
  finance: "finance@medicore.demo",
  purchasing: "purchasing@medicore.demo",
  operations: "operations@medicore.demo",
} as const;

export async function login(page: Page, who: keyof typeof USERS) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("Email").fill(USERS[who]);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

/** Pick an option in a LookupSelect: open the trigger, type to search, click the first match. */
export async function pickLookup(page: Page, trigger: ReturnType<Page["locator"]>, search: string) {
  await trigger.click();
  const box = page.getByPlaceholder("Type to search…");
  await box.fill(search);
  const option = page.getByRole("listbox").getByRole("option").filter({ hasText: search }).first();
  await option.click();
}

/** Confirm the open ActionDialog by clicking its submit button. */
export async function confirmDialog(page: Page, submitLabel: string | RegExp) {
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: submitLabel }).click();
  await expect(dialog).toBeHidden();
}

/** Headers for direct API calls from tests: Sanctum treats requests as first-party only with a matching Referer. */
export const API_HEADERS = { Accept: "application/json", Referer: `${process.env.E2E_BASE_URL ?? "http://localhost:3000"}/` };
