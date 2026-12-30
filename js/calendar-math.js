const DAY_MS = 86400000;
const ISO_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function toISODate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function fromISODate(value) {
  if (typeof value !== "string") return null;
  const match = ISO_PATTERN.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return date;
}

export function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function sameDay(a, b) {
  if (!a || !b) return false;
  return startOfDay(a).getTime() === startOfDay(b).getTime();
}

export function addMonths(year, monthIndex, delta) {
  const total = year * 12 + monthIndex + delta;
  return { year: Math.floor(total / 12), month: ((total % 12) + 12) % 12 };
}

export function selectRangeDay(draft, day) {
  if (!draft || draft.start == null || draft.end != null) {
    return { start: day, end: null };
  }
  const startDay = startOfDay(draft.start);
  if (day < startDay) {
    return { start: day, end: startDay };
  }
  return { start: startDay, end: day };
}

export function rangeDayCount(start, end) {
  if (!start || !end) return 0;
  const startDay = startOfDay(start).getTime();
  const endDay = startOfDay(end).getTime();
  if (endDay < startDay) return 0;
  return Math.round((endDay - startDay) / DAY_MS) + 1;
}

export function buildMonthCells(year, month, minDate, maxDate) {
  const first = new Date(year, month, 1);
  const firstYear = first.getFullYear();
  const firstMonth = first.getMonth();
  const leadingDays = (first.getDay() + 6) % 7;
  const minDay = startOfDay(minDate).getTime();
  const maxDay = startOfDay(maxDate).getTime();
  const cells = [];

  for (let i = 0; i < 42; i += 1) {
    const date = new Date(firstYear, firstMonth, 1 - leadingDays + i);
    const time = date.getTime();
    cells.push({
      date,
      iso: toISODate(date),
      inMonth: date.getFullYear() === firstYear && date.getMonth() === firstMonth,
      disabled: time < minDay || time > maxDay
    });
  }
  return cells;
}

export function clampViewMonth(year, month, minDate, maxDate, monthCount = 2) {
  const minIndex = minDate.getFullYear() * 12 + minDate.getMonth();
  const maxIndex = maxDate.getFullYear() * 12 + maxDate.getMonth();
  const span = maxIndex - minIndex + 1;
  const viewIndex = year * 12 + month;
  const low = minIndex;
  const high = span >= monthCount ? maxIndex - (monthCount - 1) : maxIndex;
  const clamped = Math.min(Math.max(viewIndex, low), high);
  return { year: Math.floor(clamped / 12), month: ((clamped % 12) + 12) % 12 };
}

export function computePeriodRange(period, minDate, maxDate) {
  const from = new Date(maxDate);
  const to = new Date(maxDate);
  if (period === "3m") from.setMonth(from.getMonth() - 2, 1);
  if (period === "6m") from.setMonth(from.getMonth() - 5, 1);
  if (period === "1y") from.setMonth(from.getMonth() - 11, 1);
  if (period === "ytd") from.setMonth(0, 1);
  if (period === "all") from.setTime(minDate.getTime());
  return { from: from < minDate ? startOfDay(minDate) : from, to };
}
