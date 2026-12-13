import { describe, expect, it } from "vitest";
import { amountInWords, feeBalance, formatINR, formatINRExact, parseRupeesToPaise } from "../money";

describe("money", () => {
  it("parses rupees with separators and paise", () => {
    expect(parseRupeesToPaise("1,250.50")).toBe(125050);
    expect(parseRupeesToPaise("₹1250")).toBe(125000);
    expect(parseRupeesToPaise("0")).toBe(0);
  });

  it("rejects invalid or excessive amounts", () => {
    expect(parseRupeesToPaise("12.345")).toBeNull();
    expect(parseRupeesToPaise("abc")).toBeNull();
    expect(parseRupeesToPaise("-5")).toBeNull();
    expect(parseRupeesToPaise("100000001")).toBeNull();
  });

  it("formats paise as INR", () => {
    expect(formatINR(125050)).toContain("1,251");
    expect(formatINRExact(125050)).toContain("1,250.50");
  });

  it("never returns a negative balance", () => {
    expect(
      feeBalance({ totalPaise: 100000, discountPaise: 0, finePaise: 0, paidPaise: 120000 }),
    ).toBe(0);
    expect(
      feeBalance({ totalPaise: 100000, discountPaise: 10000, finePaise: 500, paidPaise: 40000 }),
    ).toBe(50500);
  });

  it("writes Indian amounts in words", () => {
    expect(amountInWords(125050)).toBe("One Thousand Two Hundred Fifty Rupees and Fifty Paise Only");
    expect(amountInWords(0)).toBe("Zero Rupees Only");
  });
});
