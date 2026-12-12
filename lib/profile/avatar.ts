// Author photos: 256 × 256 JPEGs in the public "avatars" bucket at <user id>/a<8 letters>.jpg.
// The path lives in profiles.avatar_path (anyone can read it; only the owner can change it).
import { createClient } from "@/lib/supabase/client";
import { safeHttpUrl } from "@/lib/safeUrl";
import { markStale } from "@/lib/locus/stale";

const BUCKET = "avatars";
const SIZE = 256;
const MAX_BYTES = 512 * 1024; // same as the bucket's limit

export const avatarUrl = (path: string) => createClient().storage.from(BUCKET).getPublicUrl(path).data.publicUrl;

// Largest square from the middle of the photo, shrunk to 256 px, re-drawn as JPEG
// (which drops hidden data like GPS location and applies the phone's rotation).
export async function prepareAvatar(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("That isn't an image.");
  if (file.size > 40 * 1024 * 1024) throw new Error("That image is over 40 MB.");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("This browser can't read that image. Use PNG or JPEG.");
  }
  try {
    const s = Math.min(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = SIZE;
    canvas.height = SIZE;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Couldn't convert the image.");
    ctx.fillStyle = "#FFFFFF"; // JPEG has no transparency
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.drawImage(bitmap, (bitmap.width - s) / 2, (bitmap.height - s) / 2, s, s, 0, 0, SIZE, SIZE);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    if (!blob || blob.size > MAX_BYTES) throw new Error("Couldn't shrink that image enough.");
    return blob;
  } finally {
    bitmap.close();
  }
}

async function myId() {
  const { data } = await createClient().auth.getUser();
  if (!data.user) throw new Error("Sign in to set a photo.");
  return data.user.id;
}

export async function getMyAvatar(): Promise<string | null> {
  const id = await myId();
  const { data } = await createClient().from("profiles").select("avatar_path").eq("id", id).maybeSingle();
  return data?.avatar_path ? avatarUrl(data.avatar_path) : null;
}

// New file first, then point the profile at it, then delete the old file: a failure never leaves a broken photo.
export async function setMyAvatar(file: File): Promise<string> {
  const id = await myId();
  const blob = await prepareAvatar(file);
  const supabase = createClient();
  const path = `${id}/a${Math.random().toString(36).slice(2, 10).padEnd(8, "0")}.jpg`;
  const { data: old } = await supabase.from("profiles").select("avatar_path").eq("id", id).maybeSingle();
  const up = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: "image/jpeg", upsert: false, cacheControl: "31536000" });
  if (up.error) throw new Error(up.error.message);
  const { error } = await supabase.from("profiles").upsert({ id, avatar_path: path, updated_at: new Date().toISOString() });
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]); // undo the upload
    throw new Error(error.message);
  }
  if (old?.avatar_path) await supabase.storage.from(BUCKET).remove([old.avatar_path]); // best effort
  markStale(); // (their page, and wherever their picture shows, is read again)
  return avatarUrl(path);
}

