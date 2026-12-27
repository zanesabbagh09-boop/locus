"use client";

// The site's own forms and buttons (settings, sign-in, publishing). The editor's tabs are made of components/panel.tsx.

export const LABEL = "mb-1.5 block font-mono text-[13px] lowercase text-muted";
export const INPUT =
  "w-full border border-rule bg-transparent min-h-10 px-3 py-2 text-sm pointer-coarse:min-h-11 text-paper outline-none transition-colors placeholder:text-muted focus:border-accent";
// Buttons are the site's one control (app/globals.css: .locus-control): an edge you can see, 40px tall, a fill on hover.
export const BUTTON = "locus-control lowercase";
export const PRIMARY = "locus-control locus-primary lowercase";
export const SMALL =
  "text-[14px] min-h-10 lowercase pointer-coarse:min-h-11 text-muted underline-offset-4 transition-colors hover:text-paper hover:underline disabled:opacity-40 disabled:hover:text-muted disabled:hover:no-underline";
export const ERROR = "font-mono text-[13px] leading-5 text-error";
export const HINT = "font-mono text-[13px] leading-5 text-muted";
