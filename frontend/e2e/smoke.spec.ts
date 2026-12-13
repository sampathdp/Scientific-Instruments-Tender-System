import { expect, test } from "@playwright/test";
import { login } from "./helpers";

const PAGES: [string, string | RegExp][] = [
  ["/dashboard", /^Welcome/],
  ["/tenders", "Tenders"],
  ["/quotations", "Quotations"],
  ["/purchase-orders", "Customer purchase orders"],
  ["/customers", "Customers"],
  ["/suppliers", "Suppliers"],
  ["/products", "Products & services"],
  ["/purchasing", "Purchasing"],
  ["/inventory", "Inventory"],
  ["/deliveries", "Deliveries"],
  ["/invoices", "Invoices"],
  ["/payments", "Customer payments"],
  ["/reports", "Reports"],
  ["/users", "Users & roles"],
  ["/activity-logs", "Activity log"],
  ["/notifications", "Notifications"],
  ["/settings", "Settings"],
];

test("every main page loads for the administrator without errors", async ({ page }) => {
  const failures: string[] = [];
  page.on("pageerror", (e) => failures.push(e.message));
  await login(page, "admin");
  await expect(page.getByText("DEMO", { exact: false }).first()).toBeVisible();
  for (const [path, heading] of PAGES) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await expect(page.getByText("Could not load data")).toHaveCount(0);
    await expect(page.getByText("Access restricted")).toHaveCount(0);
  }
  expect(failures).toEqual([]);
});

test("each of the 15 reports renders with server data", async ({ page }) => {
  await login(page, "admin");
  await page.goto("/reports");
  const links = page.locator("a[href^='/reports/']");
  await expect(links).toHaveCount(15);
  const hrefs = await links.evaluateAll((as) => as.map((a) => a.getAttribute("href")!));
  for (const href of hrefs) {
    await page.goto(href);
    await expect(page.locator("table")).toBeVisible();
    await expect(page.getByText("Could not load data")).toHaveCount(0);
  }
});
