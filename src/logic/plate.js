export function maskPlate(plate) {
  if (!plate) return "";
  const cleaned = plate.replace(/\s/g, "").toUpperCase();
  if (cleaned.length <= 1) return "*";
  return `${cleaned[0]}***`;
}

export function deleteOldPlates(bookings, now = new Date()) {
  const cutoff = now.getTime() - 30 * 24 * 60 * 60 * 1000;
  return bookings.map((booking) => {
    const ended = new Date(booking.end).getTime();
    if (!Number.isNaN(ended) && ended < cutoff && booking.plate) {
      return { ...booking, plate: null };
    }
    return booking;
  });
}
