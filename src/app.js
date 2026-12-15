import * as store from "./data/store.js";
import { rangesOverlap, cancelledBookingsAreIgnored } from "./logic/overlap.js";
import { validateBooking } from "./logic/booking.js";
import { calculatePrice } from "./logic/pricing.js";
import { filterLots } from "./logic/filters.js";
import { maskPlate, deleteOldPlates } from "./logic/plate.js";

const main = document.querySelector("#main");
const liveRegion = document.querySelector("#live-region");
let sensorTimer = null;
let lastAnnouncement = 0;

function escapeHtml(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[char],
  );
}

function requireLogin() {
  const user = store.getCurrentUser();
  if (!user) {
    location.hash = "login";
    return null;
  }
  return user;
}

function requireAdmin() {
  const user = requireLogin();
  if (!user) return null;
  if (user.role !== "admin") {
    main.innerHTML = `<section role="alert"><h1>Access denied</h1><p>You do not have access to this page.</p></section>`;
    return null;
  }
  return user;
}

function updateNavigation() {
  const user = store.getCurrentUser();
  document.querySelector("#login-nav").hidden = Boolean(user);
  document.querySelector("#logout-button").hidden = !user;
  document.querySelector("#admin-nav").hidden = user?.role !== "admin";
}

function formatMoney(value) {
  return new Intl.NumberFormat("fi-FI", { style: "currency", currency: "EUR" }).format(value);
}

function formatDate(value) {
  return new Intl.DateTimeFormat("fi-FI", { dateStyle: "medium", timeStyle: "short" }).format(
    new Date(value),
  );
}

function formatLocalDateTime(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

function getInitialBookingTimes() {
  const start = new Date();
  start.setSeconds(0, 0);
  start.setMinutes(Math.ceil(start.getMinutes() / 30) * 30);
  if (start.getTime() <= Date.now()) start.setMinutes(start.getMinutes() + 30);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  return { start: formatLocalDateTime(start), end: formatLocalDateTime(end) };
}

async function renderLogin() {
  main.innerHTML = `
    <section class="card" style="max-width:520px;margin:auto">
      <h1>Welcome back</h1>
      <form id="login-form">
        <label>Email <input name="email" type="email" autocomplete="username" required /></label>
        <label>Password <input name="password" type="password" autocomplete="current-password" required /></label>
        <p id="auth-error" class="error" role="alert"></p>
        <button type="submit">Login</button>
        <a class="button button-secondary" href="#register" style="margin-left:.5rem">Create account</a>
      </form>
    </section>`;
  document.querySelector("#login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await store.login(String(form.get("email")), String(form.get("password")));
      updateNavigation();
      location.hash = "lots";
    } catch (error) {
      document.querySelector("#auth-error").textContent = error.message;
    }
  });
}

async function renderRegister() {
  main.innerHTML = `
    <section class="card" style="max-width:520px;margin:auto">
      <h1>Create account</h1>
      <form id="register-form">
        <label>Name <input name="name" autocomplete="name" required /></label>
        <label>Email <input name="email" type="email" autocomplete="email" required /></label>
        <label>Password <input name="password" type="password" autocomplete="new-password" required /></label>
        <p id="auth-error" class="error" role="alert"></p>
        <button type="submit">Register</button>
      </form>
    </section>`;
  document.querySelector("#register-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password"));
    if (password.length < 8) {
      document.querySelector("#auth-error").textContent = "Password must be at least 8 characters.";
      return;
    }
    try {
      await store.register(String(form.get("name")), String(form.get("email")), password);
      updateNavigation();
      location.hash = "lots";
    } catch (error) {
      document.querySelector("#auth-error").textContent = error.message;
    }
  });
}

function freeCount(lot) {
  return lot.spaces.filter((space) => space.status === "Free").length;
}

