"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import { formatBookingAmount, isBookingAmount } from "../lib/shop-booking";
import { Icon } from "./icons";

type PaymentStatus = "checkout" | "processing" | "pending" | "booked" | "review_required" | "expired" | "refunded" | "released";
type Phase = Exclude<PaymentStatus, "checkout" | "expired" | "released"> | "details" | "resume" | "opening" | "razorpay" | "checking";
type PaymentState = { status: PaymentStatus; amount?: number };
type PaymentProof = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};
type Buyer = { name: string; phone: string; email: string };
type Order = { status: "checkout"; orderId: string; keyId: string; amount: number; currency: string; expiresAt?: string };
type Razorpay = new (options: {
  key: string;
  amount: number;
  currency: string;
  timeout?: number;
  name: string;
  description: string;
  order_id: string;
  prefill?: { name: string; email: string; contact: string };
  theme: { color: string };
  modal: { confirm_close: boolean; ondismiss: () => void };
  handler: (result: PaymentProof) => void;
}) => { open: () => void };
type Props = {
  shopId: number;
  shopName: string;
  bookingAmount: number | null;
  initialRequestId?: string;
  canStart: boolean;
  onRequestChange: (shopId: number, requestId?: string) => void;
  onRefresh: () => void;
  onClose: () => void;
};

const paymentMessages = {
  processing: "We’re checking the payment with Razorpay. Keep this page open or return to this shop to check its status before paying again.",
  pending: "Payment received. Your shop booking is awaiting approval.",
  booked: "Your shop booking is approved.",
  review_required: "Your payment needs review. Please contact Naya Baazar and share your Razorpay payment reference before attempting another payment.",
  refunded: "Razorpay has refunded this booking payment.",
} as const;
const paymentStatuses = new Set<PaymentStatus>([
  "checkout", "processing", "pending", "booked", "review_required", "expired", "refunded", "released",
]);

class BookingError extends Error {
  constructor(message: string, readonly code?: string, readonly status?: number) {
    super(message);
  }
}

async function postBooking<T>(path: string, body: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    keepalive: path === "checkout/release",
    signal,
  });
  const result = await response.json().catch(() => null) as { message?: unknown; code?: unknown; status?: PaymentStatus } | null;
  if (!result || typeof result !== "object") throw new BookingError("The booking service is unavailable.");
  if (!response.ok) {
    const message = typeof result.message === "string" ? result.message : "The booking service is unavailable.";
    const code = typeof result.code === "string" ? result.code : undefined;
    throw new BookingError(message, code, response.status);
  }
  if (!result.status || !paymentStatuses.has(result.status)) {
    throw new BookingError("The booking service returned an unexpected response.");
  }
  return result as T;
}

function razorpayConstructor() {
  return (window as Window & { Razorpay?: Razorpay }).Razorpay;
}

let checkoutScript: Promise<Razorpay> | undefined;
function loadRazorpay() {
  const available = razorpayConstructor();
  if (available) return Promise.resolve(available);
  checkoutScript ??= new Promise<Razorpay>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    const fail = () => {
      window.clearTimeout(timeout);
      script.remove();
      reject(new Error("Razorpay Checkout could not load. Please try again."));
    };
    const timeout = window.setTimeout(fail, 12_000);
    script.onerror = fail;
    script.onload = () => {
      window.clearTimeout(timeout);
      const Razorpay = razorpayConstructor();
      if (Razorpay) resolve(Razorpay);
      else fail();
    };
    document.head.appendChild(script);
  }).catch((error) => {
    checkoutScript = undefined;
    throw error;
  });
  return checkoutScript;
}

