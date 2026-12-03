import { describe, it, expect } from "vitest";
import { parseNamedMonthDate } from "@/lib/ai/gemini";

describe("deterministic named-month date parsing", () => {
  it.each([
    ["chawal ki fasal 20 August 2025 ko selab se doob gayi", "2025-08-20"],
    ["flood on 3rd sep, 2025", "2025-09-03"],
    ["August 28 2025 ko pani aya", "2025-08-28"],
    ["میری فصل 22 اگست 2025 کو ڈوب گئی", "2025-08-22"],
  ])("%s", (text, iso) => expect(parseNamedMonthDate(text)).toBe(iso));

  it("does not guess without a year", () => {
    expect(parseNamedMonthDate("20 August ko selab aya")).toBeNull();
  });
});
