"use client";

import type { CheckoutDto } from "@scottish/shared";

/** Razorpay Checkout's success payload. */
export interface CheckoutSuccess {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayInstance {
  open(): void;
  close(): void;
  on(event: "payment.failed", handler: (response: { error?: { description?: string; reason?: string } }) => void): void;
}

type RazorpayConstructor = new (options: Record<string, unknown>) => RazorpayInstance;

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

const SCRIPT_SRC = "https://checkout.razorpay.com/v1/checkout.js";
let loading: Promise<RazorpayConstructor> | null = null;

/** Loads checkout.js once, only when someone actually pays (keeps the site light). */
export function loadRazorpay(): Promise<RazorpayConstructor> {
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  loading ??= new Promise<RazorpayConstructor>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_SRC;
    script.async = true;
    script.onload = () => (window.Razorpay ? resolve(window.Razorpay) : reject(new Error("Razorpay failed to load")));
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error("Couldn't load the payment window. Check your connection and try again."));
    };
    document.head.appendChild(script);
  });
  return loading;
}

export interface CheckoutCallbacks {
  onSuccess: (response: CheckoutSuccess) => void;
  /** The customer closed the window without paying. */
  onDismiss: () => void;
  onFailure: (message: string) => void;
}

/**
 * Opens Razorpay Checkout for a server-created order. Only the public key id
 * and order id come from our server; the amount is fixed by the order.
 */
export async function openCheckout(checkout: CheckoutDto, theme: string, callbacks: CheckoutCallbacks): Promise<void> {
  const Razorpay = await loadRazorpay();
  let settled = false;
  const settle = (fn: () => void) => {
    if (settled) return;
    settled = true;
    fn();
  };
  const instance = new Razorpay({
    key: checkout.keyId,
    order_id: checkout.orderId,
    amount: checkout.amountPaise,
    currency: checkout.currency,
    name: checkout.businessName,
    description: checkout.description,
    prefill: checkout.prefill,
    notes: { bookingId: checkout.bookingId },
    theme: { color: theme },
    retry: { enabled: false },
    timeout: Math.max(60, Math.floor((Date.parse(checkout.expiresAt) - Date.now()) / 1000)),
    handler: (response: CheckoutSuccess) => settle(() => callbacks.onSuccess(response)),
    modal: {
      confirm_close: true,
      ondismiss: () => settle(callbacks.onDismiss),
    },
  });
  instance.on("payment.failed", (response) => {
    settle(() => callbacks.onFailure(response.error?.description || "The payment didn't go through."));
    instance.close();
  });
  instance.open();
}
