const SVG_NS = "http://www.w3.org/2000/svg";
const TYPEAHEAD_TIMEOUT_MS = 600;
let dropdownSeq = 0;

function el(tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

function createSvg(paths) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "16");
  svg.setAttribute("height", "16");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.8");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");

  for (const spec of paths) {
    const node = document.createElementNS(SVG_NS, spec.tag);
    for (const [name, value] of Object.entries(spec.attrs)) {
      node.setAttribute(name, value);
    }
    svg.appendChild(node);
  }
  return svg;
}

function createGridIcon() {
  return createSvg([
    { tag: "rect", attrs: { x: "3", y: "3", width: "7", height: "7", rx: "1.5" } },
    { tag: "rect", attrs: { x: "14", y: "3", width: "7", height: "7", rx: "1.5" } },
    { tag: "rect", attrs: { x: "3", y: "14", width: "7", height: "7", rx: "1.5" } },
    { tag: "rect", attrs: { x: "14", y: "14", width: "7", height: "7", rx: "1.5" } }
  ]);
}

function createCarIcon() {
  return createSvg([
    { tag: "path", attrs: { d: "M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2" } },
    { tag: "circle", attrs: { cx: "7", cy: "17", r: "2" } },
    { tag: "path", attrs: { d: "M9 17h6" } },
    { tag: "circle", attrs: { cx: "17", cy: "17", r: "2" } }
  ]);
}

function createDropletIcon() {
  return createSvg([
    { tag: "path", attrs: { d: "M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" } }
  ]);
}

function createCheckIcon() {
  return createSvg([
    { tag: "path", attrs: { d: "M5 12l4 4L19 6" } }
  ]);
}

function createMotorbikeIcon() {
  return createSvg([
    { tag: "path", attrs: { d: "m18 14-1-3" } },
    { tag: "path", attrs: { d: "m3 9 6 2a2 2 0 0 1 2-2h2a2 2 0 0 1 1.99 1.81" } },
    { tag: "path", attrs: { d: "M8 17h3a1 1 0 0 0 1-1 6 6 0 0 1 6-6 1 1 0 0 0 1-1v-.75A5 5 0 0 0 17 5" } },
    { tag: "circle", attrs: { cx: "19", cy: "17", r: "3" } },
    { tag: "circle", attrs: { cx: "5", cy: "17", r: "3" } }
  ]);
}

export function isMotorbikeValue(value) {
  return /motor|bike|scooter|moped/i.test(String(value ?? ""));
}

function createVehicleIcon(value) {
  return isMotorbikeValue(value) ? createMotorbikeIcon() : createCarIcon();
}

function createOptionIcon(value, kind) {
  if (value === "all") return createGridIcon();
  if (kind === "vehicle") return createVehicleIcon(value);
  return createDropletIcon();
}