export async function removeMyAvatar() {
  const id = await myId();
  const supabase = createClient();
  const { data: old } = await supabase.from("profiles").select("avatar_path").eq("id", id).maybeSingle();
  const { error } = await supabase.from("profiles").upsert({ id, avatar_path: null, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
  markStale();
  if (old?.avatar_path) await supabase.storage.from(BUCKET).remove([old.avatar_path]);
}

// Photos for many authors in one query (for Discover). id → photo link.
export async function avatarsFor(authorIds: string[]): Promise<Record<string, string>> {
  const ids = [...new Set(authorIds)].filter(Boolean).slice(0, 200);
  if (ids.length === 0) return {};
  const { data } = await createClient().from("profiles").select("id, avatar_path").in("id", ids);
  const out: Record<string, string> = {};
  for (const r of data ?? []) if (r.avatar_path) out[r.id] = avatarUrl(r.avatar_path);
  return out;
}

// ---------- public names ----------

export type PublicProfile = { name: string | null; avatarUrl: string | null };

export async function getMyName(): Promise<string | null> {
  const id = await myId();
  const { data } = await createClient().from("profiles").select("display_name").eq("id", id).maybeSingle();
  return data?.display_name ?? null;
}

// Only touches the name column (an upsert updates just the fields it's given), so the photo stays.
export async function setMyName(name: string) {
  const id = await myId();
  const clean = name.trim().slice(0, 60);
  const { error } = await createClient().from("profiles").upsert({ id, display_name: clean || null, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
  markStale();
}

// Names and photos for many people in one query (comment threads). id → profile.
export async function profilesFor(ids: string[]): Promise<Record<string, PublicProfile>> {
  const unique = [...new Set(ids)].filter(Boolean).slice(0, 200);
  if (unique.length === 0) return {};
  const { data } = await createClient().from("profiles").select("id, avatar_path, display_name").in("id", unique);
  const out: Record<string, PublicProfile> = {};
  for (const r of data ?? []) out[r.id] = { name: r.display_name, avatarUrl: r.avatar_path ? avatarUrl(r.avatar_path) : null };
  return out;
}

// ---------- bios and whole profiles ----------

// The rest of a profile: where they work or study, where they are, their site, their ORCID.
// These four columns came later. Until the database has them (the SQL is below), reading falls back to
// the older columns, and saving them says what's missing.
//   alter table profiles add column if not exists affiliation text, add column if not exists location text,
//     add column if not exists website text, add column if not exists orcid text;
export type ProfileDetails = { affiliation: string; location: string; website: string; orcid: string };
const DETAILS = "affiliation, location, website, orcid";
type ProfileRow = Record<string, string | null> | null;
// (The website is read back through the http(s) check: the column takes anything the API is sent.)
const detailsOf = (row: ProfileRow): ProfileDetails => ({ affiliation: row?.affiliation ?? "", location: row?.location ?? "", website: safeHttpUrl(row?.website) ?? "", orcid: row?.orcid ?? "" });
// A profile row with the newer columns when they exist, without them when they don't.
async function profileRow(id: string): Promise<ProfileRow> {
  const supabase = createClient();
  const full = await supabase.from("profiles").select(`display_name, bio, avatar_path, ${DETAILS}`).eq("id", id).maybeSingle();
  if (!full.error) return full.data as ProfileRow;
  const basic = await supabase.from("profiles").select("display_name, bio, avatar_path").eq("id", id).maybeSingle();
  return basic.data as ProfileRow;
}

// Tidied before saving: a site gets https:// when it has none (and must be a web address); an ORCID must look like one.
export function cleanDetails(d: ProfileDetails): ProfileDetails {
  const text = (v: string) => v.trim().replace(/\s+/g, " ").slice(0, 80);
  let website = d.website.trim().slice(0, 200);
  if (website && !/^https?:\/\//i.test(website)) website = `https://${website}`;
  if (website && !/^https?:\/\/[^\s/]+\.[^\s/]+/i.test(website)) throw new Error("That website doesn't look like a web address.");
  const orcid = d.orcid.trim().replace(/^https?:\/\/orcid\.org\//i, "").toUpperCase();
  if (orcid && !/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(orcid)) throw new Error("An ORCID looks like 0000-0002-1825-0097.");
  return { affiliation: text(d.affiliation), location: text(d.location), website, orcid };
}
export async function setMyDetails(details: ProfileDetails) {
  const id = await myId();
  const d = cleanDetails(details);
  const { error } = await createClient()
    .from("profiles")
    .upsert({ id, affiliation: d.affiliation || null, location: d.location || null, website: d.website || null, orcid: d.orcid || null, updated_at: new Date().toISOString() });
  if (error) throw new Error(/column|schema/i.test(error.message) ? "The database doesn't have these profile fields yet (see lib/profile/avatar.ts for the one line of SQL)." : error.message);
  markStale();
}

export type MyProfile = { id: string; email: string; name: string; bio: string; avatarUrl: string | null; details: ProfileDetails };

export async function getMyProfile(): Promise<MyProfile | null> {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const data = await profileRow(auth.user.id);
  return {
    id: auth.user.id,
    email: auth.user.email ?? "",
    name: data?.display_name ?? "",
    bio: data?.bio ?? "",
    avatarUrl: data?.avatar_path ? avatarUrl(data.avatar_path) : null,
    details: detailsOf(data),
  };
}

// Only touches the bio column, so the name and photo stay.
export async function setMyBio(bio: string) {
  const id = await myId();
  const clean = bio.trim().slice(0, 280);
  const { error } = await createClient().from("profiles").upsert({ id, bio: clean || null, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
  markStale();
}

// Anyone's public profile (for /u/<id>).
export async function getPublicProfile(id: string): Promise<{ name: string | null; bio: string | null; avatarUrl: string | null } & ProfileDetails> {
  const data = await profileRow(id);
  return { name: data?.display_name ?? null, bio: data?.bio ?? null, avatarUrl: data?.avatar_path ? avatarUrl(data.avatar_path) : null, ...detailsOf(data) };
}
