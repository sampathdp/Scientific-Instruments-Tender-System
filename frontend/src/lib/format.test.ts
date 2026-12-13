import { describe, expect, it } from "vitest";
import { colomboDateTime, date, datetime, inputDate, inputDateTime, money, percent, qty } from "./format";

describe("money", () => {
  it("always shows two decimals with thousands separators", () => {
    expect(money("1939330")).toBe("1,939,330.00");
    expect(money(0.5)).toBe("0.50");
    expect(money(1234.5, true)).toBe("LKR 1,234.50");
  });
  it("treats missing or invalid values as zero instead of NaN", () => {
    expect(money(null)).toBe("0.00");
    expect(money("abc")).toBe("0.00");
  });
});

describe("quantities and percentages", () => {
  it("drops trailing zeros", () => {
    expect(qty("4.00")).toBe("4");
    expect(qty("2.50")).toBe("2.5");
    expect(percent("18.000")).toBe("18%");
  });
});

describe("dates", () => {
  it("shows calendar dates exactly as stored, without a time-zone shift", () => {
    // A date-only value serialised as UTC midnight must not become the previous day anywhere.
    expect(date("2026-12-31T00:00:00.000000Z")).toBe("31 Dec 2026");
    expect(date("2026-01-01")).toBe("01 Jan 2026");
    expect(inputDate("2026-07-15T00:00:00.000000Z")).toBe("2026-07-15");
  });
  it("shows timestamps in Asia/Colombo (UTC+05:30)", () => {
    expect(datetime("2026-12-11T20:00:00Z")).toBe("12 Dec 2026, 01:30");
    expect(inputDateTime("2026-12-11T20:00:00Z")).toBe("2026-12-12T01:30");
  });
  it("sends datetime-local input to the API with the Colombo offset", () => {
    expect(colomboDateTime("2026-12-12T01:30")).toBe("2026-12-12T01:30:00+05:30");
    expect(new Date(colomboDateTime("2026-12-12T01:30")).toISOString()).toBe("2026-12-11T20:00:00.000Z");
  });
  it("renders a dash for empty values", () => {
    expect(date(null)).toBe("—");
    expect(datetime(undefined)).toBe("—");
  });
});
