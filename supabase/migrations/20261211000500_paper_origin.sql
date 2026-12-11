-- Where a paper came from, when it wasn't written here: { "arxiv": "2310.06825", "license": "CC BY 4.0",
-- "licenseUrl": "http://creativecommons.org/licenses/by/4.0/" } for a paper imported from arXiv. The paper's page
-- shows the license and links the original (the license requires the credit). Null for everything written on locus.
alter table publications add column if not exists origin jsonb;
