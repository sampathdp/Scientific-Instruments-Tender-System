import { expect, test, type Page } from "@playwright/test";
import { confirmDialog, login, pickLookup } from "./helpers";

/**
 * Key demo workflow through the UI, switching roles like a real office:
 * sales creates a quotation → requests approval → manager approves and later records the customer award →
 * sales converts it to a customer PO (only once) → operations delivers part of it → finance invoices and records a partial payment.
 */
test.describe.configure({ mode: "serial" });

let quotationUrl = "";
let poUrl = "";
let invoiceUrl = "";

async function openFromHeader(page: Page, name: string | RegExp) {
  await page.getByRole("button", { name }).first().click();
}

test("salesperson creates a quotation and requests approval", async ({ page }) => {
  await login(page, "sales");
  await page.goto("/quotations/new");
  await pickLookup(page, page.getByRole("button", { name: "Select customer…" }), "Hospital");
  // First line: product
  const line = page.locator("table").first().locator("tbody tr").first();
  await line.locator("button[aria-haspopup=listbox]").first().click();
  await page.getByPlaceholder("Type to search…").fill("Infusion Set");
  await page.getByRole("listbox").getByRole("option").first().click();
  await line.getByLabel("Quantity").fill("4");
  await page.getByRole("button", { name: "Create draft quotation" }).click();
  await expect(page).toHaveURL(/\/quotations\/[0-9a-z]{26}$/);
  quotationUrl = page.url();
  await expect(page.getByText("Draft").first()).toBeVisible();

  await openFromHeader(page, "Request approval");
  await confirmDialog(page, /request approval|confirm|submit/i);
  await expect(page.getByText(/pending approval/i).first()).toBeVisible();
});

test("manager approves and submits the quotation", async ({ page }) => {
  await login(page, "manager");
  await page.goto(quotationUrl);
  await openFromHeader(page, /Approve/);
  await confirmDialog(page, /approve/i);
  await expect(page.getByText(/submitted/i).first()).toBeVisible();
});

test("manager records the customer award; salesperson converts it to a customer PO once", async ({ page }) => {
  await login(page, "manager");
  await page.goto(quotationUrl);
  await openFromHeader(page, "Customer approved");
  await confirmDialog(page, "Mark approved");
  await expect(page.getByText("Approved", { exact: true }).first()).toBeVisible();

  await login(page, "sales");
  await page.goto(quotationUrl);
  await openFromHeader(page, "Convert to customer PO");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(/Customer PO number/).fill(`E2E-PO-${Date.now()}`);
  await dialog.getByRole("button", { name: "Create PO" }).click();
  await expect(page).toHaveURL(/\/purchase-orders\/[0-9a-z]{26}$/);
  poUrl = page.url();

  // Conversion cannot be repeated.
  await page.goto(quotationUrl);
  await expect(page.getByText(/converted|PO-\d{4}-\d{4}/).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Convert to customer PO" })).toHaveCount(0);
});

test("operations delivers part of the order and stock is issued", async ({ page }) => {
  await login(page, "operations");
  await page.goto(poUrl);
  // A new PO is pending until the order is confirmed.
  await page.getByRole("button", { name: "Change status" }).click();
  await page.getByRole("dialog").getByLabel("New status").selectOption("confirmed");
  await confirmDialog(page, "Update");
  await expect(page.getByText("Confirmed", { exact: true }).first()).toBeVisible();
  await page.getByRole("link", { name: "New delivery" }).click();
  await expect(page).toHaveURL(/\/deliveries\/new/);
  await page.getByLabel(/^Quantity for /).first().fill("1");
  await page.getByRole("button", { name: "Create delivery note" }).click();
  await expect(page).toHaveURL(/\/deliveries\/[0-9a-z]{26}$/);
  await page.getByRole("button", { name: "Dispatch" }).click();
  await page.getByRole("button", { name: "Dispatch and issue stock" }).click();
  await expect(page.getByText("Dispatched. Stock has been issued.")).toBeVisible();
  // Proof of delivery: the customer received the full dispatched quantity.
  await page.getByRole("button", { name: "Confirm delivery" }).click();
  await page.getByRole("dialog").getByLabel(/Received by/).fill("E2E Stores Officer");
  await page.getByRole("dialog").getByRole("button", { name: "Confirm delivery" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByText("Delivered", { exact: true }).first()).toBeVisible();
});

test("finance invoices the order, issues it and records a partial payment", async ({ page }) => {
  await login(page, "finance");
  await page.goto(poUrl);
  await page.getByRole("link", { name: "New invoice" }).click();
  await expect(page).toHaveURL(/\/invoices\/new/);
  // Defaults to the delivered, not-yet-invoiced quantity (1 of 4).
  await expect(page.getByLabel(/^Invoice quantity for /).first()).toHaveValue("1");
  await page.getByRole("button", { name: "Create draft invoice" }).click();
  await expect(page).toHaveURL(/\/invoices\/[0-9a-z]{26}$/);
  invoiceUrl = page.url();
  await openFromHeader(page, "Issue invoice");
  await confirmDialog(page, /^Issue/);
  await expect(page.getByText("Issued", { exact: true }).first()).toBeVisible();

  const invoiceNumber = (await page.getByRole("heading", { level: 1 }).textContent())!.trim();
  await page.getByRole("link", { name: "Record payment" }).click();
  await expect(page).toHaveURL(/\/payments\/new/);
  await page.getByLabel(/Amount received/).fill("500");
  await page.getByLabel(/Bank \/ transfer reference/).fill(`E2E-${Date.now()}`);
  await page.getByLabel(`Allocate to ${invoiceNumber}`).fill("500");
  await page.getByRole("button", { name: "Record payment" }).click();
  await expect(page).toHaveURL(/\/payments\/[0-9a-z]{26}$/);

  await page.goto(invoiceUrl);
  await expect(page.getByText(/^Partially paid$/i).first()).toBeVisible();
  // Server-calculated balance: 980.00 invoiced − 500.00 paid.
  await expect(page.getByText("480.00").first()).toBeVisible();
});
