-- Rollback for 20261228120000_newsletter_subscribers.sql
DROP FUNCTION IF EXISTS public.subscribe_newsletter_visitor(uuid, text, text, text);
DROP FUNCTION IF EXISTS public.get_store_newsletter_entitlements(uuid);
DROP FUNCTION IF EXISTS public.newsletter_subscriber_limit(text);
DROP TABLE IF EXISTS public.newsletter_subscribers;
