"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import { bookingAmount, bookingAmountLabel } from "../lib/shop-booking";
import { Icon } from "./icons";

type PaymentStatus = "checkout" | "processing" | "pending" | "booked" | "review_required" | "expired" | "refunded";
type Phase = Exclude<PaymentStatus, "checkout" | "expired"> | "details" | "opening" | "razorpay" | "checking";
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
  prefill: { name: string; email: string; contact: string };
  theme: { color: string };
  modal: { confirm_close: boolean; ondismiss: () => void };
  handler: (result: PaymentProof) => void;
}) => { open: () => void };
type Props = {
  shopId: number;
  shopName: string;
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
  "checkout", "processing", "pending", "booked", "review_required", "expired", "refunded",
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
  shopId, shopName, initialRequestId, canStart, onRequestChange, onRefresh, onClose,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const firstRequestId = useRef(initialRequestId);
  const request = useRef(initialRequestId);
  const proof = useRef<PaymentProof | undefined>(undefined);
  const opened = useRef(false);
  const [phase, setPhase] = useState<Phase>(initialRequestId ? "checking" : "details");
  const [message, setMessage] = useState("");
  const [buyerDetails, setBuyerDetails] = useState<Buyer>();
  const [paymentReference, setPaymentReference] = useState<string>();
  const busy = phase === "opening" || phase === "checking" || phase === "razorpay";

  const rememberRequest = useCallback((id?: string) => {
    request.current = id;
    onRequestChange(shopId, id);
  }, [onRequestChange, shopId]);

  const updateStatus = useCallback((status: PaymentStatus) => {
    setMessage("");
    if (status === "checkout") {
      setPhase(proof.current ? "processing" : "details");
      return;
    }
    if (status === "expired") {
      if (proof.current) setPhase("review_required");
      else {
        rememberRequest(undefined);
        setPhase("details");
        setMessage("The previous checkout expired. Start again once the shop is available.");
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
      void postBooking<{ status: PaymentStatus }>("payments/status", { requestId: id }, controller.signal)
        .then((result) => {
          if (!controller.signal.aborted) updateStatus(result.status);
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
        const result = await postBooking<{ status: PaymentStatus }>("payments/status", { requestId: id }, controller.signal);
        if (controller.signal.aborted) return;
        if (result.status !== "processing") {
          updateStatus(result.status);
          if (result.status !== "checkout" || !proof.current) return;
        }
      } catch {
        // A temporary outage leaves the current payment state in place.
      }
      if (!controller.signal.aborted && ++attempts < 8) timer = window.setTimeout(check, 3000);
    }
    timer = window.setTimeout(check, 3000);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [phase, updateStatus]);

  async function confirmPayment(id: string, payment: PaymentProof) {
    setPhase("checking");
    setMessage("");
    try {
      const result = await postBooking<{ status: PaymentStatus }>("payments/verify", { requestId: id, ...payment });
      updateStatus(result.status);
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
    setPhase("checking");
    setMessage("");
    try {
      const result = await postBooking<{ status: PaymentStatus }>("payments/status", { requestId: id });
      updateStatus(result.status);
    } catch (error) {
      setPhase("processing");
      setMessage(error instanceof Error ? error.message : "Could not check the payment status.");
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (opened.current || !canStart) return;
    opened.current = true;
    setPhase("opening");
    setMessage("");
    const data = new FormData(event.currentTarget);
    const buyer: Buyer = {
      name: String(data.get("name") ?? "").trim(),
      phone: String(data.get("phone") ?? "").replace(/[\s-]/g, ""),
      email: String(data.get("email") ?? "").trim(),
    };
    setBuyerDetails(buyer);
    try {
      const id = request.current ?? crypto.randomUUID();
      rememberRequest(id);
      const order = await postBooking<Order | { status: Exclude<PaymentStatus, "checkout"> }>("orders", {
        shopId, requestId: id, ...buyer,
      });
      if (order.status !== "checkout") {
        opened.current = false;
        updateStatus(order.status);
        return;
      }
      if (order.amount !== bookingAmount || order.currency !== "INR" ||
          !/^order_[a-z\d]+$/i.test(order.orderId) || !/^rzp_(test|live)_[a-z\d]+$/i.test(order.keyId)) {
        throw new Error("The payment amount or checkout details could not be confirmed.");
      }
      onRefresh();
      const Razorpay = await loadRazorpay();
      const secondsRemaining = order.expiresAt ? Math.floor((Date.parse(order.expiresAt) - Date.now()) / 1000) : undefined;
      if (secondsRemaining !== undefined && (!Number.isFinite(secondsRemaining) || secondsRemaining <= 0)) {
        throw new BookingError("The checkout hold has expired. Start again once the shop is available.", "HOLD_EXPIRED");
      }
      const checkout = new Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        order_id: order.orderId,
        timeout: secondsRemaining,
        name: "Naya Baazar",
        description: `${shopName} booking payment`,
        prefill: {
          name: buyer.name, email: buyer.email,
          contact: buyer.phone.startsWith("+") ? buyer.phone : `+91${buyer.phone}`,
        },
        theme: { color: "#375f43" },
        modal: {
          confirm_close: true,
          ondismiss: () => {
            if (proof.current) return;
            opened.current = false;
            setPhase("details");
            setMessage("Checkout closed. You can continue with the same payment order while the shop is held.");
            if (!dialog.current?.open) dialog.current?.showModal();
            onRefresh();
          },
        },
        handler: (result) => {
          proof.current = result;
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
      opened.current = false;
      setPhase("details");
      if (error instanceof BookingError && (error.code === "HOLD_EXPIRED" || error.code === "SHOP_UNAVAILABLE")) {
        rememberRequest(undefined);
        onRefresh();
      }
      setMessage(error instanceof Error ? error.message : "Could not open checkout.");
      if (!dialog.current?.open) dialog.current?.showModal();
    }
  }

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
      {(phase === "details" || phase === "opening") && <>
        <p>Pay <strong>{bookingAmountLabel}</strong> with Razorpay to request this shop. The booking is confirmed after approval.</p>
        <form onSubmit={submit}>
          <label>Full name<input name="name" autoComplete="name" minLength={2} maxLength={120} defaultValue={buyerDetails?.name} required /></label>
          <label>Mobile number<input name="phone" type="tel" autoComplete="tel" inputMode="tel"
            pattern="(?:\+91[ ]?)?[6-9][0-9]{9}" title="Enter a 10-digit Indian mobile number, optionally starting with +91" defaultValue={buyerDetails?.phone} required /></label>
          <label>Email address<input name="email" type="email" autoComplete="email" maxLength={254} defaultValue={buyerDetails?.email} required /></label>
          {message && <p className="error-text" role="status">{message}</p>}
          <button type="submit" className="primary-button" disabled={busy || !canStart}>
            {phase === "opening" ? "Preparing checkout…" : `Continue to pay ${bookingAmountLabel}`}
          </button>
        </form>
        {!canStart && <p className="checkout-message">Payment is currently unavailable for this shop.</p>}
      </>}
      {phase === "checking" && <p role="status" className="checkout-message">Checking payment status…</p>}
      {Object.hasOwn(paymentMessages, phase) && <div className="checkout-result">
        <p role="status">{paymentMessages[phase as keyof typeof paymentMessages]}</p>
        {paymentReference && <p>Payment reference <strong>{paymentReference}</strong></p>}
        {message && <p className="error-text" role="status">{message}</p>}
        <button type="button" className="primary-button" onClick={phase === "processing" ? () => void checkAgain() : onClose}>
          {phase === "processing" ? "Check payment status" : "Done"}
        </button>
        {phase === "refunded" && canStart && <button type="button" className="outline-button" onClick={() => {
          rememberRequest(undefined);
          proof.current = undefined;
          setPaymentReference(undefined);
          setPhase("details");
        }}>Start a new booking</button>}
      </div>}
    </div>
  </dialog>;
}
