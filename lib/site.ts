// Where locus lives, for links that leave the site: metadata, link previews, the sitemap, Scholar's tags.
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://locus.pub").replace(/\/+$/, "");
export const SITE_NAME = "locus";
export const SITE_DESCRIPTION = "Write, publish, and discover mathematical and academic work.";

// Where people write to: privacy and copyright requests, account questions, the footer's \contact.
// Set NEXT_PUBLIC_CONTACT_EMAIL to change it (it has to be a real, read inbox before launch).
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "hello@locus.pub";
