// Error reports to Sentry: what broke and where, nothing about who. Off until NEXT_PUBLIC_SENTRY_DSN is set
// (a free Sentry project's DSN, in Vercel's environment variables); until then nothing here loads at all.
//   sendDefaultPii: false  no IP addresses, cookies or request headers
//   no session replay      nobody's screen is recorded
//   tracesSampleRate: 0    errors only, no performance tracing (stays well inside the free tier)
// The privacy page (app/privacy) says the same; keep the two in step.
export const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN || "";

// What a report may carry: the kind of error, where in the code, which page. An error's message can quote what somebody was
// writing (KaTeX and JSON both do), an address can hold a search, and the trail of clicks and requests can hold either.
export const unquoted = (message: string) =>
  message
    .replace(/(KaTeX parse error)[^]*/, "$1")
    .replace(/https?:\/\/\S+/g, (url) => url.split(/[?#]/)[0])
    .replace(/(["'`“‘])[^]*(["'`”’])/g, "$1…$2")
    .slice(0, 200);
type Report = { message?: string; exception?: { values?: { value?: string }[] }; request?: { url?: string; method?: string }; breadcrumbs?: unknown; user?: unknown; extra?: unknown; contexts?: { nextjs?: { request_path?: string } } };
export function withoutWords<E>(event: E): E {
  const e = event as Report;
  if (e.message) e.message = unquoted(e.message);
  for (const one of e.exception?.values ?? []) if (one.value) one.value = unquoted(one.value);
  if (e.request) e.request = { method: e.request.method, url: e.request.url?.split(/[?#]/)[0] };
  const next = e.contexts?.nextjs;
  if (next?.request_path) next.request_path = next.request_path.split(/[?#]/)[0];
  delete e.breadcrumbs;
  delete e.user;
  delete e.extra;
  return event;
}

export const sentryOptions = {
  dsn: SENTRY_DSN,
  sendDefaultPii: false,
  tracesSampleRate: 0,
  maxBreadcrumbs: 0,
  beforeSend: withoutWords,
  environment: process.env.VERCEL_ENV || process.env.NODE_ENV,
} as const;

// Report an error from the browser, if Sentry is on. Loads the SDK only when it's needed.
export function reportError(error: unknown) {
  if (!SENTRY_DSN || typeof window === "undefined") return;
  import("@sentry/nextjs").then((Sentry) => Sentry.captureException(error)).catch(() => {});
}
