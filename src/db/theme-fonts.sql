UPDATE website_themes wt
SET tokens = jsonb_set(
  jsonb_set(tokens, '{fonts}', '{"heading":"Cormorant Garamond","body":"Manrope"}'::jsonb),
  '{typeScale}',
  '"editorial"'
)
FROM websites w
WHERE wt.website_id = w.id
  AND w.slug = 'dreamsdesign';
