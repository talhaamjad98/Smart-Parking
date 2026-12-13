export const END_AFTER_START = "End time must be after the start time.";
export const LENGTH_ERROR = "A booking must last between 30 minutes and 8 hours.";

export function validateBooking(startValue, endValue, now = new Date()) {
  const start = new Date(startValue);
  const end = new Date(endValue);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    return { valid: false, message: END_AFTER_START };
  }
  const minutes = (end.getTime() - start.getTime()) / 60000;
  if (minutes < 30 || minutes > 480) {
    return { valid: false, message: LENGTH_ERROR };
  }
  if (start.getTime() < now.getTime()) {
    return { valid: false, message: "Start time cannot be in the past." };
  }
  return { valid: true, message: "" };
}
