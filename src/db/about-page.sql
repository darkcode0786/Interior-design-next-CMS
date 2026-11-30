UPDATE page_sections ps
SET config = config || '{"image":"c3ffaa6a-3c48-492f-a29e-4508e787d7c2","layout":"split","kicker":"About us","heading":"Design is a way of thinking, not only a job."}'::jsonb
FROM pages p
JOIN websites w ON w.id = p.website_id
WHERE ps.page_id = p.id
  AND w.slug = 'dreamsdesign'
  AND p.slug = 'about'
  AND ps.section_key = 'about';

INSERT INTO page_sections (website_id, page_id, section_definition_id, section_key, sort_order, is_visible, config)
SELECT w.id, p.id, d.id, s.key, s.sort_order, true, src.config
FROM websites w
JOIN pages p ON p.website_id = w.id AND p.slug = 'about'
JOIN pages home ON home.website_id = w.id AND home.is_homepage
JOIN (
  VALUES ('features', 1), ('testimonials', 2)
) AS s(key, sort_order) ON true
JOIN page_sections src ON src.page_id = home.id AND src.section_key = s.key
JOIN section_definitions d ON d.key = s.key
WHERE w.slug = 'dreamsdesign'
  AND NOT EXISTS (
    SELECT 1 FROM page_sections existing
    WHERE existing.page_id = p.id AND existing.section_key = s.key
  );

INSERT INTO page_sections (website_id, page_id, section_definition_id, section_key, sort_order, is_visible, config)
SELECT w.id, p.id, d.id, 'faq', 3, true, '{
  "heading": "Questions",
  "items": [
    {"question": "Where do you work?", "answer": "The studio designs homes and commercial rooms, and follows the work in Noida, Ghaziabad, Delhi, Gurugram, Faridabad, and Bhoura."},
    {"question": "What does a project include?", "answer": "A concept, material choices, drawings, and site checks so the finished room matches the approved design."},
    {"question": "Can you only prepare drawings?", "answer": "Yes. Interior design, the technical project, renovation, and author supervision can be taken together or on their own."},
    {"question": "How do we start?", "answer": "Tell us the rooms, the city, and when you want to begin. We reply with the next step."}
  ]
}'::jsonb
FROM websites w
JOIN pages p ON p.website_id = w.id AND p.slug = 'about'
JOIN section_definitions d ON d.key = 'faq'
WHERE w.slug = 'dreamsdesign'
  AND NOT EXISTS (
    SELECT 1 FROM page_sections existing
    WHERE existing.page_id = p.id AND existing.section_key = 'faq'
  );
