-- Each person's own field colors (\settings → \fieldcolors): { "mathematics": "#ff0000", … }, one pick per field
-- they changed. Only they see them; the site derives a night and a day version from each pick.
alter table profiles add column if not exists field_colors jsonb;
