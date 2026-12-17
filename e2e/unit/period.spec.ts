import { expect, test } from "@playwright/test";

import {
  filterByPeriod,
  inPeriod,
  parsePeriod,
  periodYear,
  periodYears,
  withPeriod,
  yearPeriod,
} from "@/lib/riders/period";

/**
 * U-PERIOD — which rows 穿越時光 and 野馬足跡 keep for a 時間範圍.
 *
 * The way this fails is silently: a range that drops the boundary month, a
 * cross-year range compared as numbers instead of months, or a year-only race
 * vanishing from the year it was run. Every one of those still renders a
 * plausible page, so the rule is pinned here rather than by looking.
 */

const row = (year: number, sortDay?: string) => ({ year, sortDay });

test("U-PERIOD-1: a cross-year range keeps both boundary months and nothing outside them", () => {
  const period = { from: "2025-01", to: "2026-10" };
  expect(inPeriod(row(2024, "2024-12-31"), period)).toBe(false);
  expect(inPeriod(row(2025, "2025-01-01"), period)).toBe(true);
  expect(inPeriod(row(2025, "2025-12-15"), period)).toBe(true);
  expect(inPeriod(row(2026, "2026-10-31"), period)).toBe(true);
  expect(inPeriod(row(2026, "2026-11-01"), period)).toBe(false);
});

test("U-PERIOD-2: a race known only by year stays in any period that touches that year", () => {
  const period = { from: "2025-06", to: "2026-03" };
  expect(inPeriod(row(2025), period)).toBe(true);
  expect(inPeriod(row(2026), period)).toBe(true);
  expect(inPeriod(row(2024), period)).toBe(false);
  expect(inPeriod(row(2027), period)).toBe(false);
});

test("U-PERIOD-3: one open end is unbounded on that side", () => {
  expect(inPeriod(row(1999, "1999-01-01"), { to: "2025-12" })).toBe(true);
  expect(inPeriod(row(2026, "2026-01-01"), { to: "2025-12" })).toBe(false);
  expect(inPeriod(row(2030, "2030-01-01"), { from: "2026-01" })).toBe(true);
});

test("U-PERIOD-4: a malformed address shows everything, and reversed ends are swapped", () => {
  expect(parsePeriod({ from: "2025-13", to: "26-10" })).toEqual({});
  expect(parsePeriod({ from: ["2025-01"], to: "" })).toEqual({});
  expect(parsePeriod({ from: "2026-10", to: "2025-01" })).toEqual({ from: "2025-01", to: "2026-10" });
  expect(parsePeriod(new URLSearchParams("from=2025-01"))).toEqual({ from: "2025-01" });

  const rows = [row(2024, "2024-05-01"), row(2026, "2026-05-01")];
  expect(filterByPeriod(rows, parsePeriod({ from: "nonsense" }))).toEqual(rows);
});

test("U-PERIOD-5: a year shortcut is exactly January to December, and lights up only for that", () => {
  expect(yearPeriod(2026)).toEqual({ from: "2026-01", to: "2026-12" });
  expect(periodYear(yearPeriod(2026))).toBe(2026);
  expect(periodYear({ from: "2026-01", to: "2026-11" })).toBeUndefined();
  expect(periodYear({ from: "2025-01", to: "2026-12" })).toBeUndefined();
  expect(periodYears([row(2024), row(2026), row(2024), row(2025)])).toEqual([2026, 2025, 2024]);
});

test("U-PERIOD-6: links between the two pages keep the period and the query already there", () => {
  const period = { from: "2025-01", to: "2026-10" };
  expect(withPeriod("/riders/timeline?view=single", period)).toBe(
    "/riders/timeline?view=single&from=2025-01&to=2026-10",
  );
  expect(withPeriod("/riders/footprints", {})).toBe("/riders/footprints");
});
