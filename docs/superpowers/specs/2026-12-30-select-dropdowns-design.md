# Vehicle & Fuel Type Modern Dropdowns — Design Addendum

**Date:** 2026-12-30
**Size:** Small change (extends the modern filter-bar pattern from the calendar picker)
**Approach chosen by user:** Matching trigger + rich popover list (custom `<select>` replacement with icon trigger and rich option rows).

## Intent & Why
`#vehicle-filter` and `#fuel-filter` are native `<select>` elements whose open popups look browser-dated. Replace them with custom triggers and option popovers that match the new Date range trigger and calendar popover so the entire filter bar feels cohesive.

## Design & Behavior
- **Visual design (matches Date range trigger & calendar popover):**
  - Trigger: white 44px pill/box (`border:1px solid var(--line);border-radius:8px;background:#fff`), icon on left in `--green` (car/vehicle icon for Vehicle, fuel droplet icon for Fuel type), current label centered/left with ellipsis truncation (never overflows narrow grid columns), chevron on right rotating 180° when open. Hover / `[aria-expanded="true"]` border `--green` (matching `.date-range-trigger`). Label row above trigger ("Vehicle" / "Fuel type") stays as-is.
  - Popover card: same elevated `--panel` card style as `.date-range-popover` (`border:1px solid var(--line);border-radius:14px;box-shadow:0 18px 48px rgba(32,55,45,.16),0 4px 12px rgba(32,55,45,.08)`), padded option list, small width `max(200px, 100%)` (`width:max-content`, max `260px`), item rows with:
    - Left icon tile (28×28 rounded square in `var(--green-soft)` with green line icon: grid/layers icon for "All …", vehicle icon for each vehicle value, droplet icon for each fuel type value).
    - Option label (`textContent` only, 12px, medium/bold when selected).
    - Subtle right-aligned refuel count badge for each option value computed from `state.rows` (e.g. `48` in small muted text/pill) — informative context, and selected checkmark icon (or check before badge). If item has both count and check, show check in green and count in muted text (clean flex spacing).
    - Selected row highlighted `var(--green-soft)` text `var(--green-dark)` with `aria-selected="true"`; hover/focus row highlight `rgba(52,115,90,.08)`.
  - Alignment: Vehicle popover anchored `left:0` to its wrapper; Fuel popover anchored `right:0` (both extend inward so they never overflow viewport at desktop, tablet, or 2-column mobile widths). At ≤760px popover remains absolute under its trigger inside `.filter-panel` (not fixed bottom sheet — dropdown lists are short; also raise parent stacking context when open like `.date-range-field` so popover paints above popover neighbors and cards below).
- **Accessibility & keyboard:**
  - Trigger `<button type="button" class="filter-select-trigger" aria-haspopup="listbox" aria-expanded="false" aria-controls="...">`.
  - Popover `<div class="filter-select-popover" role="listbox" aria-label="Vehicle options" hidden>` containing option elements `<div class="fd-option" role="option" id="..." aria-selected="true|false" tabindex="-1">` (with SVG icons having `aria-hidden="true"`).
  - Open: focuses selected option (or first option), sets `aria-expanded="true"`.
  - Keys on options/trigger when open: `ArrowDown`/`ArrowUp` move focus to next/prev enabled option (wrap around or clamp — pin clamp or wrap: wrap is friendly; choose wrap), `Home`/`End` first/last, `Enter` or `Space` selects focused option and closes (returns focus to trigger), `Escape` closes and returns focus to trigger, printable letter keys perform type-ahead prefix match to jump focus to matching option.
  - Outside `pointerdown` closes without stealing focus. Only ONE dropdown popover open at a time: opening one dropdown or the calendar picker closes the others (calendar popover and filter dropdowns mutually close via lightweight coordination — at minimum opening any custom dropdown closes the calendar picker and the other dropdown via custom document event or shared helper call from `app.js`).