async function renderLots() {
  main.innerHTML = `
    <section class="hero">
      <div><p class="lead">Find parking across Helsinki, Finland</p><h1>Park with less circling.</h1></div>
      <div class="simulator" aria-label="Sensor simulator status">
        <span class="badge">Simulated data</span>
        <span id="last-update">Last update: not yet run</span>
      </div>
    </section>
    <form class="filters" id="filters">
      <label>Maximum price (€/hour)<input name="maxPrice" type="number" min="0" step="0.25" /></label>
      <label>Destination latitude<input name="lat" type="number" step="any" value="60.1712" /></label>
      <label>Destination longitude<input name="lng" type="number" step="any" value="24.9503" /></label>
      <label>Maximum distance (km)<input name="maxDistance" type="number" min="0" step="0.5" /></label>
      <label class="check-label"><input name="covered" type="checkbox" /> Covered</label>
      <label class="check-label"><input name="ev" type="checkbox" /> EV charging</label>
      <button type="submit">Apply filters</button>
      <button type="button" id="toggle-view" class="button-secondary">Map view</button>
    </form>
    <div id="lots-view"></div>`;
  document.querySelector("#toggle-view").addEventListener("click", () => {
    const button = document.querySelector("#toggle-view");
    const mapMode = button.dataset.mode !== "map";
    button.dataset.mode = mapMode ? "map" : "list";
    button.textContent = mapMode ? "List view" : "Map view";
    drawLots(mapMode);
  });
  document.querySelector("#filters").addEventListener("submit", (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const destination = { lat: Number(form.get("lat")), lng: Number(form.get("lng")) };
    const filters = {
      maxPrice: form.get("maxPrice"),
      maxDistance: form.get("maxDistance"),
      covered: form.has("covered"),
      ev: form.has("ev"),
    };
    drawLots(document.querySelector("#toggle-view").dataset.mode === "map", filters, destination);
  });
  drawLots(false);
  startSensorSimulator();
}

function drawLots(mapMode = false, filters = {}, destination = null) {
  let lots = filterLots(store.getLots(), filters, destination);
  const favorites = store.getState().favorites || [];
  lots.sort((a, b) => Number(favorites.includes(b.id)) - Number(favorites.includes(a.id)));
  const view = document.querySelector("#lots-view");
  if (!mapMode) {
    view.innerHTML = `<div class="card-grid">${lots
      .map(
        (lot) => `
      <article class="card">
        <h2>${escapeHtml(lot.name)}</h2>
        <p>${escapeHtml(lot.address)}, ${escapeHtml(lot.city)}</p>
        <p><strong>${freeCount(lot)} free spaces</strong> · ${formatMoney(lot.hourlyPrice)}/hour</p>
        ${lot.distanceKm != null ? `<p>${lot.distanceKm.toFixed(1)} km away</p>` : ""}
        <p>${lot.covered ? "Covered" : "Open"} · ${lot.ev ? "EV charging" : "No EV charging"}</p>
        <button type="button" data-favorite="${lot.id}" class="button-secondary">${favorites.includes(lot.id) ? "★ Favorite" : "☆ Favorite"}</button>
        <a class="button" href="#lot/${lot.id}" style="display:inline-flex;margin-left:.5rem">View lot</a>
      </article>`,
      )
      .join("")}</div>`;
    view.queryAll?.();
    view.querySelectorAll("[data-favorite]").forEach((button) =>
      button.addEventListener("click", () => {
        store.toggleFavorite(button.dataset.favorite);
        drawLots(false);
      }),
    );
    return;
  }
  view.innerHTML = `<div id="map" role="region" aria-label="Map of parking lots"></div>`;
  if (!window.L) {
    view.innerHTML = `<p role="alert">The map could not be loaded. Showing the list of lots instead.</p>${view.innerHTML}`;
    drawLots(false, filters, destination);
    return;
  }
  try {
    const map = L.map("map").setView([60.1712, 24.9503], 13);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
    }).addTo(map);
    lots.forEach((lot) =>
      L.marker([lot.lat, lot.lng])
        .addTo(map)
        .bindPopup(
          `<strong>${escapeHtml(lot.name)}</strong><br>${freeCount(lot)} free spaces<br><a href="#lot/${lot.id}">View lot</a>`,
        ),
    );
  } catch {
    view.innerHTML = `<p role="alert">The map could not be loaded. Showing the list of lots instead.</p>`;
    drawLots(false, filters, destination);
  }
}

