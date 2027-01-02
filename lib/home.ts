// "/" is two pages: what locus is, for someone new, and Discover, for someone signed in (decided in lib/supabase/proxy.ts).
// Discover is always at /discover too. Is this window showing it?
export const onDiscover = () => window.location.pathname === "/discover" || (window.location.pathname === "/" && document.documentElement.dataset.signed === "in");
