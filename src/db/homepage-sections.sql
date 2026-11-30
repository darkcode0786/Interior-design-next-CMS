UPDATE page_sections ps
SET config = config || '{"limit": 3}'::jsonb
FROM pages p
JOIN websites w ON w.id = p.website_id
WHERE ps.page_id = p.id
  AND w.slug = 'dreamsdesign'
  AND p.is_homepage
  AND ps.section_key IN ('services', 'projects');

UPDATE page_sections ps
SET config = jsonb_set(config, '{kicker}', '"About us"')
FROM pages p
JOIN websites w ON w.id = p.website_id
WHERE ps.page_id = p.id
  AND w.slug = 'dreamsdesign'
  AND p.is_homepage
  AND ps.section_key = 'about';

INSERT INTO page_sections (website_id, page_id, section_definition_id, section_key, sort_order, is_visible, config)
SELECT w.id, p.id, d.id, d.key, s.sort_order, true, s.config
FROM websites w
JOIN pages p ON p.website_id = w.id AND p.is_homepage
JOIN (
  VALUES
    ('features', 4, '{"kicker":"Why choose us","heading":"A studio that stays with the drawing.","layout":"grid","themeVariant":"light","items":[{"title":"One set of drawings","text":"Joinery, finishes, and metal are drawn together."},{"title":"Materials you can touch","text":"We specify finishes before the work starts."},{"title":"Site supervision","text":"The room is checked against the approved design."}]}'::jsonb),
    ('process', 5, '{"kicker":"How we work","heading":"From the first visit to handover.","steps":[{"title":"Consult","description":"We measure the room and the way it is used."},{"title":"Draw","description":"Plans, elevations, and a material list."},{"title":"Make","description":"The work is priced and built to those drawings."},{"title":"Install","description":"We stay through fitting and the final check."}]}'::jsonb),
    ('testimonials', 6, '{"kicker":"Testimonials","heading":"Notes from completed rooms.","layout":"grid","contentTypeSlug":"testimonials","quoteField":"quote","roleField":"role","orgField":"organization","limit":3}'::jsonb)
) AS s(key, sort_order, config) ON true
JOIN section_definitions d ON d.key = s.key
WHERE w.slug = 'dreamsdesign'
  AND NOT EXISTS (
    SELECT 1 FROM page_sections existing
    WHERE existing.page_id = p.id AND existing.section_key = s.key
  );

INSERT INTO content_entries (website_id, content_type_id, title, slug, status, values, search_text, published_at)
SELECT w.id, ct.id, q.title, q.slug, 'published', q.values::jsonb, q.title || ' ' || (q.values::jsonb->>'quote'), now()
FROM websites w
JOIN content_types ct ON ct.website_id = w.id AND ct.slug = 'testimonials'
JOIN (
  VALUES
    ('Meera Shah', 'meera-shah', '{"quote":"The apartment and the metalwork finally belonged to one drawing.","role":"Homeowner","organization":"Noida"}'::jsonb),
    ('Arjun Malhotra', 'arjun-malhotra', '{"quote":"They stayed through the site, not only the presentation.","role":"Client","organization":"Ghaziabad"}'::jsonb),
    ('Studio North', 'studio-north', '{"quote":"Clear drawings, and a room that matched them.","role":"Architect","organization":"Delhi"}'::jsonb)
) AS q(title, slug, values) ON true
WHERE w.slug = 'dreamsdesign'
  AND NOT EXISTS (
    SELECT 1 FROM content_entries existing
    WHERE existing.website_id = w.id AND existing.content_type_id = ct.id AND existing.slug = q.slug
  );

