-- Photos on Discover: the uploaded images a published paper uses, and which one the author featured.
-- Run once in Supabase's SQL editor. Until it's run, publishing and Discover simply go on without photos.
--
-- Each entry: { "path": "<user id>/<publication id>/<image name>", "caption": "…", "featured": true|false }.
-- The files are public copies in the "covers" bucket (the author's own folder), made when the paper is published
-- (lib/publications/index.ts: publishDocument) and removed when it's unpublished or stops using them.

alter table publications add column if not exists photos jsonb not null default '[]'::jsonb;
