# Modern Calendar Picker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the native `From`/`To` date inputs with a modern date-range pill trigger and dual-month calendar popover matching Refuel's editorial green/paper design.

**Architecture:** Pure, Node-testable calendar math in `js/calendar-math.js`, DOM component in `js/datepicker.js`, wired into `js/app.js` while keeping `#date-from`/`#date-to` as hidden `YYYY-MM-DD` value holders so existing filter logic is untouched.

**Tech Stack:** Vanilla ES modules, CSS in `styles.css`, Node built-in test runner (`node --test`).

**Spec:** `docs/superpowers/specs/2026-12-30-calendar-picker-design.md`

## Global Constraints
- Zero external dependencies; strict CSP (`script-src 'self'; style-src 'self'`) — no inline scripts, no inline `<style>`, no external fonts/CDNs.
- ES module imports must not touch `document` or `window` at top-level evaluation time (`node --test` imports pure helpers directly; `js/datepicker.js` also stays import-safe).
- Week starts on Monday (`Mo Tu We Th Fr Sa Su`), matching `en-MY` conventions.
- Preserve existing preset pill behavior in the filter bar (`3m`, `6m`, `ytd`, `1y`, `all`) and `applyPeriod` semantics (range anchored to `state.maxDate`, not wall-clock today).
- Dates clamped to `[state.minDate, state.maxDate]`. All date comparisons use local calendar days at midnight (no UTC parse shift from `new Date("YYYY-MM-DD")`).
- Keep commit messages in repo style (`feat: ...`, `fix: ...`, `style: ...`). Do not push to GitHub or commit the untracked `.gitignore` unless asked.

## Review Focus
1. Typing/clicking end date earlier than start date → produces a valid ordered range (`start <= end`) without silently dropping the range.
2. Single-day selection (`start === end`) → allowed and renders a single filled cap without a broken band, filters that exact day.
3. Month navigation near `minDate`/`maxDate` → prev/next buttons and month/year `<select>` dropdowns never navigate to a view where all visible days are disabled; 2-month view never overlaps months.
4. Hidden input sync when clicking existing bar presets or Reset → trigger label, popover draft, preset `aria-pressed`, and `#date-from`/`#date-to` all stay in sync.
5. CSP / keyboard / focus traps → opening focuses current start (or end/today fallback), Escape/outside click closes without applying draft and returns focus to trigger, no console CSP violations.

---

### Task 1: Pure Calendar Math Helpers

**Files:**
- Create: `js/calendar-math.js`
- Test: `test/calendar-math.test.js`

**Interfaces:**
- Produces (ES module, zero DOM references):
  - `toISODate(date: Date): string` → `"YYYY-MM-DD"` in local time.
  - `fromISODate(value: string): Date | null` → local midnight `Date(y, m-1, d)` or `null` for invalid/empty string.
  - `startOfDay(date: Date): Date`
  - `sameDay(a: Date | null, b: Date | null): boolean`
  - `addMonths(year: number, monthIndex: number, delta: number): { year: number, month: number }` (`month` 0-based)
  - `selectRangeDay(draft: { start: Date|null, end: Date|null }, day: Date): { start: Date, end: Date|null }`
    - If `draft.start` is null or `draft.end` is non-null → `{ start: day, end: null }`.
    - Else if `day < startOfDay(draft.start)` → `{ start: day, end: startOfDay(draft.start) }` (swaps so range is ordered).
    - Else → `{ start: startOfDay(draft.start), end: day }` (allows same-day range).
  - `rangeDayCount(start: Date|null, end: Date|null): number` → inclusive days (`1` for same day, `0` if incomplete/null).
  - `buildMonthCells(year: number, month: number, minDate: Date, maxDate: Date): Array<{ date: Date, iso: string, inMonth: boolean, disabled: boolean }>` → 42 cells (6 weeks, Monday-first); leading/trailing spillover days included with `inMonth: false` (also `disabled: true` when outside `[minDate, maxDate]`). Compare by `startOfDay` so boundary days themselves are enabled.
  - `clampViewMonth(year: number, month: number, minDate: Date, maxDate: Date, monthCount?: number = 2): { year: number, month: number }` → ensures `[view, view + monthCount - 1]` overlaps valid months within `[minMonth, maxMonth]` (left view month in `[minMonth, maxMonth - (monthCount-1)]` when range spans ≥ `monthCount` months, otherwise `[minMonth, maxMonth]`).
  - `computePeriodRange(period: string, minDate: Date, maxDate: Date): { from: Date, to: Date }` → exact logic currently in `js/app.js:34`: `to = new Date(maxDate)`; `from = new Date(maxDate)` with `setMonth(getMonth()-2, 1)` for `"3m"`, `-5` for `"6m"`, `-11` for `"1y"`, `setMonth(0, 1)` for `"ytd"`, `setTime(minDate.getTime())` for `"all"`; returns `{ from: from < minDate ? startOfDay(minDate) : from, to }`.

