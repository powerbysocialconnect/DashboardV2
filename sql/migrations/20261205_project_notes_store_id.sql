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

-- Backfill existing notes to the store matching their vision_form (by subdomain or owner_id)
update project_notes n
set store_id = s.id
from vision_forms v
join stores s on (
  (v.subdomain is not null and s.subdomain = v.subdomain)
  or (v.user_id is not null and s.owner_id = v.user_id)
)
where n.vision_form_id = v.id
  and n.store_id is null;
