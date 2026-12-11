import { SENTRY_DSN, sentryOptions } from "@/lib/monitoring/sentry";

// Browser errors go to Sentry, once it's set up (lib/monitoring/sentry.ts). The SDK is fetched only then, after
// the page is interactive, so it costs nothing while it's off and doesn't hold up the first paint when it's on.
if (SENTRY_DSN) {
  import("@sentry/nextjs").then((Sentry) => Sentry.init(sentryOptions)).catch(() => {});
}
