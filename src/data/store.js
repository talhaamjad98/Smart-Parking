const STORAGE_KEY = "smartParkingData";
const SESSION_KEY = "smartParkingSession";

let data = null;

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

async function sha256(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function loadSample() {
  const response = await fetch("./data/sample.json");
  if (!response.ok) throw new Error("Could not load demo data.");
  return response.json();
}

export async function initStore() {
  if (data) return clone(data);
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    data = JSON.parse(saved);
    const finlandLots = {
      "lot-north": {
        name: "University of Helsinki Campus",
        address: "Unioninkatu 33",
        city: "Helsinki",
        lat: 60.1712,
        lng: 24.9503,
      },
      "lot-library": {
        name: "Central Library Oodi",
        address: "Töölönlahdenkatu 4",
        city: "Helsinki",
        lat: 60.1739,
        lng: 24.9382,
      },
      "lot-south": {
        name: "Helsinki Olympic Stadium",
        address: "Paavo Nurmen tie 1",
        city: "Helsinki",
        lat: 60.1864,
        lng: 24.9263,
      },
    };
    data.lots = (data.lots || []).map((lot) => ({
      ...lot,
      ...(finlandLots[lot.id] || {}),
    }));
  } else {
    data = await loadSample();
  }
  data.bookings = (data.bookings || []).map((booking) => {
    const ended = new Date(booking.end).getTime();
    if (!Number.isNaN(ended) && ended < Date.now() - 30 * 24 * 60 * 60 * 1000) {
      return { ...booking, plate: null };
    }
    return booking;
  });
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  return clone(data);
}

export function getState() {
  return clone(data);
}

export function saveState(nextState) {
  data = clone(nextState);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  return clone(data);
}

export function getCurrentUser() {
  const id = sessionStorage.getItem(SESSION_KEY);
  return id ? data.accounts.find((account) => account.id === id) || null : null;
}

export async function login(email, password) {
  const account = data.accounts.find((item) => item.email.toLowerCase() === email.toLowerCase());
  if (!account) throw new Error("Email or password is incorrect. Try again.");
  const hash = await sha256(account.salt + password);
  if (hash !== account.passwordHash) {
    throw new Error("Email or password is incorrect. Try again.");
  }
  sessionStorage.setItem(SESSION_KEY, account.id);
  return clone(account);
}

export async function register(name, email, password) {
  if (password.length < 8) throw new Error("Password must be at least 8 characters.");
  if (data.accounts.some((account) => account.email.toLowerCase() === email.toLowerCase())) {
    throw new Error("An account already exists with this email.");
  }
  const salt = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  const passwordHash = await sha256(salt + password);
  const account = {
    id: `user-${crypto.randomUUID()}`,
    name,
    email,
    role: "driver",
    salt,
    passwordHash,
    remindersEnabled: true,
  };
  data.accounts.push(account);
  saveState(data);
  sessionStorage.setItem(SESSION_KEY, account.id);
  return clone(account);
}

export function logout() {
  sessionStorage.removeItem(SESSION_KEY);
}

export function getLots() {
  return clone(data.lots);
}

export function saveLots(lots) {
  data.lots = clone(lots);
  saveState(data);
}

export function saveBookings(bookings) {
  data.bookings = clone(bookings);
  saveState(data);
}

export function toggleFavorite(lotId) {
  const favorites = new Set(data.favorites || []);
  if (favorites.has(lotId)) favorites.delete(lotId);
  else favorites.add(lotId);
  data.favorites = [...favorites];
  saveState(data);
  return clone(data.favorites);
}

export async function resetDemoData() {
  data = await loadSample();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  return clone(data);
}