- **Integration with existing code (minimal `app.js` churn):**
  - Keep native `<select id="vehicle-filter">` and `<select id="fuel-filter">` in DOM with `hidden` attribute (`display:none`) as the single value source of truth — `elements.vehicle.value`, `fillSelect`, `currentFilters()` all keep working unchanged.
  - Factory `createFilterDropdown({ select, trigger, popover, getCounts })` in new `js/select-dropdown.js` (no DOM access at module top-level):
    - Builds options from `select.options` (so `fillSelect` labels/values stay authoritative).
    - `getCounts()` returns a `Map` (or plain object) of value → refuel count from `state.rows` (optional "all" count = total rows).
    - Selecting an option sets `select.value` and dispatches `new Event("change", { bubbles: true })` — existing `change` listeners on `elements.vehicle`/`elements.fuel` call `render()` automatically, then picker calls its own `sync()`.
    - Exposes `{ sync(), open(), close(), isOpen() }`. `sync()` re-renders options from `select.options` (in case options changed) and updates trigger `.fd-trigger-label` + `aria-pressed`/`aria-selected` highlight from `select.value`.
  - `app.js` wiring:
    - After `fillSelect` in `configureFilters()`, create the two dropdowns (once, not on re-fill; `sync()` rebuilds options).
    - Reset handler sets `elements.vehicle.value = "all"` / `elements.fuel.value = "all"` programmatically (fires no `change` event) → add `vehicleDropdown?.sync(); fuelDropdown?.sync();`.
    - Close other dropdowns (and calendar) on open: in `createFilterDropdown` accept optional `onOpen` callback invoked at start of `open()`; in `app.js` pass `onOpen` that closes the sibling dropdown and `datePicker?.close()`. Also close open filter dropdowns when mobile filter panel collapses (`syncFilterPanel`) and optionally close calendar when a filter dropdown opens (handled by `onOpen` calling `datePicker?.close()`).
- **CSS grid fit (`styles.css` appended block):**
  - Wrapper `.filter-select-field` `position:relative;display:flex;flex-direction:column;gap:3px;min-width:0`, label styled like `.filter-fields label>span` (`font-size:9px;font-weight:700;letter-spacing:.6px;text-transform:uppercase;color:var(--muted)`).
  - `.filter-fields select[hidden]{display:none}` (generic `[hidden]{display:none}` or specific rule ensures global `select` rules don't show it).
  - At ≤1050px existing `.filter-fields` rule `minmax(240px,1.4fr) 1fr 1fr auto` works — ensure triggers have `width:100%` and labels ellipsis (`overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0`) so long vehicle names (e.g. `"Toyota Hilux"`) never stretch grid columns.

## Non-goals
- No multi-select filtering (single choice + "All …" stays identical to current semantics).
- No search input inside tiny dropdown lists (type-ahead keyboard search covers it without clutter).
- No changes to `data.js` filtering logic or options list contents.

## Approaches Considered
1. **Custom single-select dropdown component with hidden native `<select>` value holder (Chosen)** — matches calendar trigger/popover look, CSP-safe vanilla JS, existing `change`/`value` plumbing reused.
2. **Vendored library (Tom Select / Choices.js)** — adds dependency/vendor file, default styles don't match editorial palette, CSP inline style considerations. Rejected.
3. **Styled native `<select>` only** — open popup still native/outdated. Rejected (user chose rich popover).

## Verification
- `node --test` remains 38/38 pass.
- Live headless Edge CDP checks (desktop 1296px, tablet 1000/600px, mobile 390x844): triggers match date trigger height/style; open one closes other & calendar; click option updates dashboard `#period-label`/stats and hidden native `<select>` value + checkmark; Reset resets both labels to "All vehicles"/"All fuel types"; keyboard Arrow/Home/End/Enter/Escape/type-ahead and outside click work; popovers never overflow horizontal viewport; zero console/CSP errors.
