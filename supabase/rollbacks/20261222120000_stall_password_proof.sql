drop function if exists public.stall_password_proven(uuid);
drop function if exists public.stall_prove_password(uuid, uuid);
drop function if exists public.stall_password_mark(text, text);
alter table public.stall_buyer_accounts drop column if exists password_proof;
