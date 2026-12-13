import test from "node:test";
import assert from "node:assert/strict";
import { rangesOverlap } from "../src/logic/overlap.js";
import { validateBooking } from "../src/logic/booking.js";
import { calculatePrice } from "../src/logic/pricing.js";
import { haversineDistance } from "../src/logic/distance.js";
import { filterLots } from "../src/logic/filters.js";
import { maskPlate, deleteOldPlates } from "../src/logic/plate.js";

test("overlap rejects intersecting ranges", () => {
  assert.equal(
    rangesOverlap("2026-01-01T10:00", "2026-01-01T12:00", "2026-01-01T11:00", "2026-01-01T13:00"),
    true,
  );
});

test("adjacent ranges do not overlap", () => {
  assert.equal(
    rangesOverlap("2026-01-01T10:00", "2026-01-01T12:00", "2026-01-01T12:00", "2026-01-01T13:00"),
    false,
  );
});

test("booking rejects end before or equal to start", () => {
  const now = new Date("2025-01-01T00:00");
  assert.equal(
    validateBooking("2026-01-01T10:00", "2026-01-01T10:00", now).message,
    "End time must be after the start time.",
  );
});

test("booking rejects missing or invalid datetime values", () => {
  const now = new Date("2025-01-01T00:00");
  assert.equal(
    validateBooking("", "2026-01-01T11:00", now).message,
    "End time must be after the start time.",
  );
  assert.equal(
    validateBooking("not-a-time", "2026-01-01T11:00", now).message,
    "End time must be after the start time.",
  );
});

test("booking rejects lengths outside 30 minutes to 8 hours", () => {
  const now = new Date("2025-01-01T00:00");
  assert.equal(validateBooking("2026-01-01T10:00", "2026-01-01T10:29", now).valid, false);
  assert.equal(validateBooking("2026-01-01T10:00", "2026-01-01T18:01", now).valid, false);
});

test("booking accepts 30 minutes and 8 hours", () => {
  const now = new Date("2025-01-01T00:00");
  assert.equal(validateBooking("2026-01-01T10:00", "2026-01-01T10:30", now).valid, true);
  assert.equal(validateBooking("2026-01-01T10:00", "2026-01-01T18:00", now).valid, true);
});

test("booking rejects past start", () => {
  const now = new Date("2026-01-01T10:30");
  assert.equal(validateBooking("2026-01-01T10:00", "2026-01-01T11:00", now).valid, false);
});

test("price uses exact hourly multiplication", () => {
  assert.equal(calculatePrice(3.5, "2026-01-01T10:00", "2026-01-01T11:30"), 5.25);
});

test("haversine distance returns known approximate distance", () => {
  const km = haversineDistance(0, 0, 0, 1);
  assert.ok(km > 111 && km < 112);
});

test("combined filters apply price, covered and EV", () => {
  const lots = [
    { hourlyPrice: 2, covered: true, ev: true, lat: 0, lng: 0 },
    { hourlyPrice: 5, covered: true, ev: true, lat: 1, lng: 1 },
  ];
  assert.equal(filterLots(lots, { maxPrice: 3, covered: true, ev: true }).length, 1);
});

test("filter applies distance from destination", () => {
  const lots = [
    { hourlyPrice: 2, covered: true, ev: true, lat: 0, lng: 0 },
    { hourlyPrice: 2, covered: true, ev: true, lat: 10, lng: 10 },
  ];
  assert.equal(filterLots(lots, { maxDistance: 100 }, { lat: 0, lng: 0 }).length, 1);
});

test("plates are masked to first letter and asterisks", () => {
  assert.equal(maskPlate("ABC 123"), "A***");
});

test("plates are deleted 30 days after booking end", () => {
  const now = new Date("2026-03-01T00:00");
  const cleaned = deleteOldPlates(
    [
      { plate: "ABC123", end: "2026-01-01T00:00" },
      { plate: "XYZ789", end: "2026-02-28T00:00" },
    ],
    now,
  );
  assert.equal(cleaned[0].plate, null);
  assert.equal(cleaned[1].plate, "XYZ789");
});
