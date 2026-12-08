import CrestMark from "@/components/Crest";

// A small round author photo. Without one: their crest (when we know whose it is: `seed` is their id),
// or their initial on a colored circle.
export default function Avatar({ url, name, size = 22, color = "#7AA2FF", seed }: { url?: string | null; name: string; size?: number; color?: string; seed?: string | null }) {
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element -- a tiny Supabase-hosted photo
    return <img src={url} alt="" width={size} height={size} loading="lazy" className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />;
  }
  if (seed) return <CrestMark seed={seed} size={size} />;
  const initial = (name.trim()[0] ?? "?").toUpperCase();
  return (
    <span aria-hidden="true" className="inline-flex shrink-0 items-center justify-center rounded-full font-medium text-ink" style={{ width: size, height: size, background: color, fontSize: size * 0.45 }}>
      {initial}
    </span>
  );
}
