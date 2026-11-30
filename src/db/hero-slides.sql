UPDATE page_sections ps
SET config = jsonb_set(config, '{slides}', '["3401fd2c-90ef-4288-b69e-faa802fbacf9","b94fd23e-65ce-43fe-9cce-be8d0810b036","0c184fb7-4c44-4af5-ab04-5ebfae99dbcb","8e2b39f5-2d9d-44c7-a21d-e74ab6c4c665","6ff92168-ecbd-48df-98fe-6352df782b44"]'::jsonb)
FROM pages p
JOIN websites w ON w.id = p.website_id
WHERE ps.page_id = p.id
  AND w.slug = 'dreamsdesign'
  AND p.is_homepage
  AND ps.section_key = 'hero';
