-- Size limits on what people write into papers and drafts. Everything else people type already has one (ideas,
-- comments, names, bios, lists); a paper's title, abstract and LaTeX, and a draft, had none, so one request could
-- store a row of any size. The limits are far above any real paper (the longest LaTeX on arXiv is a few MB with its
-- figures; the text alone is rarely 1 MB).
--
-- NOT VALID: rows already stored aren't checked (nothing is rewritten, and an old outsized row can't stop this from
-- running); every insert, and every update of a row, is. Safe to run again: each limit is dropped and added again.

alter table publications drop constraint if exists publications_title_size;
alter table publications add constraint publications_title_size check (char_length(title) <= 500) not valid;
alter table publications drop constraint if exists publications_abstract_size;
alter table publications add constraint publications_abstract_size check (char_length(abstract) <= 20000) not valid;
alter table publications drop constraint if exists publications_source_size;
alter table publications add constraint publications_source_size check (char_length(source) <= 4000000) not valid;
alter table publications drop constraint if exists publications_slug_shape;
alter table publications add constraint publications_slug_shape check (slug ~ '^[a-z0-9-]{1,160}$') not valid;
alter table publications drop constraint if exists publications_field_size;
alter table publications add constraint publications_field_size check (char_length(field) <= 60) not valid;

alter table documents drop constraint if exists documents_source_size;
alter table documents add constraint documents_source_size check (char_length(source) <= 4000000) not valid;
alter table documents drop constraint if exists documents_parts_size;
alter table documents add constraint documents_parts_size check (
  octet_length(metadata::text) <= 1000000 and octet_length(design::text) <= 1000000 and octet_length(coalesce(graphs::text, '')) <= 4000000
) not valid;
