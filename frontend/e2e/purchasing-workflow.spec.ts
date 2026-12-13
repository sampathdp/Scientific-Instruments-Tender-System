import { expect, test } from "@playwright/test";
import { confirmDialog, login, pickLookup } from "./helpers";

/**
 * Procure-to-pay through the UI: purchase request → supplier quotation → accept → supplier PO → issue →
 * partial goods receipt (stock in) → supplier invoice → supplier payment.
 */
test.describe.configure({ mode: "serial" });

let requestUrl = "";
let orderUrl = "";

test("purchasing officer raises a request and records a supplier quotation", async ({ page }) => {
  await login(page, "purchasing");
  await page.goto("/purchasing/requests/new");
  const row = page.locator("table tbody tr").first();
  await pickLookup(page, row.locator("button[aria-haspopup=listbox]"), "ECG Electrodes");
  await row.getByLabel("Quantity").fill("10");
  await page.getByRole("button", { name: "Create request" }).click();
  await expect(page).toHaveURL(/\/purchasing\/requests\/[0-9a-z]{26}$/);
  requestUrl = page.url();

  await page.getByRole("link", { name: "Record supplier quotation" }).click();
  await expect(page).toHaveURL(/\/purchasing\/supplier-quotations\/new\?pr=/);
  await pickLookup(page, page.getByRole("button", { name: "Select…" }).first(), "Demo");
  // Lines are copied from the request; enter the supplier's price.
  await expect(page.locator("table tbody tr").first()).toContainText("ECG Electrodes");
  await page.getByLabel("Unit price").first().fill("1800");
  await page.getByLabel("Tax rate").first().fill("18");
  await page.getByRole("button", { name: "Record quotation" }).click();
  await expect(page).toHaveURL(requestUrl);
  await expect(page.getByText("Supplier comparison")).toBeVisible();
  await expect(page.locator("td.bg-emerald-50")).toContainText("1,800.00");
});

test("purchasing officer accepts the quotation, orders, issues and receives part of it", async ({ page }) => {
  await login(page, "purchasing");
  await page.goto(requestUrl);
  await page.getByRole("button", { name: "Accept" }).first().click();
  await confirmDialog(page, "Accept");
  await page.getByRole("link", { name: "Create supplier PO" }).first().click();
  await page.getByRole("button", { name: "Create draft supplier PO" }).click();
  await expect(page).toHaveURL(/\/purchasing\/orders\/[0-9a-z]{26}$/);
  orderUrl = page.url();
  await expect(page.getByText("Draft", { exact: true }).first()).toBeVisible();

  await page.getByRole("button", { name: "Issue to supplier" }).click();
  await confirmDialog(page, "Issue");
  await expect(page.getByText("Issued", { exact: true }).first()).toBeVisible();

  await page.getByRole("button", { name: "Receive goods" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(/^Received quantity for /).first().fill("4");
  await dialog.getByLabel("Batch number").first().fill("LOT-E2E-01");
  await dialog.getByRole("button", { name: "Post goods receipt" }).click();
  await expect(page.getByText("Goods received and posted to stock.")).toBeVisible();
  await expect(page.getByText(/^Partially received$/i).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /^GRN-\d{4}-\d{4}$/ })).toBeVisible();
});

test("finance records the supplier invoice and pays it", async ({ page }) => {
  await login(page, "finance");
  await page.goto(orderUrl);
  await page.getByRole("button", { name: "Record supplier invoice" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(/Supplier invoice number/).fill(`SUP-E2E-${Date.now()}`);
  await confirmDialog(page, "Record invoice");

  await page.locator("a[href^='/purchasing/invoices/']").first().click();
  await expect(page).toHaveURL(/\/purchasing\/invoices\/[0-9a-z]{26}$/);
  await expect(page.getByText(/^Unpaid$/i).first()).toBeVisible();
  await page.getByRole("button", { name: "Record payment" }).click();
  await page.getByRole("dialog").getByLabel(/^Reference/).fill(`TT-E2E-${Date.now()}`);
  await confirmDialog(page, "Record payment");
  await expect(page.getByText(/^Paid$/i).first()).toBeVisible();
});
