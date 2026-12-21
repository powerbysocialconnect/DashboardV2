-- Verification checks for 20261221110000_stall_co_owners.sql
DO $$
BEGIN
  IF to_regclass('public.stall_members') IS NULL THEN
    RAISE EXCEPTION 'stall_members table missing';
  END IF;
  IF to_regclass('public.stall_invites') IS NULL THEN
    RAISE EXCEPTION 'stall_invites table missing';
  END IF;
  IF to_regclass('public.stall_audit_log') IS NULL THEN
    RAISE EXCEPTION 'stall_audit_log table missing';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_class WHERE relname = 'stall_members' AND relrowsecurity = true) THEN
    RAISE EXCEPTION 'RLS not enabled on stall_members';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_class WHERE relname = 'stall_invites' AND relrowsecurity = true) THEN
    RAISE EXCEPTION 'RLS not enabled on stall_invites';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_class WHERE relname = 'stall_audit_log' AND relrowsecurity = true) THEN
    RAISE EXCEPTION 'RLS not enabled on stall_audit_log';
  END IF;

  IF to_regprocedure('public.is_stall_member(uuid)') IS NULL THEN
    RAISE EXCEPTION 'is_stall_member helper missing';
  END IF;
  IF to_regprocedure('public.create_stall_invite_atomic(uuid,text,text,uuid,timestamp with time zone,integer)') IS NULL THEN
    RAISE EXCEPTION 'create_stall_invite_atomic RPC missing';
  END IF;
  IF to_regprocedure('public.accept_stall_invite_atomic(text,uuid,text)') IS NULL THEN
    RAISE EXCEPTION 'accept_stall_invite_atomic RPC missing';
  END IF;
END $$;
