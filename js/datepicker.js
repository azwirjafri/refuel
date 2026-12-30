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
} from "./calendar-math.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];
const PRESETS = [
  { period: "3m", label: "3 months" },
  { period: "6m", label: "6 months" },
  { period: "ytd", label: "Year to date" },
  { period: "1y", label: "1 year" },
  { period: "all", label: "All time" }
];

const shortFormat = new Intl.DateTimeFormat("en-MY", {
  day: "numeric",
  month: "short",
  year: "numeric"
});
const longFormat = new Intl.DateTimeFormat("en-MY", {
  day: "numeric",
  month: "long",
  year: "numeric"
});

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function createChevron(direction) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "16");
  svg.setAttribute("height", "16");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  const path = document.createElementNS(SVG_NS, "path");
  path.setAttribute("d", direction === "prev" ? "M15 18l-6-6 6-6" : "M9 18l6-6-6-6");
  svg.appendChild(path);
  return svg;
}

function addDays(date, delta) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + delta);
}

function shiftMonthsClamped(date, deltaMonths) {
  const target = addMonths(date.getFullYear(), date.getMonth(), deltaMonths);
  const daysInMonth = new Date(target.year, target.month + 1, 0).getDate();
  return new Date(target.year, target.month, Math.min(date.getDate(), daysInMonth));
}

function monthIndexOf(year, month) {
  return year * 12 + month;
}