export function createFilterDropdown({
  select,
  trigger,
  popover,
  kind: kindParam,
  getCounts,
  onOpen
}) {
  const kind = kindParam || (select.id === "vehicle-filter" ? "vehicle" : "fuel");
  const instanceId = ++dropdownSeq;
  let openState = false;
  let opening = false;
  let typeBuffer = "";
  let lastKeyTime = 0;

  let iconSlot = trigger.querySelector(".fd-trigger-icon");
  if (!iconSlot) {
    iconSlot = el("span", "fd-trigger-icon");
    iconSlot.setAttribute("aria-hidden", "true");
    trigger.prepend(iconSlot);
  }
  iconSlot.replaceChildren(kind === "vehicle" ? createCarIcon() : createDropletIcon());
  iconSlot.setAttribute("data-icon-kind", kind === "vehicle" ? "car" : "fuel");

  let labelSlot = trigger.querySelector(".fd-trigger-label");
  if (!labelSlot) {
    labelSlot = el("span", "fd-trigger-label");
    const chevron = trigger.querySelector(".fd-chevron");
    if (chevron) trigger.insertBefore(labelSlot, chevron);
    else trigger.appendChild(labelSlot);
  }

  popover.hidden = true;
  popover.setAttribute("aria-label", kind === "vehicle" ? "Vehicle options" : "Fuel type options");
  trigger.setAttribute("aria-expanded", "false");

  function getOptionElements() {
    return Array.from(popover.querySelectorAll(".fd-option"));
  }

  function setRovingTabindex(target) {
    const items = getOptionElements();
    for (const item of items) {
      item.setAttribute("tabindex", item === target ? "0" : "-1");
    }
  }

  function selectedSourceOption(options) {
    return (
      options.find((option) => option.value === select.value) ||
      (select.selectedIndex >= 0 ? options[select.selectedIndex] : null) ||
      options[0] ||
      null
    );
  }

  function buildOptionNode(option, index, selectedValue, counts) {
    const isSelected = option.value === selectedValue;
    const item = el("div", "fd-option");
    item.setAttribute("role", "option");
    item.id = `${popover.id || "fd-popover"}-${instanceId}-${index}`;
    item.setAttribute("aria-selected", isSelected ? "true" : "false");
    item.setAttribute("tabindex", "-1");
    item.setAttribute("data-value", option.value);
    item.title = option.textContent;

    const iconWrap = el("span", "fd-option-icon");
    iconWrap.setAttribute("aria-hidden", "true");
    iconWrap.appendChild(createOptionIcon(option.value, kind));

    const label = el("span", "fd-option-label");
    label.textContent = option.textContent;

    const countWrap = el("span", "fd-option-count");
    let count;
    if (counts && typeof counts.get === "function") count = counts.get(option.value);
    else if (counts && typeof counts === "object") count = counts[option.value];
    if (typeof count === "number" && Number.isFinite(count)) countWrap.textContent = String(count);

    const checkWrap = el("span", "fd-option-check");
    checkWrap.setAttribute("aria-hidden", "true");
    if (option.value === selectedValue) checkWrap.appendChild(createCheckIcon());

    item.append(iconWrap, label, countWrap, checkWrap);
    return item;
  }

  function focusOptionNode(node, scroll = true) {
    if (!node) return;
    setRovingTabindex(node);
    node.focus({ preventScroll: true });
    if (scroll && typeof node.scrollIntoView === "function") {
      node.scrollIntoView({ block: "nearest" });
    }
  }

  function chooseOption(node) {
    if (!node) return;
    select.value = node.getAttribute("data-value");
    try {
      sync();
      select.dispatchEvent(new Event("change", { bubbles: true }));
    } finally {
      close(true);
    }
  }

  function onTriggerClick() {
    if (openState) close();
    else open();
  }

  function onDocumentPointerDown(event) {
    const target = event.target;
    if (!target) return;
    if (!popover.contains(target) && !trigger.contains(target)) {
      close();
    }
  }

  function onDocumentFocusIn(event) {
    const target = event.target;
    if (!openState || !target) return;
    if (!popover.contains(target) && !trigger.contains(target)) {
      close();
    }
  }

  function onTriggerKeyDown(event) {
    if (!openState) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    }
  }

  function onPopoverClick(event) {
    const target = event.target;
    if (!target || typeof target.closest !== "function") return;
    const item = target.closest(".fd-option");
    if (item && popover.contains(item)) {
      chooseOption(item);
    }
  }

  function onPopoverFocusIn(event) {
    const target = event.target;
    if (!target || typeof target.closest !== "function") return;
    const item = target.closest(".fd-option");
    if (item && popover.contains(item)) {
      setRovingTabindex(item);
    }
  }

  function onPopoverKeyDown(event) {
    if (!openState) return;
    const items = getOptionElements();

    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close(true);
      return;
    }

    if (!items.length) return;

    const activeIndex = items.indexOf(document.activeElement);
    const currentIndex = activeIndex >= 0
      ? activeIndex
      : Math.max(0, items.findIndex((item) => item.getAttribute("tabindex") === "0"));

    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        focusOptionNode(items[(currentIndex + 1) % items.length]);
        return;
      case "ArrowUp":
        event.preventDefault();
        focusOptionNode(items[(currentIndex - 1 + items.length) % items.length]);
        return;
      case "Home":
        event.preventDefault();
        focusOptionNode(items[0]);
        return;
      case "End":
        event.preventDefault();
        focusOptionNode(items[items.length - 1]);
        return;
      case "Enter":
      case " ":
        event.preventDefault();
        chooseOption(items[currentIndex]);
        return;
      default:
        break;
    }

    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      const now = Date.now();
      if (now - lastKeyTime > TYPEAHEAD_TIMEOUT_MS) typeBuffer = "";
      typeBuffer += event.key.toLowerCase();
      lastKeyTime = now;

      const match = items.find((item) => {
        const label = item.querySelector(".fd-option-label");
        return label && label.textContent.toLowerCase().startsWith(typeBuffer);
      });
      if (match) focusOptionNode(match);
    }
  }

  trigger.addEventListener("click", onTriggerClick);
  trigger.addEventListener("keydown", onTriggerKeyDown);
  popover.addEventListener("click", onPopoverClick);
  popover.addEventListener("keydown", onPopoverKeyDown);
  popover.addEventListener("focusin", onPopoverFocusIn);

  function open() {
    if (openState || opening) return;
    opening = true;
    try {
      if (typeof onOpen === "function") onOpen();
    } finally {
      opening = false;
    }

    openState = true;
    typeBuffer = "";
    lastKeyTime = 0;
    popover.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    sync();

    const items = getOptionElements();
    if (items.length) {
      const target = items.find((item) => item.getAttribute("data-value") === select.value) || items[0];
      focusOptionNode(target);
    }

    document.addEventListener("pointerdown", onDocumentPointerDown);
    document.addEventListener("focusin", onDocumentFocusIn);
  }

  function close(focusTrigger = false) {
    openState = false;
    typeBuffer = "";
    lastKeyTime = 0;
    popover.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    document.removeEventListener("pointerdown", onDocumentPointerDown);
    document.removeEventListener("focusin", onDocumentFocusIn);

    const items = getOptionElements();
    if (items.length) {
      const target = items.find((item) => item.getAttribute("data-value") === select.value) || items[0];
      setRovingTabindex(target);
    }

    if (focusTrigger) {
      trigger.focus({ preventScroll: true });
    }
  }

  function isOpen() {
    return Boolean(openState);
  }

  function sync() {
    const sourceOptions = Array.from(select.options);
    const selectedOption = selectedSourceOption(sourceOptions);
    const selectedLabel = selectedOption ? selectedOption.textContent : "";
    labelSlot.textContent = selectedLabel;
    trigger.title = selectedLabel;
    if (kind === "vehicle") {
      const nextIconKind = select.value !== "all" && isMotorbikeValue(select.value) ? "moto" : "car";
      if (iconSlot.getAttribute("data-icon-kind") !== nextIconKind) {
        iconSlot.replaceChildren(nextIconKind === "moto" ? createMotorbikeIcon() : createCarIcon());
        iconSlot.setAttribute("data-icon-kind", nextIconKind);
      }
    }
    popover.setAttribute("aria-label", kind === "vehicle" ? "Vehicle options" : "Fuel type options");

    const previousActive = document.activeElement;
    const hadFocusInside = Boolean(previousActive && popover.contains(previousActive));
    const previousItem = hadFocusInside && typeof previousActive.closest === "function"
      ? previousActive.closest(".fd-option")
      : null;
    const previousFocusValue = previousItem ? previousItem.getAttribute("data-value") : null;

    const selectedValue = select.value;
    const counts = typeof getCounts === "function" ? getCounts() : null;
    const nodes = sourceOptions.map((option, index) => buildOptionNode(option, index, selectedValue, counts));
    popover.replaceChildren(...nodes);

    const items = getOptionElements();
    if (!items.length) return;

    let rovingTarget = items.find((item) => item.getAttribute("data-value") === selectedValue) || items[0];
    if (openState && previousFocusValue !== null) {
      const previousMatch = items.find((item) => item.getAttribute("data-value") === previousFocusValue);
      if (previousMatch) rovingTarget = previousMatch;
    }
    setRovingTabindex(rovingTarget);

    if (hadFocusInside) {
      rovingTarget.focus({ preventScroll: true });
    }
  }

  sync();

  return { sync, open, close, isOpen };
}
