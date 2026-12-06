-- One-off data fix for Driptonia (store_theme_configs.id = 856a2536-f3a1-4518-bb2d-f3738aad0232).
-- Applied live on 2026-12-06; superseded by 20261207_driptonia_reset_homepage_layout.sql.

begin;

update public.store_theme_configs
set
  homepage_layout = '[
    {
      "id": "site-hero",
      "type": "hero",
      "enabled": true,
      "variant": "centered",
      "heading": "driptonia",
      "subheading": "Welcome to driptonia",
      "button_text": "Get in touch",
      "button_url": "#contact"
    },
    {
      "id": "site-about",
      "type": "rich_text",
      "enabled": true,
      "heading": "About us",
      "content": "driptonia is a dedicated service and portfolio site. Tell visitors who you are, what you do, and how you can help."
    },
    {
      "id": "site-features",
      "type": "service_features",
      "enabled": true,
      "items": [
        { "title": "Tailored service", "subtitle": "Built around your goals with clear communication from day one." },
        { "title": "Reliable delivery", "subtitle": "Consistent standards, transparent timelines, and careful attention to detail." },
        { "title": "Direct support", "subtitle": "Reach our team directly whenever you have a question or request." }
      ]
    },
    {
      "id": "contact",
      "type": "contact_form",
      "enabled": true,
      "form_heading": "Get in touch"
    }
  ]'::jsonb,
  updated_at = now()
where id = '856a2536-f3a1-4518-bb2d-f3738aad0232';

commit;
