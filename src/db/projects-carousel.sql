UPDATE page_sections ps
SET config = config || '{"layout":"carousel","limit":12}'::jsonb
FROM pages p
JOIN websites w ON w.id = p.website_id
WHERE ps.page_id = p.id
  AND w.slug = 'dreamsdesign'
  AND p.is_homepage
  AND ps.section_key = 'projects';
