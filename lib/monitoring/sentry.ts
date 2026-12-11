// Error reports to Sentry: what broke and where, nothing about who. Off until NEXT_PUBLIC_SENTRY_DSN is set
// (a free Sentry project's DSN, in Vercel's environment variables); until then nothing here loads at all.
//   sendDefaultPii: false  no IP addresses, cookies or request headers
//   no session replay      nobody's screen is recorded
//   tracesSampleRate: 0    errors only, no performance tracing (stays well inside the free tier)
// The privacy page (app/privacy) says the same; keep the two in step.
export const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN || "";

export const sentryOptions = {
  dsn: SENTRY_DSN,
  sendDefaultPii: false,
  tracesSampleRate: 0,
  environment: process.env.VERCEL_ENV || process.env.NODE_ENV,
} as const;

// Report an error from the browser, if Sentry is on. Loads the SDK only when it's needed.
export function reportError(error: unknown) {
  if (!SENTRY_DSN || typeof window === "undefined") return;
  import("@sentry/nextjs").then((Sentry) => Sentry.captureException(error)).catch(() => {});
}