function startSensorSimulator() {
  clearInterval(sensorTimer);
  const update = () => {
    const state = store.getState();
    const now = Date.now();
    const activeSpaces = new Set(
      state.bookings
        .filter(
          (booking) =>
            booking.status !== "Cancelled" &&
            new Date(booking.start).getTime() <= now &&
            now < new Date(booking.end).getTime(),
        )
        .map((booking) => booking.spaceId),
    );
    const eligible = [];
    state.lots.forEach((lot) =>
      lot.spaces.forEach((space) => {
        if (!activeSpaces.has(space.id)) eligible.push({ lotId: lot.id, space });
      }),
    );
    if (!eligible.length) return;
    const count = 1 + Math.floor(Math.random() * 3);
    const changed = eligible.sort(() => Math.random() - 0.5).slice(0, count);
    changed.forEach(({ lotId, space }) => {
      const next = space.status === "Occupied" ? "Free" : "Occupied";
      space.status = next;
      state.occupancyLog.push({
        lotId,
        spaceId: space.id,
        status: next,
        timestamp: new Date().toISOString(),
        simulated: true,
      });
    });
    store.saveState(state);
    const timeText = new Intl.DateTimeFormat("fi-FI", { timeStyle: "medium" }).format(new Date());
    const updateLabel = document.querySelector("#last-update");
    if (updateLabel) updateLabel.textContent = `Last update: ${timeText}`;
    if (Date.now() - lastAnnouncement >= 5000) {
      liveRegion.textContent = `Simulated occupancy changed for ${changed.length} parking spaces.`;
      lastAnnouncement = Date.now();
    }
  };
  update();
  sensorTimer = setInterval(update, 5000 + Math.floor(Math.random() * 5001));
}

async function renderLot(lotId) {
  const lot = store.getLots().find((item) => item.id === lotId);
  if (!lot) {
    main.innerHTML = "<h1>Lot not found</h1>";
    return;
  }
  main.innerHTML = `
    <a class="button button-secondary" href="#lots">← Back to lots</a>
    <div class="hero"><div><h1>${escapeHtml(lot.name)}</h1><p class="lead">${escapeHtml(lot.address)}</p></div></div>
    <div class="section">
      <h2>Parking spaces</h2>
      <div class="space-grid">${lot.spaces
        .map(
          (space) => `
        <article class="space">
          <strong>${escapeHtml(space.label)}</strong>
          <span class="status status-${space.status.toLowerCase()}" aria-label="Status: ${escapeHtml(space.status)}">
            ${space.status === "Free" ? "●" : space.status === "Reserved" ? "■" : "▲"} ${escapeHtml(space.status)}
          </span>
          <span>${space.covered ? "Covered" : "Open"} · ${space.ev ? "EV charging" : "No EV"}</span>
          ${space.status === "Free" ? `<button type="button" data-reserve="${space.id}">Reserve</button>` : "<span>Unavailable</span>"}
        </article>`,
        )
        .join("")}</div>
    </div>`;
  main.querySelectorAll("[data-reserve]").forEach((button) => {
    button.addEventListener("click", () => renderReserve(lotId, button.dataset.reserve));
  });
}

