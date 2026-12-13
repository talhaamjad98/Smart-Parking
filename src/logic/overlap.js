export function rangesOverlap(aStart, aEnd, bStart, bEnd) {
  return (
    new Date(aStart).getTime() < new Date(bEnd).getTime() &&
    new Date(bStart).getTime() < new Date(aEnd).getTime()
  );
}

export function cancelledBookingsAreIgnored(booking) {
  return booking.status !== "Cancelled";
}
