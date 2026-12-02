export const bookingAmount = 10_000_000;
export const bookingAmountLabel = "₹1,00,000";

const shopStatusLabels = {
  available: "Available",
  pending: "Pending",
  booked: "Booked",
  unavailable: "Unavailable",
} as const;

export type ShopStatus = keyof typeof shopStatusLabels;

export function isShopStatus(status: unknown): status is ShopStatus {
  return typeof status === "string" && Object.hasOwn(shopStatusLabels, status);
}

export function shopStatusLabel(status?: ShopStatus) {
  return status ? shopStatusLabels[status] : "Unconfirmed";
}

export function getShopRequest(shopId: number) {
  try { return window.sessionStorage.getItem(`naya-booking-${shopId}`) ?? undefined; }
  catch { return undefined; }
}

export function setShopRequest(shopId: number, requestId?: string) {
  try {
    const key = `naya-booking-${shopId}`;
    if (requestId) window.sessionStorage.setItem(key, requestId);
    else window.sessionStorage.removeItem(key);
  } catch {
    // The active checkout still works when browser storage is disabled.
  }
}
