import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";
import { THRESHOLDS } from "@/config/thresholds";

describe("thresholds config parity", () => {
  it("matches config/thresholds.yaml exactly", () => {
    const raw = fs.readFileSync(
      path.join(process.cwd(), "config", "thresholds.yaml"),
      "utf-8"
    );
    const parsed = yaml.load(raw);
    expect(parsed).toEqual(THRESHOLDS);
  });
});