function renderReserve(lotId, spaceId) {
  const user = requireLogin();
  if (!user) return;
  const lot = store.getLots().find((item) => item.id === lotId);
  const space = lot.spaces.find((item) => item.id === spaceId);
  const initialTimes = getInitialBookingTimes();
  main.innerHTML = `
    <a class="button button-secondary" href="#lot/${lot.id}">← Back to space</a>
    <section class="card" style="max-width:680px;margin:1.5rem auto">
      <h1>Reserve ${escapeHtml(space.label)}</h1>
      <p>${escapeHtml(lot.name)} · ${formatMoney(lot.hourlyPrice)} per hour</p>
      <form id="reserve-form">
        <label>Start time<input name="start" type="datetime-local" step="60" value="${initialTimes.start}" required /></label>
        <label>End time<input name="end" type="datetime-local" step="60" value="${initialTimes.end}" required /></label>
        <label>License plate (fake plate for demo)<input name="plate" required maxlength="12" pattern="[A-Za-z0-9 -]+" /></label>
        <p id="booking-error" class="error" role="alert"></p>
        <p id="booking-total"></p>
        <button type="submit">Continue to mock payment</button>
      </form>
    </section>`;
  const form = document.querySelector("#reserve-form");
  const startInput = form.elements.start;
  const endInput = form.elements.end;
  const updatePrice = () => {
    const formData = new FormData(form);
    const start = formData.get("start");
    const end = formData.get("end");
    if (start && end) {
      const price = calculatePrice(lot.hourlyPrice, start, end);
      document.querySelector("#booking-total").textContent =
        `Estimated total: ${formatMoney(price)}`;
    }
  };
  startInput.addEventListener("change", () => {
    if (!startInput.value) return;
    if (!endInput.value || new Date(endInput.value) <= new Date(startInput.value)) {
      const nextEnd = new Date(new Date(startInput.value).getTime() + 60 * 60 * 1000);
      endInput.value = formatLocalDateTime(nextEnd);
    }
    updatePrice();
  });
  form.addEventListener("input", updatePrice);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const formData = new FormData(form);
    const start = String(formData.get("start"));
    const end = String(formData.get("end"));
    const plate = String(formData.get("plate")).trim();
    const validation = validateBooking(start, end);
    if (!validation.valid) {
      document.querySelector("#booking-error").textContent = validation.message;
      return;
    }
    renderMockPayment(lot, space, start, end, plate);
  });
}

function renderMockPayment(lot, space, start, end, plate) {
  const total = calculatePrice(lot.hourlyPrice, start, end);
  main.innerHTML = `
    <section class="card" style="max-width:680px;margin:auto">
      <h1>Mock payment</h1>
      <p><strong>This is a mock payment. No real money is charged.</strong></p>
      <div class="receipt">
        <h2>Receipt</h2>
        <p>Lot: ${escapeHtml(lot.name)} · Space: ${escapeHtml(space.label)}</p>
        <p>Time: ${escapeHtml(formatDate(start))} to ${escapeHtml(formatDate(end))}</p>
        <p>Plate: ${escapeHtml(maskPlate(plate))}</p>
        <p><strong>Total: ${formatMoney(total)}</strong></p>
      </div>
      <button id="pay-button" type="button">Confirm mock payment</button>
    </section>`;
  document.querySelector("#pay-button").addEventListener("click", () => {
    const result = checkAndSaveBooking({
      lotId: lot.id,
      spaceId: space.id,
      start,
      end,
      plate,
      fee: total,
    });
    if (!result.ok) {
      main.innerHTML += `<p class="error" role="alert">${escapeHtml(result.message)}</p>`;
      return;
    }
    liveRegion.textContent = "Mock payment complete. Booking confirmed.";
    location.hash = "history";
  });
}

function checkAndSaveBooking({ lotId, spaceId, start, end, plate, fee }) {
  const validation = validateBooking(start, end);
  if (!validation.valid) return { ok: false, message: validation.message };
  const state = store.getState();
  const conflict = state.bookings.some(
    (booking) =>
      booking.lotId === lotId &&
      booking.spaceId === spaceId &&
      cancelledBookingsAreIgnored(booking) &&
      rangesOverlap(start, end, booking.start, booking.end),
  );
  if (conflict) {
    return {
      ok: false,
      message: "This space is already booked for that time. Choose another space or time.",
    };
  }
  const user = store.getCurrentUser();
  state.bookings.push({
    id: `booking-${crypto.randomUUID()}`,
    userId: user.id,
    lotId,
    spaceId,
    start,
    end,
    plate,
    fee,
    status: "Active",
    paymentStatus: "Paid (mock)",
  });
  store.saveState(state);
  return { ok: true };
}

