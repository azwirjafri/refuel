# Vehicle & Fuel Type Modern Dropdowns Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the native Vehicle and Fuel type `<select>` controls with custom triggers and rich icon popover lists matching the new calendar picker.

**Architecture:** Reusable vanilla JS `createFilterDropdown` component in `js/select-dropdown.js` backed by hidden native `<select>` elements as value stores (preserving `change` events, `fillSelect`, `currentFilters()`), markup in `index.html`, styles appended in `styles.css`, wiring in `js/app.js`.

**Tech Stack:** Vanilla ES modules, CSS, Node built-in test runner + headless Edge CDP verification (controller-run).

**Spec:** `docs/superpowers/specs/2026-12-30-select-dropdowns-design.md`

## Global Constraints
- Zero external dependencies; strict CSP (`script-src 'self'; style-src 'self'`) — no inline scripts, no `<style>` tags, no inline `style=` attributes in HTML, no external icons/fonts.
- ES modules must have no `document`/`window` access at top-level evaluation time (`node -e "import(...)"` must succeed in Node).
- DOM built with `createElement`/`createElementNS` and `textContent` only (no `innerHTML` with dynamic data).
- Preserve native `<select>` ids `#vehicle-filter` and `#fuel-filter` with `hidden` attribute and exact option values (`"all"` plus raw vehicle/fuel strings) so `fillSelect`, `currentFilters()` and Reset value assignments work unchanged.
- Existing behavior: selecting an option sets `select.value` and dispatches `new Event("change", { bubbles: true })` so existing `change` listeners (`render`) run; programmatic Reset syncs dropdowns explicitly.
- Do not modify `js/datepicker.js`, `js/calendar-math.js`, or calendar CSS rules except shared popover open-coordination hooks via callbacks from `js/app.js`.
- Commit only task-listed files; never commit `.gitignore` or `.superpowers/`.

