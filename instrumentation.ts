import type { Instrumentation } from "next";
import { SENTRY_DSN, sentryOptions } from "@/lib/monitoring/sentry";

// Server errors (Server Components, Route Handlers, the proxy) go to Sentry, once it's set up: see
// lib/monitoring/sentry.ts. Without a DSN this does nothing and loads nothing.
export async function register() {
  if (!SENTRY_DSN) return;
  const Sentry = await import("@sentry/nextjs");
  Sentry.init(sentryOptions);
}

export const onRequestError: Instrumentation.onRequestError = async (...args) => {
  if (!SENTRY_DSN) return;
  const Sentry = await import("@sentry/nextjs");
  Sentry.captureRequestError(...args);
};
