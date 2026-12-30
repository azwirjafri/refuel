import test from "node:test";
import assert from "node:assert/strict";
import {
  toISODate,
  fromISODate,
  startOfDay,
  sameDay,
  addMonths,
  selectRangeDay,
  rangeDayCount,
  buildMonthCells,
  clampViewMonth,
  computePeriodRange
} from "../js/calendar-math.js";

test("toISODate formats local calendar dates without UTC shift", () => {
  const d = new Date(2026, 0, 5, 23, 59, 0);
  assert.equal(toISODate(d), "2026-01-05");
  assert.equal(toISODate(new Date(2026, 11, 31)), "2026-12-31");
  assert.equal(toISODate(new Date(2026, 8, 1)), "2026-09-01");
});

test("fromISODate returns local midnight and round-trips toISODate", () => {
  const d = fromISODate("2026-07-31");
  assert.ok(d instanceof Date);
  assert.equal(d.getFullYear(), 2026);
  assert.equal(d.getMonth(), 6);
  assert.equal(d.getDate(), 31);
  assert.equal(d.getHours(), 0);
  assert.equal(d.getMinutes(), 0);
  assert.equal(toISODate(d), "2026-07-31");
});

test("fromISODate rejects invalid or malformed values", () => {
  for (const bad of ["", "abc", null, undefined, 20260101, "2026-1-5", "2026/01/05", "2026-02-29", "2026-13-01", "2026-00-10", "2026-01-32", "2026-01-01T00:00:00Z"]) {
    assert.equal(fromISODate(bad), null, `expected null for ${String(bad)}`);
  }
  assert.ok(fromISODate("2024-02-29") instanceof Date);
});

test("startOfDay and sameDay compare local calendar days only", () => {
  const morning = new Date(2026, 3, 10, 8, 30);
  const night = new Date(2026, 3, 10, 23, 15);
  assert.equal(startOfDay(night).getTime(), new Date(2026, 3, 10).getTime());
  assert.equal(sameDay(morning, night), true);
  assert.equal(sameDay(morning, new Date(2026, 3, 11)), false);
  assert.equal(sameDay(null, night), false);
  assert.equal(sameDay(null, null), false);
});

test("addMonths handles negative deltas and year rollovers", () => {
  assert.deepEqual(addMonths(2026, 0, -1), { year: 2025, month: 11 });
  assert.deepEqual(addMonths(2026, 11, 2), { year: 2027, month: 1 });
  assert.deepEqual(addMonths(2026, 5, -18), { year: 2024, month: 11 });
  assert.deepEqual(addMonths(2026, 5, 0), { year: 2026, month: 5 });
});

test("selectRangeDay builds ordered ranges and restarts after completion", () => {
  const d10 = new Date(2026, 5, 10, 12, 0);
  const d5 = new Date(2026, 5, 5);
  const d20 = new Date(2026, 5, 20);

  const fresh = selectRangeDay({ start: null, end: null }, d10);
  assert.equal(toISODate(fresh.start), "2026-06-10");
  assert.equal(fresh.end, null);

  const earlier = selectRangeDay(fresh, d5);
  assert.equal(toISODate(earlier.start), "2026-06-05");
  assert.equal(toISODate(earlier.end), "2026-06-10");
  assert.equal(rangeDayCount(earlier.start, earlier.end), 6);

  const later = selectRangeDay(fresh, d20);
  assert.equal(toISODate(later.start), "2026-06-10");
  assert.equal(toISODate(later.end), "2026-06-20");
  assert.equal(rangeDayCount(later.start, later.end), 11);

  const restarted = selectRangeDay(later, d5);
  assert.equal(toISODate(restarted.start), "2026-06-05");
  assert.equal(restarted.end, null);

  const sameDayResult = selectRangeDay({ start: new Date(2026, 5, 10, 9, 0), end: null }, new Date(2026, 5, 10, 18, 0));
  assert.equal(toISODate(sameDayResult.start), "2026-06-10");
  assert.equal(toISODate(sameDayResult.end), "2026-06-10");
  assert.equal(rangeDayCount(sameDayResult.start, sameDayResult.end), 1);
});

test("rangeDayCount is inclusive and handles incomplete or reversed inputs", () => {
  assert.equal(rangeDayCount(null, new Date(2026, 5, 10)), 0);
  assert.equal(rangeDayCount(new Date(2026, 5, 10), null), 0);
  assert.equal(rangeDayCount(null, null), 0);
  assert.equal(rangeDayCount(new Date(2026, 1, 26), new Date(2026, 2, 3)), 6);
  assert.equal(rangeDayCount(new Date(2026, 5, 20), new Date(2026, 5, 10)), 0);
});