## Review Focus
1. Programmatic `.value` changes on Reset → trigger labels & `aria-selected` must update (explicit `sync()` calls).
2. `fillSelect` runs before dropdown creation in `configureFilters()`; if `fillSelect` ever runs again, `sync()` rebuilds options from live `select.options` and `getCounts()` re-reads current rows.
3. Only one popover open at once: opening Vehicle closes Fuel and Calendar; opening Fuel closes Vehicle and Calendar; opening Calendar closes any open filter dropdown (wire via `app.js` where calendar open is triggered — calendar trigger is in `index.html`/`datepicker.js` internal listener; controller-approved approach: `document.addEventListener` or MutationObserver? Simpler: `app.js` adds a capture-phase `pointerdown`/`click` listener on `#date-range-trigger` that closes filter dropdowns BEFORE calendar's toggle handler runs — order doesn't matter since closing filter dropdowns doesn't touch calendar state!). Verify in test.
4. Narrow widths (481–560px, 320px): triggers with long option labels must not widen grid tracks or cause horizontal page scroll.
5. Keyboard/focus safety: closing via Escape/Enter/outside-click never leaves focus trapped in hidden popover or drops focus to `body` on keyboard commits.

---

### Task 1: Reusable Filter Dropdown Component (`js/select-dropdown.js`)

**Files:**
- Create: `js/select-dropdown.js`

**Interfaces:**
- `createFilterDropdown({ select, trigger, popover, onOpen })` → `{ sync(), open(), close(), isOpen() }`
  - `select` is hidden `<select>` element; `trigger` is `<button type="button" class="filter-select-trigger" aria-haspopup="listbox" aria-expanded="false">` containing `.fd-trigger-icon` (optional — JS can render icon into `.fd-trigger-icon` on init/sync or leave static icon in HTML; **pin**: JS populates `.fd-trigger-icon` on init and `.fd-trigger-label` text on `sync()`), `popover` is `<div class="filter-select-popover" role="listbox">` (JS toggles `popover.hidden` and sets `aria-label`).
  - `onOpen` (optional function) called at the beginning of `open()` before rendering so caller can close sibling dropdowns / calendar picker.

**Exact DOM produced inside `trigger` (preserve `.range-label`? No — use these pinned classes for select triggers):**
- Keep static chevron `.fd-chevron` if present in `trigger` from HTML, or let JS manage only `.fd-trigger-icon` and `.fd-trigger-label`. **Pin:** HTML in Task 2 provides `<span class="fd-trigger-icon" aria-hidden="true"></span><span class="fd-trigger-label">…</span>` and a static `<svg class="fd-chevron">` inside button. `datepicker`-style SVG helper in `select-dropdown.js` builds crisp 16px stroke icons (`fill="none"`, `stroke="currentColor"` or `var(--green)` via CSS, `stroke-width="1.7"`, `stroke-linecap="round"`, `stroke-linejoin="round"`).

**Exact option DOM inside `popover`:**
- Optional group container not needed; `popover` (or inner `.fd-options` div — pin direct children `div.fd-option` inside `popover` for simple CSS grid/flex) children:
  `<div class="fd-option" role="option" id="${popover.id}-opt-${index}" aria-selected="true|false" tabindex="0|-1" data-value="...">`
  containing:
  - `<span class="fd-option-icon" aria-hidden="true">` (SVG icon: for value `"all"` a 4-tile/grid icon; for `kind === "vehicle"` a car/vehicle SVG; for `kind === "fuel"` a droplet SVG — determine `kind` from `select.id === "vehicle-filter" ? "vehicle" : "fuel"` or explicit `kind` option passed in `createFilterDropdown({ ..., kind })` — **pin `kind` param `"vehicle" | "fuel"`**).
  - `<span class="fd-option-label">` (`textContent = option.textContent`).
  - `<span class="fd-option-count">` (`textContent = String(count)` where `count` from `getCounts?.().get(option.value)` — pass `getCounts` in factory params; omit/hide count span if `getCounts` not provided or value missing).
  - Selected checkmark: `<span class="fd-option-check" aria-hidden="true">` rendered only when selected (SVG check `M5 12l4 4L19 6`), placed after label and before count or rightmost — **pin rightmost after `.fd-option-count`** (CSS uses margin-left:auto on `.fd-option-count` or check to push meta right cleanly: pin CSS-friendly order `[icon, label, count, check]` with `.fd-option-count{margin-left:auto}` and `.fd-option-check` rightmost with fixed 16px slot so items without count align too — when count missing render empty `<span class="fd-option-check" aria-hidden="true"></span>` 16px slot for layout consistency, or always render `.fd-option-check` span container with SVG inside only when selected).

**Behavior:**
- `kind` parameter: `"vehicle"` or `"fuel"` passed by caller.
- `getCounts` parameter: function returning `Map` of `value → count` (`"all"` maps to total row count). Called when rendering popover list in `sync()`/`open()`.
- `sync()`:
  - Sets `.fd-trigger-label` text to selected `<option>`'s `textContent` (fallback first option text).
  - Sets `aria-label` on `popover` from `select` context (`"Vehicle options"` or `"Fuel type options"` — use `kind === "vehicle" ? "Vehicle options" : "Fuel type options"`).
  - Rebuilds option list from `select.options` when open (or always rebuild cheap list of <20 items — fine to rebuild on `sync()`, preserving focused option via `data-value` if open), sets `aria-selected` and roving `tabindex` (`"0"` on selected option, `"-1"` on others when closed/open focus target; ensure exactly one option has `tabindex="0"` — if no option matches `select.value`, first option gets `"0"`).
  - Populates `.fd-trigger-icon` once in factory init with vehicle/droplet SVG (color styled by CSS `.filter-select-trigger .fd-trigger-icon svg`).
- `open()`:
  - If already open, no-op. Calls `onOpen?.()` first. Sets `popover.hidden = false`, `trigger.setAttribute("aria-expanded", "true")`, renders options, focuses option matching `select.value` (fallback first) with `focus({ preventScroll: true })` and `tabindex` roving updated so focused option has `tabindex="0"`.
  - Registers document `pointerdown` (outside `popover` & `trigger` → `close()` — no focus change) and `keydown` listener (or keydown listener on `popover` and `trigger` — document keydown while open is fine as long as scoped to when `isOpen()` and ignored if another modal/picker consumed it: use `popover` `keydown` listener since focus is always inside popover while open via keyboard; pointer users don't need keyboard handler outside focused element — pin `popover.addEventListener("keydown", ...)` attached once in factory, no document keydown needed, simplifying cleanup!).
- `close()`:
  - Sets `popover.hidden = true`, `trigger.setAttribute("aria-expanded", "false")`, removes document `pointerdown` listener. Does not change focus unless caller explicitly asks (`close({ focusTrigger = false } = {})` — pin signature `close(focusTrigger = false)` so Escape/Enter pass `close(true)` to focus trigger with `preventScroll: true`).
- Trigger click toggles `open()`/`close()`.
- Selection via option click or Enter/Space on option: sets `select.value = option.dataset.value`, calls `sync()`, dispatches `new Event("change", { bubbles: true })` on `select`, then `close(true)` (focus returns to trigger). Order: dispatch `change` BEFORE `close(true)` or after both fine (note `app.js` `render()` doesn't touch dropdown DOM — safe).
- Keyboard inside popover:
  - `ArrowDown` / `ArrowUp` move focus among `.fd-option` elements with wrap-around (update `tabindex` roving + focus target with `preventScroll: true`, `option.scrollIntoView({ block: "nearest" })` only if needed — with <20 items list max-height ~260px scrollable, use `scrollIntoView({ block: "nearest" })` for keyboard nav).
  - `Home` / `End` first / last option.
  - `Enter` / `Space` (`event.preventDefault()` so Space doesn't scroll page or trigger button click twice) → select focused option.
  - `Escape` (`event.preventDefault()`, `event.stopPropagation()`) → `close(true)`. **Note:** calendar picker also listens on `document` for Escape — `stopPropagation()` on `Escape` inside dropdown prevents calendar from interfering (though `onOpen` coordination ensures calendar is closed anyway).
  - Type-ahead: single printable character keys (`event.key.length === 1` and not Ctrl/Meta/Alt) buffer keystrokes within 600ms and focus first option whose label starts with buffer (case-insensitive).

**Verify:**
1. `node -e "import('./js/select-dropdown.js').then(m => console.log(typeof m.createFilterDropdown))"` prints `function`.
2. `node --test` still 38/38 pass.
3. Commit `js/select-dropdown.js` (`feat: add modern filter dropdown component`).

---

### Task 2: Markup & Styles for Filter Dropdowns

**Files:**
- Modify: `index.html` (filter-fields section lines ~42–62)
- Modify: `styles.css` (append at end)

**Interfaces (consumed by Task 1 & Task 3):**
- In `.filter-fields`, replace `<label><span>Vehicle</span><select id="vehicle-filter">…</select></label>` and `<label><span>Fuel type</span><select id="fuel-filter">…</select></label>` with two wrappers (keep exact `<select>` inner option placeholder `<option value="all">All vehicles</option>` / `<option value="all">All fuel types</option>` so pre-JS markup and `fillSelect` work):
  - `.filter-select-field` containing `.field-label` text `Vehicle`, `<button type="button" id="vehicle-filter-trigger" class="filter-select-trigger" aria-haspopup="listbox" aria-expanded="false" aria-controls="vehicle-filter-popover">` with `<span class="fd-trigger-icon" aria-hidden="true"></span><span class="fd-trigger-label">All vehicles</span><svg class="fd-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg>`, `<select id="vehicle-filter" hidden><option value="all">All vehicles</option></select>`, `<div id="vehicle-filter-popover" class="filter-select-popover align-left" role="listbox" aria-label="Vehicle options" hidden></div>`.
  - Same for Fuel with ids `fuel-filter-trigger`, `fuel-filter-popover`, class `filter-select-popover align-right`, label `Fuel type`, default label `All fuel types`.

**CSS requirements (append clean block at end of `styles.css`):**
- `.filter-select-field{position:relative;display:flex;flex-direction:column;gap:3px;min-width:0}` and `.filter-select-field>.field-label` matching `.filter-fields label>span` typography.
- `.filter-select-field:has(.filter-select-popover:not([hidden])){z-index:45}` (same elevation trick as `.date-range-field`).
- `.filter-fields select[hidden]{display:none}`.
- `.filter-select-trigger` matches `.date-range-trigger` metrics (`width:100%;min-height:44px;height:44px;display:inline-flex;align-items:center;gap:8px;padding:7px 10px;background:#fff;border:1px solid var(--line);border-radius:8px;color:var(--ink);font-size:12px;font-weight:700;cursor:pointer`), hover & `[aria-expanded="true"]` border `var(--green)` (open halo `box-shadow:0 0 0 3px var(--green-soft)` optional — keep consistent with date trigger).
  - `.fd-trigger-icon{width:16px;height:16px;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;color:var(--green)} .fd-trigger-icon svg{width:16px;height:16px}`.
  - `.fd-trigger-label{flex:1;min-width:0;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`.
  - `.fd-chevron{width:14px;height:14px;flex-shrink:0;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;transition:transform .2s ease}` `.filter-select-trigger[aria-expanded="true"] .fd-chevron{transform:rotate(180deg)}`.
- `.filter-select-popover{position:absolute;top:calc(100% + 8px);z-index:90;min-width:max(100%,200px);width:max-content;max-width:min(270px,calc(100vw - 32px));max-height:280px;overflow-y:auto;padding:6px;background:var(--panel);border:1px solid var(--line);border-radius:14px;box-shadow:0 18px 48px rgba(32,55,45,.16),0 4px 12px rgba(32,55,45,.08)}` `.filter-select-popover[hidden]{display:none}` `.filter-select-popover.align-left{left:0}` `.filter-select-popover.align-right{right:0}`.
- `.fd-option{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:9px;cursor:pointer;color:var(--ink);font-size:12px;font-weight:500;outline:none;user-select:none}` `:hover{background:rgba(52,115,90,.07)}` `:focus-visible, &:focus` (`box-shadow:inset 0 0 0 2px rgba(52,115,90,.35)` or subtle background) `[aria-selected="true"]{background:var(--green-soft);color:var(--green-dark);font-weight:700}` (note: put `:focus` rule BEFORE `[aria-selected="true"]` or make focus outline non-conflicting box-shadow so selected + focused looks cohesive).
- `.fd-option-icon{width:28px;height:28px;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;border-radius:8px;background:var(--green-soft);color:var(--green-dark)} .fd-option-icon svg{width:15px;height:15px}` `.fd-option[aria-selected="true"] .fd-option-icon{background:#fff}` (nice contrast pop on selected row).
- `.fd-option-label{min-width:0;overflow-wrap:anywhere}` (or ellipsis with title? `white-space:nowrap` since `width:max-content` sizes popover to fit labels up to 270px — use `white-space:nowrap` and max-width 270px allows natural sizing).
- `.fd-option-count{margin-left:auto;padding-left:10px;color:var(--muted);font-size:11px;font-weight:600;font-variant-numeric:tabular-nums}` `.fd-option[aria-selected="true"] .fd-option-count{color:var(--green-dark)}`.
- `.fd-option-check{width:16px;height:16px;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;color:var(--green)} .fd-option-check svg{width:14px;height:14px}`.
- Responsive:
  - `@media(max-width:1050px)`: keep `.filter-fields` 4-track rule from calendar task (`minmax(240px,1.4fr) 1fr 1fr auto` or `minmax(0,1.5fr) 1fr 1fr auto` — **ensure `.date-range-field` and `.filter-select-field` all fit without overlap**; verify via CDP at 1000px and 600px). Note `.filter-fields select` media rule `width:100%` doesn't affect hidden selects or buttons.
  - `@media(max-width:760px)`: `.filter-fields` is 2-col (`minmax(0,1.5fr) 1fr 1fr auto` from Task 4 override — **update ≤760px grid to `1fr 1fr` so Date range spans full row and Vehicle + Fuel sit cleanly side-by-side** OR keep Date range full-width via `.date-range-field{grid-column:1 / -1}` at ≤760px and Vehicle/Fuel each in 1fr below Reset? With 4 items [DateRange, Vehicle, Fuel, Reset] in `1fr 1fr`: DateRange spans 2 (`1/-1`), Vehicle col 1, Fuel col 2, Reset wraps to row 3 col 1. Better: make Reset sit in its own neat spot — put `.filter-select-field` auto rows and at ≤760px set `.filter-fields{grid-template-columns:1fr 1fr}` `.date-range-field{grid-column:1 / -1}` and `.reset-button{grid-column:1 / -1;justify-content:center}` (full-width tidy Reset row on phones/tablets, or leave Reset auto in col 1). Verify visually via CDP screenshot at 600px and 390px so nothing looks awkward.)
  - Ensure at 481–560px triggers and labels don't overflow (`min-width:0` everywhere in grid tracks).
  - `@media(prefers-reduced-motion:reduce)` `.fd-chevron{transition:none}`.

**Commit:** `index.html` and `styles.css` (`feat: add filter dropdown markup and styles`).

---

### Task 3: Wire Dropdowns into App & Coordinate Popovers

**Files:**
- Modify: `js/app.js`

**Integration (controller pins exact details):**
- Import `createFilterDropdown` from `./select-dropdown.js`.
- Declare `let vehicleDropdown = null, fuelDropdown = null;` alongside existing top-level state (above `syncFilterPanel`).
- Update `syncFilterPanel()`: when `filterPanel.hidden` becomes true, also call `vehicleDropdown?.close(); fuelDropdown?.close();`.
- In `configureFilters()` after `fillSelect(...)` calls, create dropdowns once (if `!vehicleDropdown`):
  - Shared counts helper: `getCounts` closure returning a Map built from current `state.rows` — build lazily or cache `countMaps` alongside `recordDateSet` in `init()` (e.g. `vehicleCounts` and `fuelCounts` Maps built once after `state.rows` loads with `"all"` → `state.rows.length` and each group count; `getCounts` for vehicle dropdown returns `vehicleCounts`, for fuel returns `fuelCounts`). Add maps in `init()` next to `recordDateSet` assignment.
  - Instantiate:
    - `vehicleDropdown = createFilterDropdown({ select: elements.vehicle, trigger: $("#vehicle-filter-trigger"), popover: $("#vehicle-filter-popover"), kind: "vehicle", getCounts: () => vehicleCounts, onOpen: () => { fuelDropdown?.close(); datePicker?.close(); } })`
    - `fuelDropdown = createFilterDropdown({ select: elements.fuel, trigger: $("#fuel-filter-trigger"), popover: $("#fuel-filter-popover"), kind: "fuel", getCounts: () => fuelCounts, onOpen: () => { vehicleDropdown?.close(); datePicker?.close(); } })`
    - Call `vehicleDropdown.sync(); fuelDropdown.sync();` after creation.
- Coordinate Calendar opening → close filter dropdowns: in `bindEvents()` (or once after DOM query) add `$("#date-range-trigger").addEventListener("pointerdown", () => { vehicleDropdown?.close(); fuelDropdown?.close(); });` (also `"keydown"` when key Enter/Space? Click via keyboard Enter fires click not pointerdown — calendar trigger's own handler in `datepicker.js` listens to `click`. So instead listen `$("#date-range-trigger").addEventListener("click", () => { vehicleDropdown?.close(); fuelDropdown?.close(); });` — if popover closes on `pointerdown` outside-click already, non-issue, and click catches keyboard-open). Also if user tabs to bar presets (`elements.presets` click handler) or Reset and activates them while dropdown open, `applyPeriod` closes them if `syncFilterPanel` doesn't — add `vehicleDropdown?.close(); fuelDropdown?.close();` in `applyPeriod` or leave outside-click handling; adding them in `applyPeriod` is harmless and clean.
- Reset button handler: after setting `elements.vehicle.value="all";elements.fuel.value="all";`, call `vehicleDropdown?.sync();fuelDropdown?.sync();` (before `applyPeriod` is fine since `applyPeriod` re-renders dashboard once).
- Existing `elements.vehicle.addEventListener("change",render)` and `elements.fuel.addEventListener("change",render)` stay UNTOUCHED — dropdown's dispatched `change` triggers `render()`.
- Verify `fillSelect` in `configureFilters` works with `<select hidden>` — `select.replaceChildren` and `append` work identically on hidden selects.

**Controller browser verification** (run by controller after Task 3 review, not implementer):
- `node --test` 38 pass; headless Edge CDP suite + screenshots (desktop, mobile 390px, tablet 600px), console error check.

**Commit:** `js/app.js` (`feat: wire modern dropdowns into dashboard filters`).

## Self-Review Notes
- Spec coverage: trigger styling, icon tiles, count badges, checkmarks, keyboard/type-ahead, hidden select contract, mutual popover exclusivity, mobile overflow, Reset sync — all mapped to Tasks 1–3.
- Task order: Task 1 JS component → Task 2 HTML/CSS (using Task 1's pinned DOM contract) → Task 3 `app.js` wiring. Exact interface names (`createFilterDropdown({ select, trigger, popover, kind, getCounts, onOpen })`, methods `{ sync, open, close(focusTrigger), isOpen }`) consistent across all three tasks.
