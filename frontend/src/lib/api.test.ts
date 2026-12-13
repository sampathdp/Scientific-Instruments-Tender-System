import { AxiosError, AxiosHeaders } from "axios";
import { describe, expect, it } from "vitest";
import { apiErrorBody, errorMessage } from "./api";

function axiosError(status: number, data: unknown) {
  const config = { headers: new AxiosHeaders() };
  return new AxiosError("Request failed", String(status), config, null, { status, statusText: "", headers: {}, config, data });
}

describe("API error handling", () => {
  it("surfaces the server's business-rule message and field errors", () => {
    const e = axiosError(422, { message: "Payment exceeds the outstanding balance.", errors: { amount: ["Too much."] } });
    expect(errorMessage(e)).toBe("Payment exceeds the outstanding balance.");
    expect(apiErrorBody(e).errors).toEqual({ amount: ["Too much."] });
  });
  it("never leaks server internals for 5xx responses", () => {
    const e = axiosError(500, { message: "SQLSTATE[42S22]: Column not found", trace: ["..."] });
    expect(errorMessage(e)).toBe("The server could not complete the request. Please try again.");
  });
  it("explains permission failures plainly", () => {
    expect(errorMessage(axiosError(403, { message: "This action is unauthorized." }))).toBe("You do not have permission to perform this action.");
  });
});
