import { describe, expect, it } from "vitest";
import { csvEscape, percent, toCsv, toDateInput } from "../format";

describe("format", () => {
  it("escapes CSV commas, quotes and newlines", () => {
    expect(csvEscape("plain")).toBe("plain");
    expect(csvEscape("a,b")).toBe('"a,b"');
    expect(csvEscape('He said "hi"')).toBe('"He said ""hi"""');
    expect(csvEscape("line\nbreak")).toBe('"line\nbreak"');
    expect(csvEscape(null)).toBe("");
  });

  it("builds a CRLF CSV with a header", () => {
    const csv = toCsv(["Name", "Amount"], [["Aarav", 1500], ["Diya, S", 750]]);
    expect(csv).toBe('Name,Amount\r\nAarav,1500\r\n"Diya, S",750\r\n');
  });

  it("rounds percentages and handles zero totals", () => {
    expect(percent(3, 4)).toBe(75);
    expect(percent(1, 3)).toBe(33);
    expect(percent(0, 0)).toBe(0);
  });

  it("formats dates in the IST calendar day", () => {
    expect(toDateInput(new Date("2026-12-31T20:00:00Z"))).toBe("2027-01-01");
  });
});
