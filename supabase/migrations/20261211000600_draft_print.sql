-- What a draft was when it was last published: a fingerprint of everything that goes into the paper (its LaTeX,
-- title, author, abstract, field, references, design and graphs; lib/publications/status.ts makes it). The
-- library and the editor compare it with the draft as it is now to say "unpublished changes". Rows published
-- before this column existed have none, and are compared with the frozen copy the row already keeps.
alter table publications add column if not exists draft_print text;