async function renderHistory() {
  const user = requireLogin();
  if (!user) return;
  let state = store.getState();
  state.bookings = deleteOldPlates(state.bookings);
  store.saveState(state);
  state = store.getState();
  const now = Date.now();
  const bookings = state.bookings
    .filter((booking) => booking.userId === user.id)
    .sort((a, b) => new Date(b.start) - new Date(a.start));
  const groups = [
    [
      "Active",
      bookings.filter(
        (booking) => booking.status !== "Cancelled" && new Date(booking.end).getTime() >= now,
      ),
    ],
    [
      "Past",
      bookings.filter(
        (booking) => booking.status !== "Cancelled" && new Date(booking.end).getTime() < now,
      ),
    ],
    ["Cancelled", bookings.filter((booking) => booking.status === "Cancelled")],
  ];
  main.innerHTML = `
    <h1>My bookings</h1>
    <label class="check-label" style="max-width:260px">
      <input id="reminder-toggle" type="checkbox" ${user.remindersEnabled ? "checked" : ""} /> Reminder 15 minutes before end
    </label>
    ${groups
      .map(
        ([name, items]) => `
      <section class="section"><h2>${name}</h2>
        ${items.length ? `<div class="card-grid">${items.map((booking) => bookingCard(state, booking)).join("")}</div>` : `<p>No ${name.toLowerCase()} bookings.</p>`}
      </section>`,
      )
      .join("")}`;
  document.querySelector("#reminder-toggle").addEventListener("change", (event) => {
    const account = state.accounts.find((item) => item.id === user.id);
    account.remindersEnabled = event.currentTarget.checked;
    store.saveState(state);
  });
  checkReminders(bookings);
  document
    .querySelectorAll("[data-cancel]")
    .forEach((button) =>
      button.addEventListener("click", () => cancelBooking(button.dataset.cancel)),
    );
}

function bookingCard(state, booking) {
  const lot = state.lots.find((item) => item.id === booking.lotId);
  const space = lot?.spaces.find((item) => item.id === booking.spaceId);
  const future = new Date(booking.start).getTime() > Date.now();
  return `
    <article class="card">
      <h3>${escapeHtml(lot?.name || "Unknown lot")}</h3>
      <p>${escapeHtml(space?.label || "Unknown space")}</p>
      <p>${escapeHtml(formatDate(booking.start))}<br>to ${escapeHtml(formatDate(booking.end))}</p>
      <p>Plate: ${escapeHtml(booking.plate ? maskPlate(booking.plate) : "Deleted")}</p>
      <p>Fee: ${formatMoney(booking.fee)} · ${booking.status === "Cancelled" ? "Refunded" : escapeHtml(booking.paymentStatus)}</p>
      ${booking.status !== "Cancelled" && future ? `<button type="button" class="button-danger" data-cancel="${booking.id}">Cancel booking</button>` : ""}
    </article>`;
}

function cancelBooking(bookingId) {
  const state = store.getState();
  const booking = state.bookings.find((item) => item.id === bookingId);
  if (!booking || new Date(booking.start).getTime() <= Date.now()) return;
  booking.status = "Cancelled";
  booking.paymentStatus = "Refunded";
  store.saveState(state);
  liveRegion.textContent =
    "Booking cancelled. The slot has been freed and the fee marked Refunded.";
  renderHistory();
}

function checkReminders(bookings) {
  const user = store.getCurrentUser();
  if (!user?.remindersEnabled) return;
  const now = Date.now();
  bookings.forEach((booking) => {
    const end = new Date(booking.end).getTime();
    if (booking.status !== "Cancelled" && end > now && end - now <= 15 * 60 * 1000) {
      liveRegion.textContent = "Reminder: your parking booking ends in 15 minutes.";
    }
  });
}