test("buildMonthCells returns 42 Monday-first cells with correct boundaries for Feb 2026", () => {
  const minDate = new Date(2026, 1, 5, 14, 30);
  const maxDate = new Date(2026, 1, 25, 9, 0);
  const cells = buildMonthCells(2026, 1, minDate, maxDate);

  assert.equal(cells.length, 42);
  assert.equal(cells[0].iso, "2026-01-26");
  assert.equal(cells[0].date.getDay(), 1);
  assert.equal(cells[0].inMonth, false);
  assert.equal(cells[0].disabled, true);
  assert.equal(cells[6].iso, "2026-02-01");
  assert.equal(cells[6].inMonth, true);

  const minCell = cells.find(c => c.iso === "2026-02-05");
  const beforeMin = cells.find(c => c.iso === "2026-02-04");
  const maxCell = cells.find(c => c.iso === "2026-02-25");
  const afterMax = cells.find(c => c.iso === "2026-02-26");
  assert.equal(minCell.disabled, false);
  assert.equal(beforeMin.disabled, true);
  assert.equal(maxCell.disabled, false);
  assert.equal(afterMax.disabled, true);

  const spillover = cells.filter(c => !c.inMonth);
  assert.ok(spillover.every(c => c.iso.slice(0, 7) !== "2026-02"));
  assert.equal(cells[41].iso, "2026-03-08");
});

test("buildMonthCells enables boundary days even when minDate/maxDate have non-midnight times", () => {
  const cells = buildMonthCells(2026, 6, new Date(2026, 6, 1, 23, 59), new Date(2026, 6, 31, 0, 0));
  assert.equal(cells.find(c => c.iso === "2026-07-01").disabled, false);
  assert.equal(cells.find(c => c.iso === "2026-07-31").disabled, false);
  assert.equal(cells.find(c => c.iso === "2026-06-30").disabled, true);
  assert.equal(cells.find(c => c.iso === "2026-08-01").disabled, true);
});

test("clampViewMonth clamps below min month and above max month minus monthCount - 1", () => {
  const minDate = new Date(2025, 2, 15);
  const maxDate = new Date(2026, 6, 20);

  assert.deepEqual(clampViewMonth(2024, 11, minDate, maxDate), { year: 2025, month: 2 });
  assert.deepEqual(clampViewMonth(2027, 0, minDate, maxDate), { year: 2026, month: 5 });
  assert.deepEqual(clampViewMonth(2026, 3, minDate, maxDate), { year: 2026, month: 3 });
  assert.deepEqual(clampViewMonth(2027, 0, minDate, maxDate, 1), { year: 2026, month: 6 });
});

test("clampViewMonth handles spans narrower than monthCount", () => {
  const minDate = new Date(2026, 6, 5);
  const maxDate = new Date(2026, 6, 25);
  assert.deepEqual(clampViewMonth(2026, 1, minDate, maxDate), { year: 2026, month: 6 });
  assert.deepEqual(clampViewMonth(2026, 11, minDate, maxDate), { year: 2026, month: 6 });

  const twoMonthMin = new Date(2026, 5, 5);
  assert.deepEqual(clampViewMonth(2026, 0, twoMonthMin, maxDate), { year: 2026, month: 5 });
  assert.deepEqual(clampViewMonth(2026, 9, twoMonthMin, maxDate), { year: 2026, month: 5 });
  assert.deepEqual(clampViewMonth(2026, 9, twoMonthMin, maxDate, 1), { year: 2026, month: 6 });
});

test("computePeriodRange matches existing period preset logic", () => {
  const minDate = new Date(2024, 0, 15, 8, 0);
  const maxDate = new Date(2026, 6, 31);

  const oneYear = computePeriodRange("1y", minDate, maxDate);
  // 11 months before Jul 2026 is Aug 2025 (matches js/app.js setMonth(getMonth() - 11, 1)).
  assert.equal(toISODate(oneYear.from), "2025-08-01");
  assert.equal(toISODate(oneYear.to), "2026-07-31");

  const clamped = computePeriodRange("1y", new Date(2025, 7, 20), maxDate);
  assert.equal(toISODate(clamped.from), "2025-08-20");
  assert.equal(toISODate(clamped.to), "2026-07-31");

  assert.equal(toISODate(computePeriodRange("3m", minDate, maxDate).from), "2026-05-01");
  assert.equal(toISODate(computePeriodRange("6m", minDate, maxDate).from), "2026-02-01");
  assert.equal(toISODate(computePeriodRange("ytd", minDate, maxDate).from), "2026-01-01");
  assert.equal(toISODate(computePeriodRange("all", minDate, maxDate).from), "2024-01-15");
  assert.equal(computePeriodRange("all", minDate, maxDate).to.getTime(), maxDate.getTime());
});
