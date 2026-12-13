import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TotalsBox } from "@/components/documents/lines-table";
import { StatusBadge } from "./status-badge";

describe("StatusBadge", () => {
  it("humanises the status and colours by meaning", () => {
    render(<StatusBadge status="partially_paid" />);
    const badge = screen.getByText("Partially Paid");
    expect(badge.className).toMatch(/amber/);
  });
  it("prefers the server-provided label", () => {
    render(<StatusBadge status="pending_approval" label="Pending Approval" />);
    expect(screen.getByText("Pending Approval")).toBeInTheDocument();
  });
  it("renders nothing without a status", () => {
    const { container } = render(<StatusBadge status={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("TotalsBox", () => {
  it("displays the server totals as given", () => {
    render(<TotalsBox totals={{ subtotal: "1730000.00", discount_percent: "0", discount_total: "86500.00", tax_total: "295830.00", total: "1939330.00" } as never} />);
    expect(screen.getByText("1,730,000.00")).toBeInTheDocument();
    expect(screen.getByText("− 86,500.00")).toBeInTheDocument();
    expect(screen.getByText("1,939,330.00")).toBeInTheDocument();
  });
});