export function createDateRangePicker({
  trigger,
  popover,
  fromInput,
  toInput,
  getBounds,
  getRecordDates,
  getActivePeriod,
  onApply
}) {
  let openState = false;
  let draftStart = null;
  let draftEnd = null;
  let hoverDate = null;
  let focusIso = null;
  let leftView = { year: new Date().getFullYear(), month: 0 };

  function boundsDays() {
    const bounds = getBounds();
    let minDate = startOfDay(bounds.minDate);
    let maxDate = startOfDay(bounds.maxDate);
    if (maxDate < minDate) maxDate = minDate;
    return { minDate, maxDate };
  }

  function clampDay(date, minDay, maxDay) {
    if (date < minDay) return minDay;
    if (date > maxDay) return maxDay;
    return startOfDay(date);
  }

  function readInputsDraft() {
    const { minDate, maxDate } = boundsDays();
    const start = clampDay(fromISODate(fromInput.value) || minDate, minDate, maxDate);
    const end = clampDay(fromISODate(toInput.value) || maxDate, minDate, maxDate);
    return { start, end };
  }

  function computeInitialLeftMonth(start, end) {
    const { minDate, maxDate } = boundsDays();
    const startIdx = monthIndexOf(start.getFullYear(), start.getMonth());
    let candidateIdx = startIdx;
    if (end) {
      const endIdx = monthIndexOf(end.getFullYear(), end.getMonth());
      if (endIdx < startIdx || endIdx > startIdx + 1) {
        const prevOfEnd = addMonths(end.getFullYear(), end.getMonth(), -1);
        candidateIdx = Math.min(startIdx, monthIndexOf(prevOfEnd.year, prevOfEnd.month));
      }
    }
    const candidateYear = Math.floor(candidateIdx / 12);
    const candidateMonth = ((candidateIdx % 12) + 12) % 12;
    return clampViewMonth(candidateYear, candidateMonth, minDate, maxDate, 2);
  }

  function applyPreset(period) {
    const bounds = getBounds();
    const { from, to } = computePeriodRange(period, bounds.minDate, bounds.maxDate);
    try {
      if (typeof onApply === "function") {
        onApply({ fromIso: toISODate(from), toIso: toISODate(to), period });
      }
    } finally {
      closeAndFocusTrigger();
    }
  }

  function applyDraft() {
    if (!draftStart || !draftEnd) return;
    const fromIso = toISODate(draftStart);
    const toIso = toISODate(draftEnd);
    try {
      if (typeof onApply === "function") {
        onApply({ fromIso, toIso, period: null });
      }
    } finally {
      closeAndFocusTrigger();
    }
  }

  function syncPresetPressed() {
    const activePeriod = typeof getActivePeriod === "function" ? getActivePeriod() : null;
    const buttons = popover.querySelectorAll(".dp-preset");
    for (const button of buttons) {
      button.setAttribute("aria-pressed", activePeriod === button.dataset.period ? "true" : "false");
    }
  }

  function focusDayButton(iso) {
    const buttons = popover.querySelectorAll("button.dp-day[data-iso]");
    let firstEnabled = null;
    for (const button of buttons) {
      if (button.disabled) continue;
      if (!firstEnabled) firstEnabled = button;
      if (iso && button.getAttribute("data-iso") === iso) {
        button.focus({ preventScroll: true });
        return;
      }
    }
    if (firstEnabled) firstEnabled.focus({ preventScroll: true });
  }

  function captureFocusSpec() {
    const active = document.activeElement;
    if (!active || !popover.contains(active)) return null;
    if (active.classList.contains("dp-day")) {
      return { kind: "day", iso: active.getAttribute("data-iso") };
    }
    if (active.classList.contains("dp-prev")) {
      return { kind: "selector", selector: ".dp-prev" };
    }
    if (active.classList.contains("dp-next")) {
      return { kind: "selector", selector: ".dp-next" };
    }
    if (active.tagName === "SELECT") {
      const sections = popover.querySelectorAll("section.dp-month");
      for (let i = 0; i < sections.length; i += 1) {
        if (sections[i].contains(active)) {
          const className = active.classList.contains("dp-month-select")
            ? "dp-month-select"
            : "dp-year-select";
          return { kind: "select", sectionIndex: i, className };
        }
      }
    }
    if (active.classList.contains("dp-preset") && active.dataset.period) {
      return { kind: "selector", selector: `.dp-preset[data-period="${active.dataset.period}"]` };
    }
    return null;
  }

  function restoreFocus(spec) {
    if (!spec) return;
    if (spec.kind === "day") {
      focusDayButton(focusIso || spec.iso);
      return;
    }
    if (spec.kind === "select") {
      const section = popover.querySelectorAll("section.dp-month")[spec.sectionIndex];
      const select = section ? section.querySelector(`.${spec.className}`) : null;
      if (select && !select.disabled) {
        select.focus({ preventScroll: true });
        return;
      }
      const fallbackSelect = section ? section.querySelector(".dp-month-select") : null;
      if (fallbackSelect && !fallbackSelect.disabled) {
        fallbackSelect.focus({ preventScroll: true });
        return;
      }
      focusDayButton(focusIso);
      return;
    }
    if (spec.kind === "selector") {
      const target = popover.querySelector(spec.selector);
      if (target && !target.disabled) {
        target.focus({ preventScroll: true });
        return;
      }
      if (spec.selector === ".dp-prev" || spec.selector === ".dp-next") {
        const nav = popover.querySelector(spec.selector);
        const section = nav ? nav.closest("section.dp-month") : null;
        const monthSelect = section ? section.querySelector(".dp-month-select") : null;
        if (monthSelect && !monthSelect.disabled) {
          monthSelect.focus({ preventScroll: true });
          return;
        }
        const enabledNav = popover.querySelector(".dp-nav:not(:disabled)");
        if (enabledNav) {
          enabledNav.focus({ preventScroll: true });
          return;
        }
      }
      focusDayButton(focusIso);
    }
  }

  function summaryText() {
    if (draftStart && draftEnd) {
      return `${shortFormat.format(draftStart)} – ${shortFormat.format(draftEnd)} · ${rangeDayCount(draftStart, draftEnd)} days`;
    }
    if (draftStart) return "Select end date";
    return "Start date – end date";
  }

  function buildSelects(view, side, minYear, maxYear, onMonthChange, onYearChange) {
    const monthSelect = el("select", "dp-month-select");
    monthSelect.setAttribute("aria-label", side === "left" ? "First calendar month" : "Second calendar month");
    for (let m = 0; m < 12; m += 1) {
      const option = el("option", "", MONTH_NAMES[m]);
      option.value = String(m);
      monthSelect.appendChild(option);
    }
    monthSelect.value = String(view.month);
    monthSelect.addEventListener("change", () => onMonthChange(Number(monthSelect.value), side));

    const yearSelect = el("select", "dp-year-select");
    yearSelect.setAttribute("aria-label", side === "left" ? "First calendar year" : "Second calendar year");
    for (let y = minYear; y <= maxYear; y += 1) {
      const option = el("option", "", String(y));
      option.value = String(y);
      yearSelect.appendChild(option);
    }
    yearSelect.value = String(view.year);
    yearSelect.addEventListener("change", () => onYearChange(Number(yearSelect.value), Number(monthSelect.value), side));

    return { monthSelect, yearSelect };
  }

  function buildMonthSection(view, side, context) {
    const { minDate, maxDate, recordDates, prevDisabled, nextDisabled, loTime, hiTime, hasBand } = context;
    const section = el("section", "dp-month");
    const head = el("div", "dp-month-head");

    const onMonthChange = (month, which) => {
      if (which === "left") {
        leftView = clampViewMonth(leftView.year, month, minDate, maxDate, 2);
      } else {
        const shifted = addMonths(view.year, month, -1);
        leftView = clampViewMonth(shifted.year, shifted.month, minDate, maxDate, 2);
      }
      render();
    };
    const onYearChange = (year, month, which) => {
      if (which === "left") {
        leftView = clampViewMonth(year, month, minDate, maxDate, 2);
      } else {
        const shifted = addMonths(year, month, -1);
        leftView = clampViewMonth(shifted.year, shifted.month, minDate, maxDate, 2);
      }
      render();
    };

    const { monthSelect, yearSelect } = buildSelects(
      view,
      side,
      minDate.getFullYear(),
      maxDate.getFullYear(),
      onMonthChange,
      onYearChange
    );

    if (side === "left") {
      const prevBtn = el("button", "dp-nav dp-prev");
      prevBtn.type = "button";
      prevBtn.setAttribute("aria-label", "Previous month");
      prevBtn.disabled = prevDisabled;
      prevBtn.appendChild(createChevron("prev"));
      head.append(prevBtn, monthSelect, yearSelect);
    } else {
      const nextBtn = el("button", "dp-nav dp-next");
      nextBtn.type = "button";
      nextBtn.setAttribute("aria-label", "Next month");
      nextBtn.disabled = nextDisabled;
      nextBtn.appendChild(createChevron("next"));
      head.append(monthSelect, yearSelect, nextBtn);
    }

    const weekdays = el("div", "dp-weekdays");
    for (const label of WEEKDAYS) {
      weekdays.appendChild(el("span", "", label));
    }

    const grid = el("div", "dp-grid");
    const cells = buildMonthCells(view.year, view.month, minDate, maxDate);
    for (const cell of cells) {
      const cellEl = el("div", "dp-cell");
      if (!cell.inMonth) {
        const empty = el("span", "dp-day-empty");
        empty.setAttribute("aria-hidden", "true");
        cellEl.appendChild(empty);
        grid.appendChild(cellEl);
        continue;
      }

      const button = el("button", "dp-day", String(cell.date.getDate()));
      button.type = "button";
      button.setAttribute("data-iso", cell.iso);
      button.setAttribute("aria-label", longFormat.format(cell.date));
      if (cell.disabled) button.disabled = true;

      const time = startOfDay(cell.date).getTime();
      const isStart = Boolean(draftStart) && sameDay(cell.date, draftStart);
      const isEnd = Boolean(draftEnd) && sameDay(cell.date, draftEnd);
      if (isStart) button.classList.add("is-start");
      if (isEnd) button.classList.add("is-end");

      if (hasBand) {
        if (time > loTime && time < hiTime) {
          cellEl.classList.add("is-band");
          button.classList.add("is-in-range");
        }
        if (time === loTime) cellEl.classList.add("is-band-left");
        if (time === hiTime) cellEl.classList.add("is-band-right");
      }

      if (draftStart && !draftEnd && hoverDate && sameDay(cell.date, hoverDate)) {
        button.classList.add("is-preview");
      }
      if (recordDates && typeof recordDates.has === "function" && recordDates.has(cell.iso)) {
        button.classList.add("has-record");
      }

      button.setAttribute("aria-pressed", isStart || isEnd ? "true" : "false");
      button.setAttribute("tabindex", cell.iso === context.focusCandidateIso ? "0" : "-1");
      cellEl.appendChild(button);
      grid.appendChild(cellEl);
    }

    section.append(head, weekdays, grid);
    return section;
  }

  function render() {
    const focusSpec = captureFocusSpec();
    const { minDate, maxDate } = boundsDays();
    const leftCells = buildMonthCells(leftView.year, leftView.month, minDate, maxDate);
    const rightView = addMonths(leftView.year, leftView.month, 1);
    const rightCells = buildMonthCells(rightView.year, rightView.month, minDate, maxDate);
    const allCells = leftCells.concat(rightCells);
    const focusTarget =
      allCells.find((c) => c.inMonth && !c.disabled && c.iso === focusIso) ||
      allCells.find((c) => c.inMonth && !c.disabled) ||
      null;
    const focusCandidateIso = focusTarget ? focusTarget.iso : null;

    const minLeft = clampViewMonth(minDate.getFullYear(), minDate.getMonth(), minDate, maxDate, 2);
    const maxLeft = clampViewMonth(maxDate.getFullYear(), maxDate.getMonth(), minDate, maxDate, 2);
    const leftIdx = monthIndexOf(leftView.year, leftView.month);
    const prevDisabled = leftIdx <= monthIndexOf(minLeft.year, minLeft.month);
    const nextDisabled = leftIdx >= monthIndexOf(maxLeft.year, maxLeft.month);

    const rawEnd = draftEnd || hoverDate;
    const hasBand = Boolean(draftStart && rawEnd && !sameDay(draftStart, rawEnd));
    let loTime = 0;
    let hiTime = 0;
    if (hasBand) {
      const a = startOfDay(draftStart).getTime();
      const b = startOfDay(rawEnd).getTime();
      loTime = Math.min(a, b);
      hiTime = Math.max(a, b);
    }

    const recordDates = typeof getRecordDates === "function" ? getRecordDates() : null;
    const context = {
      minDate,
      maxDate,
      recordDates,
      prevDisabled,
      nextDisabled,
      loTime,
      hiTime,
      hasBand,
      focusCandidateIso
    };

    const body = el("div", "dp-body");
    const presetsNav = el("nav", "dp-presets");
    presetsNav.setAttribute("aria-label", "Quick ranges");
    const activePeriod = typeof getActivePeriod === "function" ? getActivePeriod() : null;
    for (const preset of PRESETS) {
      const button = el("button", "dp-preset", preset.label);
      button.type = "button";
      button.setAttribute("data-period", preset.period);
      button.setAttribute("aria-pressed", activePeriod === preset.period ? "true" : "false");
      presetsNav.appendChild(button);
    }

    const calendars = el("div", "dp-calendars");
    calendars.appendChild(buildMonthSection(leftView, "left", context));
    calendars.appendChild(buildMonthSection(rightView, "right", context));

    body.append(presetsNav, calendars);

    const footer = el("div", "dp-footer");
    footer.appendChild(el("span", "dp-draft-summary", summaryText()));
    const actions = el("div", "dp-footer-actions");
    const cancelBtn = el("button", "dp-cancel", "Cancel");
    cancelBtn.type = "button";
    cancelBtn.addEventListener("click", () => {
      closeAndFocusTrigger();
    });
    const applyBtn = el("button", "dp-apply", "Apply range");
    applyBtn.type = "button";
    applyBtn.disabled = !(draftStart && draftEnd);
    applyBtn.addEventListener("click", () => {
      if (!applyBtn.disabled) applyDraft();
    });
    actions.append(cancelBtn, applyBtn);
    footer.appendChild(actions);

    popover.replaceChildren(body, footer);
    restoreFocus(focusSpec);
  }

  function onDocumentPointerDown(event) {
    const target = event.target;
    if (!target) return;
    if (!popover.contains(target) && !trigger.contains(target)) {
      close();
    }
  }

  function onDocumentKeyDown(event) {
    if (event.key === "Escape") {
      event.preventDefault();
      closeAndFocusTrigger();
    }
  }

  function onPopoverClick(event) {
    const target = event.target;
    if (!target || typeof target.closest !== "function") return;

    const presetBtn = target.closest(".dp-preset");
    if (presetBtn && popover.contains(presetBtn)) {
      applyPreset(presetBtn.dataset.period);
      return;
    }

    const prevBtn = target.closest(".dp-prev");
    if (prevBtn && popover.contains(prevBtn)) {
      if (prevBtn.disabled) return;
      const { minDate, maxDate } = boundsDays();
      const shifted = addMonths(leftView.year, leftView.month, -1);
      leftView = clampViewMonth(shifted.year, shifted.month, minDate, maxDate, 2);
      render();
      return;
    }

    const nextBtn = target.closest(".dp-next");
    if (nextBtn && popover.contains(nextBtn)) {
      if (nextBtn.disabled) return;
      const { minDate, maxDate } = boundsDays();
      const shifted = addMonths(leftView.year, leftView.month, 1);
      leftView = clampViewMonth(shifted.year, shifted.month, minDate, maxDate, 2);
      render();
      return;
    }

    const dayBtn = target.closest(".dp-day");
    if (dayBtn && popover.contains(dayBtn)) {
      if (dayBtn.disabled) return;
      const day = fromISODate(dayBtn.getAttribute("data-iso"));
      if (!day) return;
      const next = selectRangeDay({ start: draftStart, end: draftEnd }, day);
      draftStart = next.start;
      draftEnd = next.end;
      hoverDate = null;
      focusIso = dayBtn.getAttribute("data-iso");
      render();
    }
  }

  function onPopoverPointerEnter(event) {
    if (!openState) return;
    const target = event.target;
    if (!target || typeof target.closest !== "function") return;
    const dayBtn = target.closest(".dp-day");
    if (!dayBtn || !popover.contains(dayBtn) || dayBtn.disabled) return;
    const iso = dayBtn.getAttribute("data-iso");
    if (!iso) return;
    if (hoverDate && toISODate(hoverDate) === iso) return;
    hoverDate = fromISODate(iso);
    render();
  }

  function onPopoverFocusIn(event) {
    const target = event.target;
    if (!target || !target.classList || !target.classList.contains("dp-day")) return;
    const iso = target.getAttribute("data-iso");
    if (!iso) return;
    focusIso = iso;
    const buttons = popover.querySelectorAll("button.dp-day[data-iso]");
    for (const button of buttons) {
      button.setAttribute("tabindex", button === target ? "0" : "-1");
    }
  }

  function onPopoverKeyDown(event) {
    const target = event.target;
    if (!target || !target.classList || !target.classList.contains("dp-day")) return;
    const current = fromISODate(target.getAttribute("data-iso"));
    if (!current) return;

    let next = null;
    switch (event.key) {
      case "ArrowLeft":
        next = addDays(current, -1);
        break;
      case "ArrowRight":
        next = addDays(current, 1);
        break;
      case "ArrowUp":
        next = addDays(current, -7);
        break;
      case "ArrowDown":
        next = addDays(current, 7);
        break;
      case "Home":
        next = addDays(current, -((current.getDay() + 6) % 7));
        break;
      case "End":
        next = addDays(current, 6 - ((current.getDay() + 6) % 7));
        break;
      case "PageUp":
        next = shiftMonthsClamped(current, event.shiftKey ? -12 : -1);
        break;
      case "PageDown":
        next = shiftMonthsClamped(current, event.shiftKey ? 12 : 1);
        break;
      default:
        return;
    }

    event.preventDefault();
    const { minDate, maxDate } = boundsDays();
    const clamped = clampDay(startOfDay(next), minDate, maxDate);
    const iso = toISODate(clamped);
    focusIso = iso;

    const leftIdx = monthIndexOf(leftView.year, leftView.month);
    const targetIdx = monthIndexOf(clamped.getFullYear(), clamped.getMonth());
    if (targetIdx < leftIdx || targetIdx > leftIdx + 1) {
      leftView = clampViewMonth(clamped.getFullYear(), clamped.getMonth(), minDate, maxDate, 2);
    }
    render();
    focusDayButton(iso);
  }

  trigger.addEventListener("click", () => {
    if (openState) close();
    else open();
  });
  popover.addEventListener("click", onPopoverClick);
  popover.addEventListener("pointerenter", onPopoverPointerEnter, true);
  popover.addEventListener("focusin", onPopoverFocusIn);
  popover.addEventListener("keydown", onPopoverKeyDown);

  function open() {
    if (openState) return;
    const draft = readInputsDraft();
    draftStart = draft.start;
    draftEnd = draft.end;
    hoverDate = null;
    leftView = computeInitialLeftMonth(draftStart, draftEnd);
    focusIso = toISODate(draftStart);

    openState = true;
    popover.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    render();
    syncPresetPressed();

    document.addEventListener("pointerdown", onDocumentPointerDown);
    document.addEventListener("keydown", onDocumentKeyDown);

    focusDayButton(focusIso);
  }

  function closeAndFocusTrigger() {
    close();
    trigger.focus({ preventScroll: true });
  }

  function close() {
    openState = false;
    popover.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    hoverDate = null;
    draftStart = null;
    draftEnd = null;
    document.removeEventListener("pointerdown", onDocumentPointerDown);
    document.removeEventListener("keydown", onDocumentKeyDown);
    syncPresetPressed();
  }

  function isOpen() {
    return Boolean(openState);
  }

  function sync() {
    const fromIsoDate = fromISODate(fromInput.value);
    const toIsoDate = fromISODate(toInput.value);
    const label = trigger.querySelector(".range-label");
    if (label) {
      const bounds = boundsDays();
      const startText = shortFormat.format(fromIsoDate || bounds.minDate);
      const endText = shortFormat.format(toIsoDate || bounds.maxDate);
      label.textContent = `${startText} – ${endText}`;
    }

    if (!isOpen()) {
      const draft = readInputsDraft();
      draftStart = draft.start;
      draftEnd = draft.end;
      leftView = computeInitialLeftMonth(draftStart, draftEnd);
      render();
    }
  }

  sync();

  return { sync, open, close, isOpen };
}
