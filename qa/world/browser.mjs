// A browser for the test world. enter() runs the guard before it opens anything, so a script that starts with it can't
// reach the live database; the browser itself is also kept from any Supabase address but the local one.
//
//   import { enter } from "./world/browser.mjs";
//   const { open, close, site } = await enter();
//   const { page, log, shot, signIn } = await open({ width: 1440, height: 900, theme: "black" });
//   await signIn("someone@example.test");          // through the site's own form; the code is always 123456
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { chromium } from "playwright";
import { guard } from "./guard.mjs";

export async function enter(site = process.env.LOCUS_URL ?? "http://localhost:3130") {
  await guard(site);
  const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? "chrome", headless: true });
  async function open({ width = 1440, height = 900, theme = "black", phone = false, ...more } = {}) {
    const context = await browser.newContext({ viewport: { width, height }, isMobile: phone, hasTouch: phone, acceptDownloads: true, ...more });
    await context.route(/supabase\.(co|in)\b/, (route) => route.abort());
    await context.addInitScript((t) => localStorage.getItem("locus-theme") ?? localStorage.setItem("locus-theme", t), theme);
    const page = await context.newPage();
    page.setDefaultTimeout(15_000);
    const log = []; // what went wrong while it was open: console errors, exceptions, failed answers
    const listen = (p) => {
      p.on("console", (m) => m.type() === "error" && log.push(`console: ${m.text().slice(0, 300)}`));
      p.on("pageerror", (e) => log.push(`exception: ${e.message.slice(0, 300)}`));
      p.on("response", (r) => r.status() >= 400 && log.push(`${r.status()} ${r.request().method()} ${r.url().slice(0, 200)}`));
    };
    listen(page);
    context.on("page", (p) => p !== page && listen(p));
    const shot = async (file, full = false) => {
      mkdirSync(dirname(file), { recursive: true });
      await page.screenshot({ path: file, fullPage: full });
    };
    const signIn = async (email) => {
      await page.goto(`${site}/sign-in`);
      await page.getByRole("checkbox").check();
      await page.getByRole("textbox").first().fill(email);
      await page.keyboard.press("Enter");
      const code = page.locator("input[autocomplete='one-time-code'], input[inputmode='numeric']").first();
      await code.waitFor();
      await code.pressSequentially("123456");
      await page.waitForURL((url) => !url.pathname.startsWith("/sign-in"));
    };
    return { page, context, log, shot, signIn, close: () => context.close() };
  }
  return { site, browser, open, close: () => browser.close() };
}
