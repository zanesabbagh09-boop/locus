import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    agentFeedback: false, // (on, `next dev` rewrites AGENTS.md on every start and asks agents to send Next.js reports from this repo)
  },
  cacheComponents: true,
  // A few safe defaults on every response. Only /embed/… may be framed by other sites (it's made for that);
  // everything else may be framed by locus itself and no one else.
  // The Content-Security-Policy is the structural part only: no <base> from elsewhere, no plugins, forms post only
  // here, and who may frame the page. Not script-src: that needs a fresh nonce on every request, which means no
  // page could be prerendered (node_modules/next/dist/docs/01-app/02-guides/content-security-policy.md).
  async headers() {
    const prod = process.env.NODE_ENV === "production";
    const csp = (frames: string) => [`base-uri 'self'`, `object-src 'none'`, `form-action 'self'`, `frame-ancestors ${frames}`, ...(prod ? ["upgrade-insecure-requests"] : [])].join("; ");
    const common = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
      ...(prod ? [{ key: "Strict-Transport-Security", value: "max-age=63072000" }] : []),
    ];
    return [
      { source: "/:path*", headers: common },
      { source: "/((?!embed/).*)", headers: [{ key: "X-Frame-Options", value: "SAMEORIGIN" }, { key: "Content-Security-Policy", value: csp("'self'") }] },
      { source: "/embed/:path*", headers: [{ key: "Content-Security-Policy", value: csp("*") }] },
    ];
  },
  // (Old \locus links, /garden and /locus?view=…, are sent on by proxy.ts.)
  partialPrefetching: true,
  // Crawlers that read a page's <head> as it arrives get the metadata there, not streamed in after it:
  // Next's own list, plus Googlebot (which Google Scholar crawls with) and more link-preview bots.
  htmlLimitedBots:
    /[\w-]+-Google|Google-[\w-]+|Googlebot|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight|TelegramBot|Mastodon|Bluesky|Embedly|Iframely|Pinterest|Zotero|Mendeley/i,
  turbopack: {
    resolveAlias: {
      "blake3-wasm/browser.js": "./stubs/blake3-browser.js",
    },
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