export default function ShopCheckout({
  shopId, shopName, bookingAmount, initialRequestId, canStart, onRequestChange, onRefresh, onClose,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const firstRequestId = useRef(initialRequestId);
  const request = useRef(initialRequestId);
  const proof = useRef<PaymentProof | undefined>(undefined);
  const opened = useRef(false);
  const releaseRequested = useRef(false);
  const activeCheckout = useRef<symbol | undefined>(undefined);
  const [phase, setPhase] = useState<Phase>(initialRequestId ? "checking" : "details");
  const [message, setMessage] = useState("");
  const [buyerDetails, setBuyerDetails] = useState<Buyer>();
  const [reservedAmount, setReservedAmount] = useState<number>();
  const [paymentReference, setPaymentReference] = useState<string>();
  const [releaseError, setReleaseError] = useState(false);
  const busy = phase === "opening" || phase === "checking" || phase === "razorpay";

  const rememberRequest = useCallback((id?: string) => {
    request.current = id;
    onRequestChange(shopId, id);
  }, [onRequestChange, shopId]);

  const updateStatus = useCallback(({ status, amount }: PaymentState) => {
    setMessage("");
    if (status !== "processing") releaseRequested.current = false;
    if (status === "checkout") {
      if (isBookingAmount(amount)) setReservedAmount(amount);
      setPhase(proof.current ? "processing" : "resume");
      return;
    }
    if (status === "expired" || status === "released") {
      if (proof.current) setPhase("review_required");
      else {
        rememberRequest(undefined);
        setReservedAmount(undefined);
        setPhase("details");
        setMessage(status === "released"
          ? "Your checkout hold was released. Start checkout again for a fresh QR."
          : "The previous checkout expired. Start again once the shop is available.");
      }
    } else {
      setPhase(status);
    }
    onRefresh();
  }, [onRefresh, rememberRequest]);

  useEffect(() => {
    const element = dialog.current;
    const controller = new AbortController();
    element?.showModal();
    const id = firstRequestId.current;
    if (id) {
      void postBooking<PaymentState>("payments/status", { requestId: id }, controller.signal)
        .then((result) => {
          if (!controller.signal.aborted) updateStatus(result);
        })
        .catch((error) => {
          if (controller.signal.aborted) return;
          if (error instanceof BookingError && error.status === 404) {
            setPhase("details");
            return;
          }
          setPhase("processing");
          setMessage(error instanceof Error ? error.message : "Could not check the payment status.");
        });
    }
    return () => {
      controller.abort();
      element?.close();
    };
  }, [updateStatus]);

  useEffect(() => {
    if (phase !== "processing") return;
    const controller = new AbortController();
    let attempts = 0;
    let timer: number;
    async function check() {
      const id = request.current;
      if (!id || controller.signal.aborted) return;
      try {
        const releasing = releaseRequested.current && !proof.current;
        const result = await postBooking<PaymentState>(releasing ? "checkout/release" : "payments/status",
          { requestId: id, ...(releasing ? { shopId } : {}) }, controller.signal);
        if (controller.signal.aborted || (releasing && proof.current)) return;
        if (result.status !== "processing") {
          updateStatus(result);
          if (result.status !== "checkout" || !proof.current) return;
        }
      } catch {
        // A temporary outage leaves the current payment state in place.
      }
      if (!controller.signal.aborted && ++attempts < 8) timer = window.setTimeout(check, 3000);
    }
    timer = window.setTimeout(check, 3000);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [phase, shopId, updateStatus]);

  async function confirmPayment(id: string, payment: PaymentProof) {
    setPhase("checking");
    setMessage("");
    try {
      const result = await postBooking<PaymentState>("payments/verify", { requestId: id, ...payment });
      updateStatus(result);
    } catch (error) {
      if (error instanceof BookingError && error.code === "HOLD_EXPIRED") {
        setPhase("review_required");
      } else {
        setPhase("processing");
        setMessage("Confirmation could not be completed yet. You can check again without making another payment.");
      }
      onRefresh();
    }
  }

  async function checkAgain() {
    const id = request.current;
    if (!id) return;
    if (proof.current) return confirmPayment(id, proof.current);
    if (releaseRequested.current) return releaseAfterDismiss(id);
    setPhase("checking");
    setMessage("");
    try {
      const result = await postBooking<PaymentState>("payments/status", { requestId: id });
      updateStatus(result);
    } catch (error) {
      setPhase("processing");
      setMessage(error instanceof Error ? error.message : "Could not check the payment status.");
    }
  }

  async function releaseAfterDismiss(id: string) {
    releaseRequested.current = true;
    setReleaseError(false);
    setPhase("checking");
    setMessage("");
    try {
      const result = await postBooking<PaymentState>("checkout/release", { requestId: id, shopId });
      if (!proof.current) updateStatus(result);
    } catch {
      if (proof.current) return;
      setReleaseError(true);
      setPhase("resume");
      setMessage("Could not confirm that the hold was released. Check with Razorpay again.");
      onRefresh();
    }
  }

  async function prepareCheckout(
    id: string, path: "orders" | "checkout/resume", fields: object, buyer?: Buyer,
  ) {
    if (opened.current) return;
    opened.current = true;
    setPhase("opening");
    setMessage("");
    let retryPhase: "details" | "resume" = path === "orders" ? "details" : "resume";
    try {
      const order = await postBooking<Order | { status: Exclude<PaymentStatus, "checkout"> }>(path, {
        shopId, requestId: id, ...fields,
      });
      if (order.status !== "checkout") {
        opened.current = false;
        updateStatus(order);
        return;
      }
      if (!isBookingAmount(order.amount) || order.currency !== "INR" ||
          !/^order_[a-z\d]+$/i.test(order.orderId) || !/^rzp_(test|live)_[a-z\d]+$/i.test(order.keyId)) {
        throw new Error("The payment amount or checkout details could not be confirmed.");
      }
      retryPhase = "resume";
      setReservedAmount(order.amount);
      onRefresh();
      if (path === "orders" && order.amount !== bookingAmount) {
        opened.current = false;
        setPhase("resume");
        setMessage("Review the amount shown above for your existing order before reopening Razorpay.");
        return;
      }
      const Razorpay = await loadRazorpay();
      const secondsRemaining = order.expiresAt ? Math.floor((Date.parse(order.expiresAt) - Date.now()) / 1000) : undefined;
      if (secondsRemaining !== undefined && (!Number.isFinite(secondsRemaining) || secondsRemaining <= 0)) {
        throw new BookingError("The checkout hold has expired. Start again once the shop is available.", "HOLD_EXPIRED");
      }
      const launch = Symbol();
      activeCheckout.current = launch;
      const checkout = new Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        order_id: order.orderId,
        timeout: secondsRemaining,
        name: "Naya Baazar",
        description: `${shopName} booking payment`,
        prefill: buyer ? {
          name: buyer.name, email: buyer.email,
          contact: buyer.phone.startsWith("+") ? buyer.phone : `+91${buyer.phone}`,
        } : undefined,
        theme: { color: "#375f43" },
        modal: {
          confirm_close: true,
          ondismiss: () => {
            if (proof.current || activeCheckout.current !== launch) return;
            activeCheckout.current = undefined;
            opened.current = false;
            if (!dialog.current?.open) dialog.current?.showModal();
            void releaseAfterDismiss(id);
          },
        },
        handler: (result) => {
          activeCheckout.current = undefined;
          proof.current = result;
          releaseRequested.current = false;
          setPaymentReference(result.razorpay_payment_id);
          opened.current = false;
          if (!dialog.current?.open) dialog.current?.showModal();
          void confirmPayment(id, result);
        },
      });
      setPhase("razorpay");
      dialog.current?.close();
      checkout.open();
    } catch (error) {
      activeCheckout.current = undefined;
      opened.current = false;
      if (error instanceof BookingError && ["HOLD_EXPIRED", "SHOP_UNAVAILABLE", "CHECKOUT_AMOUNT_CHANGED", "GATEWAY_AMOUNT_LIMIT", "REQUEST_NOT_FOUND"].includes(error.code ?? "")) {
        rememberRequest(undefined);
        setReservedAmount(undefined);
        retryPhase = "details";
        onRefresh();
      }
      setPhase(retryPhase);
      setMessage(error instanceof Error ? error.message : "Could not open checkout.");
      if (!dialog.current?.open) dialog.current?.showModal();
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (opened.current || !canStart || bookingAmount === null) return;
    const data = new FormData(event.currentTarget);
    const buyer: Buyer = {
      name: String(data.get("name") ?? "").trim(),
      phone: String(data.get("phone") ?? "").replace(/[\s-]/g, ""),
      email: String(data.get("email") ?? "").trim(),
    };
    setBuyerDetails(buyer);
    const id = request.current ?? crypto.randomUUID();
    rememberRequest(id);
    void prepareCheckout(id, "orders", { quotedAmount: bookingAmount, ...buyer }, buyer);
  }

  function refreshQr() {
    const id = request.current;
    if (id) void prepareCheckout(id, "checkout/resume", {}, buyerDetails);
  }

  const amountLabel = bookingAmount === null ? null : formatBookingAmount(bookingAmount);
  return <dialog ref={dialog} className="login-dialog checkout-dialog" aria-labelledby="checkout-heading"
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <div className="dialog-body">
      <div className="dialog-top">
        <Image src="/favicon.svg" width={46} height={46} alt="" unoptimized />
        <button className="icon-button" type="button" onClick={onClose} disabled={busy} aria-label="Close booking">
          <Icon name="close" />
        </button>
      </div>
      <h2 id="checkout-heading">{shopName} booking</h2>
      {phase === "details" && <>
        {amountLabel && <p>Pay <strong>{amountLabel}</strong> with Razorpay to request this shop. The booking is confirmed after approval.</p>}
        <form onSubmit={submit}>
          <label>Full name<input name="name" autoComplete="name" minLength={2} maxLength={120} defaultValue={buyerDetails?.name} required /></label>
          <label>Mobile number<input name="phone" type="tel" autoComplete="tel" inputMode="tel"
            pattern="(?:\+91[ ]?)?[6-9][0-9]{9}" title="Enter a 10-digit Indian mobile number, optionally starting with +91" defaultValue={buyerDetails?.phone} required /></label>
          <label>Email address<input name="email" type="email" autoComplete="email" maxLength={254} defaultValue={buyerDetails?.email} required /></label>
          {message && <p className="error-text" role="status">{message}</p>}
          <button type="submit" className="primary-button" disabled={!canStart || amountLabel === null}>
            {amountLabel ? `Continue to pay ${amountLabel}` : "Continue to Razorpay"}
          </button>
        </form>
        {canStart && <p className="checkout-message">If your QR expires, close Razorpay and start checkout again for a fresh QR.</p>}
        {!canStart && <p className="checkout-message">Payment is currently unavailable for this shop.</p>}
      </>}
      {phase === "opening" && <p role="status" className="checkout-message">Preparing Razorpay checkout…</p>}
      {phase === "resume" && <div className="checkout-result">
        {reservedAmount !== undefined && <p>Booking payment <strong>{formatBookingAmount(reservedAmount)}</strong></p>}
        {!releaseError && <p>Open a new Razorpay checkout window for this booking to get a fresh UPI QR or choose another payment method.</p>}
        {message && <p className="error-text" role="status">{message}</p>}
        {releaseError ? <button type="button" className="primary-button" onClick={() => {
          if (request.current) void releaseAfterDismiss(request.current);
        }}>Check and release hold</button> : <button type="button" className="primary-button" onClick={refreshQr}>Get a fresh QR</button>}
      </div>}
      {phase === "checking" && <p role="status" className="checkout-message">Checking payment status…</p>}
      {Object.hasOwn(paymentMessages, phase) && <div className="checkout-result">
        <p role="status">{paymentMessages[phase as keyof typeof paymentMessages]}</p>
        {paymentReference && <p>Payment reference <strong>{paymentReference}</strong></p>}
        {message && <p className="error-text" role="status">{message}</p>}
        <button type="button" className="primary-button" onClick={phase === "processing" ? () => void checkAgain() : onClose}>
          {phase === "processing" ? "Check payment status" : "Done"}
        </button>
        {phase === "processing" && canStart && !proof.current && reservedAmount === undefined
          && <button type="button" className="outline-button" onClick={() => setPhase("details")}>Return to booking details</button>}
        {phase === "refunded" && canStart && <button type="button" className="outline-button" onClick={() => {
          rememberRequest(undefined);
          proof.current = undefined;
          setReservedAmount(undefined);
          setPaymentReference(undefined);
          setPhase("details");
        }}>Start a new booking</button>}
      </div>}
    </div>
  </dialog>;
}