- [ ] **Step 1: Write failing tests** in `test/calendar-math.test.js` covering:
  - `toISODate`/`fromISODate` round-trip including local timezone (no UTC off-by-one), invalid strings (`""`, `"abc"`, `null`) → `null`.
  - `selectRangeDay`: fresh click sets `start` & null `end`; earlier second click swaps; later second click completes range; click after completed range starts fresh; same-day click returns `{ start: d, end: d }` with `rangeDayCount === 1`.
  - `buildMonthCells` for Feb 2026 (`new Date(2026, 1, 1)` is Sunday): first cell is Mon 26 Jan 2026, length 42, exact `minDate`/`maxDate` days have `disabled === false`, day before `minDate` has `disabled === true`, spillover from adjacent month has `inMonth === false`.
  - `clampViewMonth` clamps below `minDate` month to `minMonth` and above `maxDate` month to `maxMonth - 1` (default `monthCount = 2`).
  - `computePeriodRange("1y", minDate, new Date(2026, 6, 31))` → `from` = 1 Sep 2025 (`2025-09-01`), `to` = `2026-07-31`; `from` clamps to `minDate` when `minDate` is later (e.g. Aug 2025).

- [ ] **Step 2: Run tests to verify failure**
  Run: `node --test test/calendar-math.test.js`
  Expected: FAIL (`Cannot find module '../js/calendar-math.js'`).

- [ ] **Step 3: Implement `js/calendar-math.js`** to satisfy the interfaces and tests above.

- [ ] **Step 4: Run tests**
  Run: `npm test`
  Expected: PASS (all existing + new tests).

- [ ] **Step 5: Commit**
  `git add js/calendar-math.js test/calendar-math.test.js && git commit -m "feat: add calendar date math helpers"`

---

### Task 2: Date-Range Picker DOM Component

**Files:**
- Create: `js/datepicker.js`
- Depends on: Task 1 helpers.

**Interfaces:**
- Consumes: helpers from `./calendar-math.js` (no DOM access at module top-level).
- Produces: `createDateRangePicker({ trigger, popover, fromInput, toInput, getBounds, getRecordDates, getActivePeriod, onApply })` → `{ sync(), open(), close(), isOpen() }`
  - `getBounds()` → `{ minDate: Date, maxDate: Date }`.
  - `getRecordDates()` → `Set<string>` of ISO dates with refuel records.
  - `getActivePeriod()` → current `state.activePeriod` (`string` or `null`).
  - `onApply({ fromIso, toIso, period })` → called on **Apply** click (`period: null`) or **popover preset** click (`period` = `"3m"|"6m"|"ytd"|"1y"|"all"`, with `fromIso`/`toIso` computed via `computePeriodRange`).

**Behavior details (implementer follows):**
- DOM contract expected in markup (built in Task 3):
  - `trigger` is `<button id="date-range-trigger" aria-haspopup="dialog" aria-expanded="false" aria-controls="date-range-popover">` containing `.range-label` and `.range-chevron`.
  - `popover` is `<div id="date-range-popover" role="dialog" aria-modal="false" aria-label="Choose date range" hidden>`.
  - `fromInput`/`toInput` are `<input type="hidden" id="date-from">` / `<input type="hidden" id="date-to">`.
