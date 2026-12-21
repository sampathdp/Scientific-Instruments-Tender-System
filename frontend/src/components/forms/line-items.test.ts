import { describe, expect, it } from "vitest";
import { validateLines, newPurchaseLine } from "@/components/purchasing/purchase-lines";
import { emptyLine, linesFromExisting, linesPayload } from "./line-items-editor";

describe("sales line payload", () => {
  it("sends only identifiers and inputs, never client-side totals", () => {
    const line = { ...emptyLine(), item_type: "product" as const, product_id: "p1", service_id: "s-stale", quantity: "2", unit_price: "865000", discount_percent: "5", tax_rate_id: "t18" };
    const [payload] = linesPayload([line]);
    expect(payload).toEqual({ item_type: "product", product_id: "p1", service_id: null, description: null, quantity: "2", unit_price: "865000", discount_percent: "5", tax_rate_id: "t18" });
    expect(payload).not.toHaveProperty("line_total");
    expect(payload).not.toHaveProperty("tax_amount");
  });
  it("lets the server apply the catalogue price when the price is left blank", () => {
    const [payload] = linesPayload([{ ...emptyLine(), item_type: "service", service_id: "s1", unit_price: "" }]);
    expect(payload.unit_price).toBeNull();
    expect(payload.product_id).toBeNull();
  });
});

describe("sub-items", () => {
  it("nests sub-items with the pricing mode, and omits them for plain lines", () => {
    const child = { ...emptyLine(), product_id: "p2", unit_price: "100" };
    const [withKids] = linesPayload([{ ...emptyLine(), product_id: "p1", pricing_mode: "itemized", children: [child] }]);
    expect(withKids.pricing_mode).toBe("itemized");
    expect(withKids.children).toHaveLength(1);
    expect(linesPayload([emptyLine()])[0]).not.toHaveProperty("children");
  });
  it("rebuilds the tree from flat parent_id lines", () => {
    const base = { item_type: "product", product_id: "p", service_id: null, item_code: "X", description: "d", quantity: "1", unit: "Nos", unit_price: "1", discount_percent: "0", tax_rate: "0", line_subtotal: "1", discount_amount: "0", tax_amount: "0", line_total: "1" } as const;
    const tree = linesFromExisting([{ ...base, id: "a", pricing_mode: "itemized" }, { ...base, id: "b", parent_id: "a" }, { ...base, id: "c" }]);
    expect(tree).toHaveLength(2);
    expect(tree[0].children).toHaveLength(1);
    expect(tree[0].pricing_mode).toBe("itemized");
  });
});

describe("purchase line validation", () => {
  it("requires a product and a positive quantity", () => {
    expect(validateLines([newPurchaseLine()], false)).toMatch(/select a product/);
    expect(validateLines([newPurchaseLine({ product_id: "p", quantity: "0" })], false)).toMatch(/greater than 0/);
    expect(validateLines([newPurchaseLine({ product_id: "p", quantity: "3" })], false)).toBeNull();
  });
  it("requires a valid price and tax rate when prices are entered", () => {
    expect(validateLines([newPurchaseLine({ product_id: "p", quantity: "1", price: "" })], true)).toMatch(/valid price/);
    expect(validateLines([newPurchaseLine({ product_id: "p", quantity: "1", price: "10", tax_rate: "120" })], true)).toMatch(/0–100/);
    expect(validateLines([newPurchaseLine({ product_id: "p", quantity: "1", price: "10", tax_rate: "18" })], true)).toBeNull();
  });
});