async function renderAdmin() {
  const user = requireAdmin();
  if (!user) return;
  const state = store.getState();
  main.innerHTML = `
    <h1>Admin area</h1>
    <div class="toolbar">
      <button type="button" id="add-lot">Add lot</button>
      <a class="button button-secondary" href="#statistics">Statistics</a>
      <button type="button" id="reset-demo" class="button-danger">Reset demo data</button>
    </div>
    <p id="admin-message" role="status"></p>
    <div class="card-grid">${state.lots
      .map(
        (lot) => `
      <article class="card">
        <h2>${escapeHtml(lot.name)}</h2>
        <p>${lot.spaces.length} spaces · ${formatMoney(lot.hourlyPrice)}/hour</p>
        <button type="button" data-edit-lot="${lot.id}" class="button-secondary">Edit lot</button>
        <button type="button" data-remove-lot="${lot.id}" class="button-danger">Remove lot</button>
        <h3>Spaces</h3>
        ${lot.spaces
          .map(
            (space) => `
          <div style="display:flex;gap:.5rem;align-items:center;margin:.5rem 0">
            <strong>${escapeHtml(space.label)}</strong>
            <button type="button" data-edit-space="${lot.id}|${space.id}" class="button-secondary icon-button" aria-label="Edit space ${escapeHtml(space.label)}">Edit</button>
            <button type="button" data-remove-space="${lot.id}|${space.id}" class="button-danger icon-button" aria-label="Remove space ${escapeHtml(space.label)}">Remove</button>
          </div>`,
          )
          .join("")}
        <button type="button" data-add-space="${lot.id}" class="button-secondary">Add space</button>
      </article>`,
      )
      .join("")}</div>`;
  document.querySelector("#add-lot").addEventListener("click", () => editLot(null));
  document
    .querySelectorAll("[data-edit-lot]")
    .forEach((button) => button.addEventListener("click", () => editLot(button.dataset.editLot)));
  document
    .querySelectorAll("[data-remove-lot]")
    .forEach((button) =>
      button.addEventListener("click", () => removeLot(button.dataset.removeLot)),
    );
  document
    .querySelectorAll("[data-add-space]")
    .forEach((button) =>
      button.addEventListener("click", () => editSpace(button.dataset.addSpace, null)),
    );
  document.querySelectorAll("[data-edit-space]").forEach((button) => {
    const [lotId, spaceId] = button.dataset.editSpace.split("|");
    button.addEventListener("click", () => editSpace(lotId, spaceId));
  });
  document.querySelectorAll("[data-remove-space]").forEach((button) =>
    button.addEventListener("click", () => {
      const [lotId, spaceId] = button.dataset.removeSpace.split("|");
      removeSpace(lotId, spaceId);
    }),
  );
  document.querySelector("#reset-demo").addEventListener("click", async () => {
    await store.resetDemoData();
    document.querySelector("#admin-message").textContent = "Demo data reset.";
    renderAdmin();
  });
}

function editLot(lotId) {
  const state = store.getState();
  const lot = lotId ? state.lots.find((item) => item.id === lotId) : null;
  main.innerHTML = `
    <a class="button button-secondary" href="#admin">← Back to admin</a>
    <section class="card" style="max-width:680px;margin:1.5rem auto">
      <h1>${lot ? "Edit lot" : "Add lot"}</h1>
      <form id="lot-form">
        <label>Name<input name="name" required value="${escapeHtml(lot?.name || "")}" /></label>
        <label>Address<input name="address" required value="${escapeHtml(lot?.address || "")}" /></label>
        <label>City<input name="city" required value="${escapeHtml(lot?.city || "Helsinki")}" /></label>
        <label>Latitude<input name="lat" type="number" step="any" required value="${lot?.lat ?? 60.1712}" /></label>
        <label>Longitude<input name="lng" type="number" step="any" required value="${lot?.lng ?? 24.9503}" /></label>
        <label>Hourly price<input name="hourlyPrice" type="number" min="0" step="0.25" required value="${lot?.hourlyPrice ?? 3}" /></label>
        <label class="check-label"><input name="covered" type="checkbox" ${lot?.covered ? "checked" : ""} /> Covered</label>
        <label class="check-label"><input name="ev" type="checkbox" ${lot?.ev ? "checked" : ""} /> EV charging</label>
        ${lot ? "" : `<label>Number of spaces<input name="spaceCount" type="number" min="10" max="20" required value="10" /></label>`}
        <button type="submit">Save lot</button>
      </form>
    </section>`;
  document.querySelector("#lot-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const updated = {
      id: lot?.id || `lot-${crypto.randomUUID()}`,
      name: String(formData.get("name")),
      address: String(formData.get("address")),
      city: String(formData.get("city")),
      lat: Number(formData.get("lat")),
      lng: Number(formData.get("lng")),
      hourlyPrice: Number(formData.get("hourlyPrice")),
      covered: formData.has("covered"),
      ev: formData.has("ev"),
      spaces:
        lot?.spaces ||
        Array.from({ length: Number(formData.get("spaceCount")) }, (_, index) => ({
          id: `space-${crypto.randomUUID()}`,
          label: `S-${String(index + 1).padStart(2, "0")}`,
          covered: formData.has("covered"),
          ev: formData.has("ev"),
          status: "Free",
        })),
    };
    if (lot) state.lots[state.lots.findIndex((item) => item.id === lot.id)] = updated;
    else state.lots.push(updated);
    store.saveState(state);
    location.hash = "admin";
  });
}

