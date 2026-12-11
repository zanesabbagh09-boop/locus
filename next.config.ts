import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  // A few safe defaults on every response. Only /embed/… may be framed by other sites (it's made for that);
  // everything else may be framed by locus itself and no one else.
  async headers() {
    const common = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
    ];
    return [
      { source: "/:path*", headers: common },
      { source: "/((?!embed/).*)", headers: [{ key: "X-Frame-Options", value: "SAMEORIGIN" }] },
    ];
  },
  // The garden is a view of \locus now, not a page of its own.
  async redirects() {
    return [{ source: "/garden", destination: "/locus?view=garden", permanent: false }];
  },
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
