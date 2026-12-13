export function calculatePrice(hourlyPrice, startValue, endValue) {
  const hours = (new Date(endValue).getTime() - new Date(startValue).getTime()) / 3600000;
  return Math.round(hourlyPrice * hours * 100) / 100;
}
