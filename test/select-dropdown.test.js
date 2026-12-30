import test from "node:test";
import assert from "node:assert/strict";
import { isMotorbikeValue, createFilterDropdown } from "../js/select-dropdown.js";

test("detects motorbike vehicle labels for motorbike icon", () => {
  for (const label of ["Motor", "motor", "Motorbike", "Scooter 150", "E-Bike", "Moped"]) {
    assert.equal(isMotorbikeValue(label), true, label);
  }
  for (const label of ["Car", "Perodua Myvi", "Toyota Hilux", "all", "", null, undefined]) {
    assert.equal(isMotorbikeValue(label), false, String(label));
  }
});

test("dropdown module exports factory without touching DOM at import time", () => {
  assert.equal(typeof createFilterDropdown, "function");
});
