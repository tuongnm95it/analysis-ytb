import test from "node:test";
import assert from "node:assert/strict";
import { addDays, channelWindow, cumulativeViews, dateAtPacific, daysBetween, medianSeries, percentChange, reportRows } from "../lib/stats.js";

test("Pacific dates stay correct around midnight and daylight saving changes", () => {
  assert.equal(dateAtPacific("2026-12-18T07:30:00Z"), "2026-12-17");
  assert.equal(dateAtPacific("2026-12-18T08:30:00Z"), "2026-12-18");
  assert.equal(addDays("2026-03-08", 1), "2026-03-09");
  assert.equal(daysBetween("2026-03-07", "2026-03-10"), 3);
});

test("report parsing uses header names and period comparisons exclude the current period", () => {
  const rows = reportRows({
    columnHeaders: [{ name: "subscribersGained" }, { name: "day" }, { name: "views" }, { name: "estimatedMinutesWatched" }],
    rows: [[1, "2026-12-14", 3, 60], [2, "2026-12-15", 5, 120], [3, "2026-12-16", 10, 180], [4, "2026-12-17", 20, 240]]
  });
  const result = channelWindow(rows, "2026-12-17", 2);
  assert.equal(result.start, "2026-12-16");
  assert.deepEqual(result.current, { views: 30, estimatedMinutesWatched: 420, subscribersGained: 7 });
  assert.deepEqual(result.previous, { views: 8, estimatedMinutesWatched: 180, subscribersGained: 3 });
  assert.deepEqual(result.daily.map((day) => day.views), [10, 20]);
});

test("video curves include zero-view days and compare at equal age", () => {
  const first = cumulativeViews([{ day: "2026-12-11", views: 8 }, { day: "2026-12-13", views: 4 }], "2026-12-11", 3);
  const second = cumulativeViews([{ day: "2026-12-11", views: 2 }, { day: "2026-12-12", views: 4 }], "2026-12-11", 3);
  assert.deepEqual(first, [0, 8, 8, 12]);
  assert.deepEqual(second, [0, 2, 6, 6]);
  assert.deepEqual(medianSeries([first, second], 3), [0, 5, 7, 9]);
});

test("percentage comparison does not invent 100% when prior period is zero", () => {
  assert.equal(percentChange(10, 0), null);
  assert.equal(percentChange(15, 10), 50);
  assert.equal(percentChange(5, 10), -50);
});
