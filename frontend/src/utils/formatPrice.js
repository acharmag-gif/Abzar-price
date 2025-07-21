export function formatPrice(price) {
  if (price === undefined || price === null || isNaN(price)) return "0";
  return Number(price).toLocaleString("en-US");
}
