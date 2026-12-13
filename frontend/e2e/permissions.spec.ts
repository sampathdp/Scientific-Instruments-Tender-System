import { expect, test } from "@playwright/test";
import { API_HEADERS, login } from "./helpers";

test("a salesperson cannot reach administration or financial pages", async ({ page }) => {
  await login(page, "sales");
  const nav = page.getByRole("navigation");
  await expect(nav.getByRole("link", { name: "Quotations" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Settings" })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Users & roles" })).toHaveCount(0);

  await page.goto("/settings");
  await expect(page.getByText("You don’t have access to this page")).toBeVisible();

  // The API refuses independently of the UI.
  const res = await page.request.get("/api/v1/settings", { headers: API_HEADERS });
  expect(res.status()).toBe(403);
});

test("financial reports are locked for roles without the financial permission", async ({ page }) => {
  await login(page, "sales");
  await page.goto("/reports");
  await expect(page.getByText("No access for your role").first()).toBeVisible();
  const res = await page.request.get("/api/v1/reports/business-profitability", { headers: API_HEADERS });
  expect(res.status()).toBe(403);
});