function editSpace(lotId, spaceId) {
  const state = store.getState();
  const lot = state.lots.find((item) => item.id === lotId);
  const space = spaceId ? lot.spaces.find((item) => item.id === spaceId) : null;
  main.innerHTML = `
    <a class="button button-secondary" href="#admin">← Back to admin</a>
    <section class="card" style="max-width:680px;margin:1.5rem auto">
      <h1>${space ? "Edit space" : "Add space"}</h1>
      <form id="space-form">
        <label>Space label<input name="label" required value="${escapeHtml(space?.label || "")}" /></label>
        <label class="check-label"><input name="covered" type="checkbox" ${space?.covered ? "checked" : ""} /> Covered</label>
        <label class="check-label"><input name="ev" type="checkbox" ${space?.ev ? "checked" : ""} /> EV charging</label>
        <label>Status
          <select name="status">
            ${["Free", "Reserved", "Occupied"].map((status) => `<option ${space?.status === status ? "selected" : ""}>${status}</option>`).join("")}
          </select>
        </label>
        <button type="submit">Save space</button>
      </form>
    </section>`;
  document.querySelector("#space-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const updated = {
      id: space?.id || `space-${crypto.randomUUID()}`,
      label: String(formData.get("label")),
      covered: formData.has("covered"),
      ev: formData.has("ev"),
      status: String(formData.get("status")),
    };
    if (space) lot.spaces[lot.spaces.findIndex((item) => item.id === space.id)] = updated;
    else lot.spaces.push(updated);
    store.saveState(state);
    location.hash = "admin";
  });
}

function removeLot(lotId) {
  const state = store.getState();
  state.lots = state.lots.filter((lot) => lot.id !== lotId);
  store.saveState(state);
  renderAdmin();
}

function removeSpace(lotId, spaceId) {
  const state = store.getState();
  const now = Date.now();
  const hasFutureBooking = state.bookings.some(
    (booking) =>
      booking.lotId === lotId &&
      booking.spaceId === spaceId &&
      booking.status !== "Cancelled" &&
      new Date(booking.end).getTime() > now,
  );
  if (hasFutureBooking) {
    document.querySelector("#admin-message").textContent =
      "This space has an active booking and cannot be removed.";
    return;
  }
  const lot = state.lots.find((item) => item.id === lotId);
  lot.spaces = lot.spaces.filter((space) => space.id !== spaceId);
  store.saveState(state);
  renderAdmin();
}

