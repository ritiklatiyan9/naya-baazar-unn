const inr = new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", minimumFractionDigits: 0, maximumFractionDigits: 2,
});

export function isBookingAmount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 100;
}

export const formatBookingAmount = (paise: number) => inr.format(paise / 100);

const shopStatusLabels = {
  available: "Available",
  pending: "Paid · awaiting approval",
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