- On `open()`: set `draftStart`/`draftEnd` from `fromInput.value`/`toInput.value` (fallback to `getBounds()`), `hoverDate = null`, position left month view via `clampViewMonth` around `draftStart` so `draftEnd` is visible when within 2 months (`leftMonth = draftEnd within [start..start+1] ? draftStartMonth : min(draftStartMonth, endMonth-1)`), render popover content, set `trigger` `aria-expanded="true"`, focus day button for `draftStart` (or first enabled day of left month), add `document` click (outside `popover` & `trigger` → `close()`) and `keydown` (`Escape` → `close()` and focus `trigger`) listeners. On `close()`: discard draft, hide popover, `aria-expanded="false"`, remove document listeners.
- Popover layout rendered into `popover` via DOM APIs (`createElement` + `textContent`, never `innerHTML` with user data; static SVG icons may be built via `DOMParser` or inline SVG namespace `createElementNS`):
  - Preset rail (left on wide popover, horizontal scroll row on narrow): buttons for `3m` ("3 months"), `6m` ("6 months"), `ytd` ("Year to date"), `1y` ("1 year"), `all` ("All time") with `aria-pressed` matching `getActivePeriod()`. Clicking a preset calls `onApply({ fromIso, toIso, period })` using `computePeriodRange(period, minDate, maxDate)` and closes.
  - Two `<section class="dp-month">` blocks (second hidden via CSS on narrow screens, and month rendering still keeps pair consistent): each has header with prev/next buttons on outer edges and `<select class="dp-month-select">` + `<select class="dp-year-select">` to jump month/year (year options from `minDate` year to `maxDate` year; disabled when out of bounds or overlapping the sibling month).
  - Weekday row `Mo Tu We Th Fr Sa Su`, then 6×7 grid of `<button type="button" class="dp-day">` inside grid wrapper (`role="grid"` or simple group with labelled buttons — keep buttons for native keyboard focus). Classes: `is-outside` (`!inMonth`, `visibility:hidden` or muted non-interactive — choose `inMonth === false` cells rendered as empty non-focusable `<span class="dp-day is-empty" aria-hidden="true"></span>` so spillover days don't confuse range selection), `is-disabled` (`disabled = true`), `is-start`, `is-end`, `is-in-range`, `has-record` (dot indicator using `getRecordDates()`). `aria-pressed` true for start/end, `aria-label` e.g. `"12 March 2026"`.
  - Hover preview: on `pointerenter`/`focus` of an enabled day while `draftStart && !draftEnd`, set `hoverDate` and re-apply range highlight classes (`effectiveEnd = draftEnd || hoverDate`); highlight `is-in-range` for days strictly between `start` and `effectiveEnd` (ordered by min/max so hover before start also previews cleanly).
  - Footer: `.dp-draft-summary` text (`formatDate(start) → formatDate(end)` or `Select end date` + ` · N days`), Cancel button (`close()`), Apply button (`.dp-apply`, disabled until both `draftStart` and `draftEnd` set) calling `onApply({ fromIso: toISODate(draftStart), toIso: toISODate(draftEnd), period: null })` then `close()`.
  - Keyboard on day grid: `ArrowLeft/Right` ±1 day, `ArrowUp/Down` ±7 days, `Home/End` start/end of week, `PageUp/PageDown` ∓1 month (±Shift for year). Moving focus outside current left/right month shifts `view` accordingly (respecting `clampViewMonth`); clamp target to `[minDate, maxDate]`. Re-render and `.focus()` the matching day button (or first enabled day in new view).
- `sync()` updates the trigger `.range-label` text to `${formatShort(fromInput.value)} – ${formatShort(toInput.value)}` where `formatShort` uses `Intl.DateTimeFormat("en-MY", { day: "numeric", month: "short", year: "numeric" })` on `fromISODate` (e.g. `1 Jan 2026 – 31 Dec 2026`). If picker is open, also refresh draft values from inputs and re-render.

- [ ] **Step 1: Write `js/datepicker.js`** implementing the factory and behavior above, importing from `./calendar-math.js` only.
- [ ] **Step 2: Verify import safety and syntax**
  Run: `node -e "import('./js/datepicker.js').then(m => console.log(typeof m.createDateRangePicker))"`
  Expected output: `function` (no ReferenceError for `document`/`window`).
- [ ] **Step 3: Commit**
  `git add js/datepicker.js && git commit -m "feat: add custom date-range picker component"`

---

### Task 3: Markup & Styling

**Files:**
- Modify: `index.html:41-47` (`.filter-fields` block)
- Modify: `styles.css` (replace `.filter-fields input` rule, add picker styles, update responsive rules at 1050px and 480px)

**Interfaces:**
- Produces DOM ids/classes consumed by Task 4:
  - `.date-range-field` wrapper inside `.filter-fields` with `<span class="field-label">Date range</span>` styled like sibling labels (`9px` uppercase muted).
  - `<button type="button" id="date-range-trigger" class="date-range-trigger" aria-haspopup="dialog" aria-expanded="false" aria-controls="date-range-popover">` with inline calendar `<svg>` icon (`aria-hidden="true"`), `<span class="range-label">…</span>`, chevron `<svg class="range-chevron" aria-hidden="true">`.
  - `<input type="hidden" id="date-from">` and `<input type="hidden" id="date-to">`.
  - `<div id="date-range-popover" class="date-range-popover" role="dialog" aria-modal="false" aria-label="Choose date range" hidden></div>` placed inside `.date-range-field` (which has `position: relative`).

- [ ] **Step 1: Update `index.html`**
  Replace the two `<label>…<input type="date">…</label>` elements with the `.date-range-field` wrapper above. Keep Vehicle, Fuel type, and Reset elements and their exact ids untouched.

- [ ] **Step 2: Add CSS to `styles.css`**
  Use existing custom properties (`--panel`, `--ink`, `--muted`, `--line`, `--green`, `--green-dark`, `--green-soft`, `--coral`, `--serif`). Requirements:
  - `input[type="hidden"]{display:none}` (or ensure generic `input,select` rule doesn't size hidden inputs — hidden inputs are `display:none` by UA stylesheet, but existing `button,select,input{min-height:44px}` overrides `display`? No, `min-height` doesn't override `display:none`; still add `input[type=hidden]{display:none}` defensively).
  - `.filter-fields` `align-items:flex-end` stays. `.date-range-field{position:relative;display:flex;flex-direction:column;gap:3px}`. Remove/ignore `.filter-fields input{max-width:128px}` so it doesn't affect anything unintended.
  - `.date-range-trigger` height 44px (matches 44px min-height rule), `display:flex;align-items:center;gap:9px;padding:7px 12px;background:#fff;border:1px solid var(--line);border-radius:8px;font-size:12px;font-weight:700;white-space:nowrap`. Open state `[aria-expanded="true"]` and `:hover`: `border-color:var(--green)`, subtle shadow. `.range-label` font-variant-numeric `tabular-nums`. `.range-chevron` 14px rotating 180deg when expanded. Calendar icon 16px stroke `var(--green)`.
  - `.date-range-popover` `position:absolute;top:calc(100% + 8px);right:0;z-index:40;display:flex;background:var(--panel);border:1px solid var(--line);border-radius:16px;box-shadow:0 18px 48px rgba(32,55,45,.16),0 4px 12px rgba(32,55,45,.08);overflow:hidden`. `[hidden]{display:none}` guard (`.date-range-popover[hidden]{display:none}` so `display:flex` doesn't override `hidden`).
  - Preset rail `.dp-presets` column width ~112px background `#f4f3ed` (`var(--paper)`), border-right `1px solid var(--line)`, buttons `text-align:left;padding:9px 14px;border-radius:8px;font-size:11px;font-weight:700`, `[aria-pressed="true"]` `background:var(--green-soft);color:var(--green-dark)`.
  - `.dp-calendars` flex row, padding 18px, gap 24px. `.dp-month` width 238px. `.dp-month-head` flex space-between with month/year `<select>`s (font-size 13px, font-weight 700, border transparent/subtle, `max-width:none`, `min-height:32px`, background transparent — override global `select` padding/max-width). Nav buttons 32×32 circle/rounded, hover `var(--green-soft)`.
  - `.dp-weekdays`, `.dp-grid` 7-column grid (`grid-template-columns:repeat(7,1fr)`). Weekday labels 10px muted uppercase centered. Day cell wrapper or band trick: use `.dp-grid > *` 34×34 cell alignment; band via `background:var(--green-soft)` on `.dp-cell` wrapper (render `<span class="dp-cell">` around each day button — adjust `datepicker.js` or plan markup accordingly: **pin markup**: `.dp-grid` contains `<span class="dp-cell">` wrappers with modifier classes `is-band`, `is-band-start`, `is-band-end`, and inner `<button class="dp-day">` or `<span class="dp-day-empty">`).
    - **Pinned cell structure:** `.dp-grid` children are `<div class="dp-cell">` (7-col grid items, position relative). `.dp-cell.is-band` has `background:var(--green-soft)`. `.dp-cell.is-band-start` has rounded left cap (`border-radius:999px 0 0 999px` or linear background — simpler: apply pill `border-radius:50%` on the inner button `.dp-day` for `is-start`/`is-end` and put soft band on `.dp-cell` only on middle days `is-band` so caps never have square overhang!). That's clean: `.dp-cell.is-band` background `var(--green-soft)` only for days strictly inside range; start/end buttons are solid `var(--green-dark)` (or `var(--green)`) circles with white text; single-day range is just a solid circle with no band. Also draw half-band on start/end cells when range spans >1 day via `.dp-cell.is-start.has-next::before` half-width band — optional polish, use the half-band pseudo-element for a continuous connected pill look.
  - `.dp-day` width 34px height 34px min-height 34px border 0 border-radius 50% background transparent font-size 12px position relative z-index 1. Hover (`:not(:disabled)`): `box-shadow:inset 0 0 0 1.5px var(--green)`. `.is-outside`/empty: 34px placeholder. `is-in-range` text `var(--green-dark)` font-weight 600. `is-start`/`is-end` background `var(--green-dark)` color `#fff` font-weight 700. `.has-record::after` 3.5px dot (`background:var(--coral)` at bottom center; on start/end make dot `#ffffff` or `var(--coral)` with white ring).
  - `.dp-footer` `grid-column:1 / -1` (put `.dp-presets` and `.dp-calendars` in a top flex row wrapper `.dp-body`, footer full-width bottom bar) with flex space-between, padding `12px 18px`, border-top `1px solid var(--line)`, draft summary `font-size:11px;color:var(--muted)`, Cancel button ghost + `.dp-apply` solid `var(--green-dark)` white text `border-radius:8px;padding:8px 16px;min-height:36px;font-size:11px;font-weight:700` (disabled `opacity:.45;cursor:not-allowed`).
    - **Pinned popover root structure:** `.date-range-popover` (block, not flex row) → `.dp-body` (flex row: `nav.dp-presets` + `.dp-calendars`) + `.dp-footer`. Adjust Task 2 code accordingly if not yet written (Task 2 runs before Task 3 — so write `datepicker.js` in Task 2 already using `.date-range-popover` root `display:block` and `.dp-body` wrapper).
  - Responsive:
    - `@media(max-width:1050px)`: `.filter-fields{grid-template-columns:2fr 1fr 1fr auto}` (date-range field occupies 1 track of 2fr, fits ~300px+). Or `.date-range-field{grid-column:span 2}` with existing `1fr 1fr 1fr 1fr auto` (total 6 tracks wraps). Cleaner: change 1050px `.filter-fields` to `grid-template-columns:minmax(240px,1.5fr) 1fr 1fr auto`.
    - `@media(max-width:760px)` (popover fits narrow screens): `.date-range-popover{position:fixed;left:12px;right:12px;top:auto;bottom:12px;max-height:calc(100dvh - 24px);overflow-y:auto}` or centered fixed overlay card `left:50%;top:50%;transform:translate(-50%,-50%);width:min(360px,calc(100vw - 24px));position:fixed` — pin **fixed bottom-sheet on ≤760px**: `position:fixed;left:12px;right:12px;bottom:12px;top:auto;z-index:60;margin:0`, `.dp-body{flex-direction:column}`, `.dp-presets` horizontal row overflow-x auto, `.dp-calendars` single month (`.dp-month:nth-child(2){display:none}`), `.dp-month{width:100%}`.
    - `@media(max-width:480px)`: ensure `.filter-fields{grid-template-columns:1fr 1fr}` and `.date-range-field{grid-column:1 / -1}`, `.date-range-trigger{width:100%;justify-content:space-between}`.
  - `@media(prefers-reduced-motion:reduce)` disable chevron transition.

- [ ] **Step 3: Commit**
  `git add index.html styles.css && git commit -m "feat: add calendar picker markup and styles"`

---

### Task 4: Wire Picker into Dashboard App & Verify

**Files:**
- Modify: `js/app.js:1-54`

**Interfaces:**
- Consumes: `createDateRangePicker` from `./datepicker.js` and `computePeriodRange` from `./calendar-math.js`.

**Integration details:**
1. Import `createDateRangePicker` and `computePeriodRange`.
2. Keep `elements.dateFrom`/`dateTo` pointing to the hidden inputs. Remove `elements.dateFrom.addEventListener("change",applyCustomDates)` and `dateTo` listener and delete `applyCustomDates` (no longer reachable since inputs are hidden).
3. Add module-level `let datePicker = null;`. In `configureFilters()` (after `state.minDate`/`state.maxDate` are set, called in `init()` before `applyPeriod`):
   - Instantiate `datePicker = createDateRangePicker({ trigger: $("#date-range-trigger"), popover: $("#date-range-popover"), fromInput: elements.dateFrom, toInput: elements.dateTo, getBounds: () => ({ minDate: state.minDate, maxDate: state.maxDate }), getRecordDates: () => new Set(state.rows.map(r => toInputDate(r.date))), getActivePeriod: () => state.activePeriod, onApply: ({ fromIso, toIso, period }) => { state.activePeriod = period; elements.dateFrom.value = fromIso; elements.dateTo.value = toIso; updatePresetButtons(); render(); datePicker.sync(); } })`.
4. Update `applyPeriod(period)` to use `const { from, to } = computePeriodRange(period, state.minDate, state.maxDate)` and set `elements.dateFrom.value = toInputDate(from)`, `elements.dateTo.value = toInputDate(to)`, then `updatePresetButtons(); render(); datePicker?.sync();` (optional chaining because `applyPeriod` is only called after `configureFilters` in `init`, and from Reset click afterwards — safe either way).
5. Also call `datePicker?.sync()` at the end of `render()` if labels could change elsewhere (cheap and keeps label fresh). Guard `sync()` against overwriting open draft unnecessarily (only refresh draft from inputs when `open()` is called or `sync()` explicitly re-syncs after apply — `sync()` after `onApply` happens before `close()` or after `close()`, make sure `onApply` order in app.js calls `render(); datePicker?.sync();` and `datepicker.js` closes popover first or `sync()` while open doesn't clobber just-applied values — safest: in `datepicker.js` Apply handler call `onApply(...)` **then** `close()`, and `sync()` updates trigger label always and only updates draft when closed).
6. Ensure `syncFilterPanel()` (mobile filter collapse sets `filterPanel.hidden`) calls `datePicker?.close()` when hiding the filter panel so an open popover never gets stranded.

- [ ] **Step 1: Apply `js/app.js` edits above.**
- [ ] **Step 2: Run unit tests**
  Run: `npm test`
  Expected: all tests PASS.
- [ ] **Step 3: Browser verification**
  Start local static server (`python -m http.server 8123` or `npx serve` / Node http static server on port 8123) in background, open `http://localhost:8123` in browser tool, verify:
  - Trigger shows range label for default `1y` and preset `1 year` is `aria-pressed="true"`.
  - Clicking trigger opens popover; screenshot desktop popover (check dual months, range band, record dots, preset rail, footer).
  - Click an earlier/later date, verify hover/draft summary and Apply updates `#period-label` text and `aria-pressed` on presets (clears to false for custom range).
  - Click bar preset `3 months` while popover closed → label updates, popover preset sync works next open.
  - Press Escape → popover closes and focus returns to trigger; outside click closes without applying draft.
  - Resize to mobile (~390px) or emulate → filter toggle opens panel, range trigger full width, popover renders single-month bottom sheet cleanly. Screenshot mobile.
  - Check browser console: zero CSP or JS errors.
- [ ] **Step 4: Commit**
  `git add js/app.js && git commit -m "feat: wire modern calendar picker into filters"`