async function renderStatistics() {
  if (!requireAdmin()) return;
  const state = store.getState();
  const occupation = state.lots.map((lot) => ({
    name: lot.name,
    occupied: lot.spaces.filter((space) => space.status === "Occupied").length,
    reserved: lot.spaces.filter((space) => space.status === "Reserved").length,
  }));
  const bookings = state.lots.map((lot) => ({
    name: lot.name,
    count: state.bookings.filter((booking) => booking.lotId === lot.id).length,
  }));
  const hourly = Array.from({ length: 24 }, (_, hour) => {
    const matching = state.bookings.filter(
      (booking) => new Date(booking.start).getHours() === hour,
    );
    const uniqueLots = new Set(matching.map((booking) => booking.lotId)).size;
    const percentage = uniqueLots ? Math.round((matching.length / uniqueLots) * 10) : 0;
    return { hour, percentage };
  });
  main.innerHTML = `
    <a class="button button-secondary" href="#admin">← Admin area</a>
    <h1>Statistics</h1>
    <section class="section">
      <h2>Current occupancy by lot</h2>
      ${barChart(
        occupation.map((item) => ({ label: item.name, value: item.occupied })),
        "spaces occupied",
      )}
      <div class="table-wrap"><table><caption>Current occupied and reserved spaces</caption>
        <thead><tr><th>Lot</th><th>Occupied</th><th>Reserved</th></tr></thead>
        <tbody>${occupation.map((item) => `<tr><td>${escapeHtml(item.name)}</td><td>${item.occupied}</td><td>${item.reserved}</td></tr>`).join("")}</tbody>
      </table></div>
    </section>
    <section class="section">
      <h2>Average occupancy by hour</h2>
      ${barChart(
        hourly.map((item) => ({ label: `${item.hour}:00`, value: item.percentage })),
        "occupancy estimate",
      )}
      <div class="table-wrap"><table><caption>Average occupancy estimate by hour</caption>
        <thead><tr><th>Hour</th><th>Estimate</th></tr></thead>
        <tbody>${hourly.map((item) => `<tr><td>${item.hour}:00</td><td>${item.percentage}%</td></tr>`).join("")}</tbody>
      </table></div>
    </section>
    <section class="section">
      <h2>Bookings per lot</h2>
      ${barChart(bookings, "bookings")}
      <div class="table-wrap"><table><caption>Bookings per parking lot</caption>
        <thead><tr><th>Lot</th><th>Bookings</th></tr></thead>
        <tbody>${bookings.map((item) => `<tr><td>${escapeHtml(item.name)}</td><td>${item.count}</td></tr>`).join("")}</tbody>
      </table></div>
    </section>`;
}

function barChart(items, unit) {
  const width = 720;
  const height = 220;
  const max = Math.max(1, ...items.map((item) => item.value));
  const gap = 12;
  const barWidth = Math.max(8, (width - gap * (items.length + 1)) / items.length);
  const bars = items
    .map((item, index) => {
      const barHeight = (item.value / max) * 150;
      const x = gap + index * (barWidth + gap);
      return `<g><rect x="${x}" y="${180 - barHeight}" width="${barWidth}" height="${barHeight}" fill="#1d6048"><title>${escapeHtml(item.label)}: ${item.value} ${unit}</title></rect><text x="${x + barWidth / 2}" y="198" text-anchor="middle" fill="#17231d" font-size="10">${escapeHtml(item.label.slice(0, 8))}</text></g>`;
    })
    .join("");
  return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(unit)} chart"><title>${escapeHtml(unit)} chart</title>${bars}</svg>`;
}

async function route() {
  updateNavigation();
  clearInterval(sensorTimer);
  const hash = location.hash.slice(1) || "lots";
  const [page, id] = hash.split("/");
  if (page === "login") await renderLogin();
  else if (page === "register") await renderRegister();
  else if (page === "lots") await renderLots();
  else if (page === "lot") await renderLot(id);
  else if (page === "history") await renderHistory();
  else if (page === "admin") await renderAdmin();
  else if (page === "statistics") await renderStatistics();
  else await renderLots();
  main.focus();
}

document.querySelector("#logout-button").addEventListener("click", () => {
  store.logout();
  updateNavigation();
  location.hash = "login";
});
window.addEventListener("hashchange", route);
await store.initStore();
await route();
