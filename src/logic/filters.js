import { haversineDistance } from "./distance.js";

export function filterLots(lots, filters = {}, destination = null) {
  let result = lots.filter((lot) => {
    if (filters.maxPrice && lot.hourlyPrice > Number(filters.maxPrice)) return false;
    if (filters.covered && !lot.covered) return false;
    if (filters.ev && !lot.ev) return false;
    if (filters.maxDistance && destination) {
      const distance = haversineDistance(destination.lat, destination.lng, lot.lat, lot.lng);
      if (distance > Number(filters.maxDistance)) return false;
    }
    return true;
  });
  if (destination) {
    result = result.map((lot) => ({
      ...lot,
      distanceKm: haversineDistance(destination.lat, destination.lng, lot.lat, lot.lng),
    }));
  }
  return result;
}
