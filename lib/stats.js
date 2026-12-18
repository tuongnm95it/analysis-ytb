const DAY_MS = 86_400_000;

export function dateAtPacific(value) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date(value));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function addDays(date, amount) {
  const next = new Date(`${date}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + amount);
  return next.toISOString().slice(0, 10);
}

export function daysBetween(start, end) {
  return Math.round((Date.parse(`${end}T12:00:00Z`) - Date.parse(`${start}T12:00:00Z`)) / DAY_MS);
}

export function reportRows(report) {
  const names = (report.columnHeaders || []).map((column) => column.name);
  return (report.rows || []).map((row) =>
    Object.fromEntries(names.map((name, index) => [name, row[index]]))
  );
}

export function sumMetrics(rows, start, end) {
  const total = { views: 0, estimatedMinutesWatched: 0, subscribersGained: 0 };
  for (const row of rows) {
    if (row.day < start || row.day > end) continue;
    for (const name of Object.keys(total)) total[name] += Number(row[name] || 0);
  }
  return total;
}

export function channelWindow(rows, end, length) {
  const start = addDays(end, 1 - length);
  const priorEnd = addDays(start, -1);
  const priorStart = addDays(priorEnd, 1 - length);
  return {
    start,
    end,
    current: sumMetrics(rows, start, end),
    previous: sumMetrics(rows, priorStart, priorEnd),
    daily: Array.from({ length }, (_, index) => {
      const day = addDays(start, index);
      const row = rows.find((item) => item.day === day);
      return { day, views: Number(row?.views || 0), estimatedMinutesWatched: Number(row?.estimatedMinutesWatched || 0), subscribersGained: Number(row?.subscribersGained || 0) };
    })
  };
}

export function cumulativeViews(rows, publishedDay, length) {
  const viewsByDay = new Map(rows.map((row) => [row.day, Number(row.views || 0)]));
  let total = 0;
  const values = [0];
  for (let index = 0; index < length; index += 1) {
    total += viewsByDay.get(addDays(publishedDay, index)) || 0;
    values.push(total);
  }
  return values;
}

export function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function medianSeries(series, length) {
  if (!series.length) return null;
  return Array.from({ length: length + 1 }, (_, index) => median(series.map((values) => values[index])));
}

export function percentChange(current, previous) {
  if (!previous) return null;
  return Math.round(((current - previous) / previous) * 100);
}
