# Modern Date-Range Calendar Picker — Design

**Date:** 2026-12-30
**Size:** Small change (scoped to filter bar date selection)

## Intent & Why
The current From/To `<input type="date">` controls use tiny, browser-native popups that clash with the editorial "fuel journal" visual language and feel dated. Replace them with a modern custom date-range picker that feels native to Refuel's warm paper-and-green aesthetic and works cleanly on desktop and mobile.

## Goals
- One compact **date-range pill trigger** in the filter bar (calendar icon + formatted range e.g. `1 Jan 2026 – 31 Dec 2026` + chevron) replacing the two native date inputs.
- Clicking the trigger opens a **popover with two side-by-side months** (stacked on narrow screens) showing:
  - Prev / next month navigation buttons with smooth month transitions and month-bound clamping (`state.minDate` / `state.maxDate`).
  - Clickable month and year selectors (dropdowns) for fast jumping across long ranges.
  - Connected range highlighting: rounded start/end caps, soft `--green-soft` band between them, hover range preview while picking the end date.
  - Visual indicator (subtle dot) on days that have refuel records, so users can see when they actually refuelled.
  - Disable dates outside available data range (`minDate`–`maxDate`) and future dates beyond `maxDate`.
- **Popover quick presets + footer**:
  - Quick presets (3m, 6m, YTD, 1y, All time) inside the popover, synced with the existing preset pills in the filter bar (which stay in place and keep working).
  - Footer showing the in-progress selection (`Start → End`, plus day count), **Cancel** and **Apply range** buttons. Live dashboard updates happen on Apply (and preset click), so browsing months or clicking a start date doesn't thrash the charts.
- Full keyboard & screen-reader accessibility: `aria-expanded` / `aria-controls` on trigger, `role="dialog"` popover with `aria-label`, grid/gridcell semantics or labelled day buttons, Escape closes and returns focus, Arrow/Home/End/PageUp/PageDown navigation, outside-click close.
- Respects CSP (`script-src 'self'; style-src 'self'`): pure vanilla ES module + `styles.css` classes, zero external dependencies, zero inline `<script>` or `<style>` tags.

## Non-goals
- No time-of-day selection, multi-month range grids beyond 2 months, or custom arbitrary preset builder.
- No change to vehicle/fuel-type filters, chart logic, or `data.js` filtering semantics.

## Constraints & Compatibility
- Existing code reads `elements.dateFrom.value` and `elements.dateTo.value` (`YYYY-MM-DD` strings) in `applyPeriod`, `applyCustomDates`, `configureFilters`, and `currentFilters()`.
  - Keep `#date-from` and `#date-to` in the DOM as visually hidden inputs (or keep their `.value` contract intact via the new picker state) so `currentFilters()`, `applyPeriod()`, and `toInputDate`/`fromInputDate` continue to work unchanged. Preferred: retain hidden inputs as the source of truth for values, updated by `applyPeriod` and the new picker.
  - `applyPeriod` should also update the new trigger label and popover month view.
  - `applyCustomDates` (native `change` listener) is replaced by the picker's apply callback that sets `state.activePeriod` (or keeps preset highlight if a preset was clicked inside the popover) and calls `render()`.

## Approaches Considered
1. **Custom vanilla JS dual-month range popover (Chosen)** — fits CSP, matches exact palette, zero dependencies, full control over range band, record dots, and accessibility. More code than an off-the-shelf lib (~350–450 lines JS + ~200 lines CSS), which is well-contained in a dedicated `js/datepicker.js` module.
2. **Vendored third-party library (e.g. flatpickr / Air Datepicker)** — faster initial markup, but default themes look generic, require overriding CSS anyway, add a vendor blob to a zero-dependency repo, and dual-month range + presets still need custom config/CSS. Rejected.
3. **Styling native inputs better only** — limited to trigger box; the browser calendar popup itself still looks native/outdated. Rejected since popup is the core complaint.

## Module Breakdown
- **`js/datepicker.js`** (new): exports `createDateRangePicker({ triggerEl, popoverEl, fromInput, toInput, minDate, maxDate, recordDates, formatDate, onApply })` returning `{ sync(), open(), close() }`. Manages internal view months, draft start/end, hover date, keyboard focus date, rendering of weekday headers and day grids, and ARIA attributes.
- **`index.html`**: replace `<label>From<input type="date">…` / `<label>To>…` block with the range trigger button, hidden inputs, and popover markup shell. CSP unchanged.
- **`styles.css`**: styles for trigger pill (with active open state), elevated popover card (`--panel` background, soft shadow, 16px radius), preset column / row, month headers, 7-column grids, range band and caps, record dots, footer buttons, responsive collapse to single month under ~640px, and `prefers-reduced-motion` support.
- **`js/app.js`**: instantiate the picker after data load (`configureFilters`), pass record date set for dots, wire `onApply` to update hidden inputs, `state.activePeriod`, preset button states, and `render()`. Update `applyPeriod` to call `picker.sync()`.

## Verification
- Existing `npm test` (`node --test`) passes unchanged.
- Manual verification via local HTTP server + browser screenshots (desktop and mobile widths): trigger rendering, preset sync, start→hover→end selection, month/year dropdowns, disabled out-of-bounds dates, Apply/Cancel/Escape/outside-click, and keyboard navigation.
