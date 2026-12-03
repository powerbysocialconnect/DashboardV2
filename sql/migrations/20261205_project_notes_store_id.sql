-- Additive, nullable migration for unified Project Messages (Item 4 & 4.1)
-- Safe to run multiple times (idempotent).

alter table project_notes
  add column if not exists store_id uuid references stores(id) on delete set null;

alter table project_notes
  add column if not exists is_urgent boolean not null default false;

alter table project_notes
  add column if not exists attachment_url text;

alter table project_notes
  alter column vision_form_id drop not null;

create index if not exists project_notes_store_id_idx
  on project_notes(store_id, created_at);

-- Backfill existing notes to the store matching their vision_form:
-- 1) Exact subdomain match first
update project_notes n
set store_id = s.id
from vision_forms v
join stores s on (v.subdomain is not null and s.subdomain = v.subdomain)
where n.vision_form_id = v.id
  and n.store_id is null;

-- 2) Owner fallback only when the owner has exactly one non-trashed store
update project_notes n
set store_id = s.id
from vision_forms v
join stores s on (v.user_id is not null and s.owner_id = v.user_id)
where n.vision_form_id = v.id
  and n.store_id is null
  and coalesce(s.public_status, '') <> 'trashed'
  and (
    select count(*)
    from stores s2
    where s2.owner_id = v.user_id
      and coalesce(s2.public_status, '') <> 'trashed'
  ) = 1;
