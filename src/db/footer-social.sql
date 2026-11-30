UPDATE page_sections ps
SET config = config || '{"social":[{"label":"Instagram","href":"https://www.instagram.com/dreamsdesign.ua"},{"label":"Pinterest","href":"https://www.pinterest.com/dreamsdesign"},{"label":"Facebook","href":"https://www.facebook.com/dreamsdesign"}]}'::jsonb
FROM websites w
WHERE ps.website_id = w.id
  AND w.slug = 'dreamsdesign'
  AND ps.section_key = 'contact';
