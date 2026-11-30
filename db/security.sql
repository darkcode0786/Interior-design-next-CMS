-- Meridian tenant isolation for Neon Postgres (and any Postgres 16).
-- The application connects as the table owner, then SET LOCAL ROLE meridian_app
-- on every request so row level security actually applies.
-- Scripts (seed, migrations) stay as the owner and set app.maintenance=on.

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'meridian_app') THEN
    CREATE ROLE meridian_app NOLOGIN;
  END IF;
END $$;

GRANT meridian_app TO CURRENT_USER;
GRANT USAGE ON SCHEMA public TO meridian_app;

CREATE OR REPLACE FUNCTION app_setting(p_name text)
RETURNS text
LANGUAGE sql
STABLE
AS $fn$
  SELECT COALESCE(current_setting(p_name, true), '')
$fn$;

CREATE OR REPLACE FUNCTION app_platform()
RETURNS boolean
LANGUAGE sql
STABLE
AS $fn$
  SELECT app_setting('app.platform') = 'on'
$fn$;

CREATE OR REPLACE FUNCTION app_public()
RETURNS boolean
LANGUAGE sql
STABLE
AS $fn$
  SELECT app_setting('app.public_read') = 'on'
$fn$;

CREATE OR REPLACE FUNCTION app_website()
RETURNS text
LANGUAGE sql
STABLE
AS $fn$
  SELECT app_setting('app.website_id')
$fn$;

CREATE OR REPLACE FUNCTION app_user()
RETURNS text
LANGUAGE sql
STABLE
AS $fn$
  SELECT app_setting('app.user_id')
$fn$;

CREATE OR REPLACE FUNCTION is_member(p_website uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  SELECT EXISTS (
    SELECT 1 FROM website_members
    WHERE website_id = p_website
      AND user_id::text = app_user()
  )
$fn$;

CREATE OR REPLACE FUNCTION has_permission(p_website uuid, p_permission text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  SELECT
    app_setting('app.maintenance') = 'on'
    OR app_platform()
    OR EXISTS (
      SELECT 1
      FROM website_members m
      JOIN role_permissions rp ON rp.role_id = m.role_id
      JOIN permissions perm ON perm.id = rp.permission_id
      WHERE m.website_id = p_website
        AND m.user_id::text = app_user()
        AND perm.key = p_permission
    )
$fn$;

CREATE OR REPLACE FUNCTION login_lookup(p_email text)
RETURNS TABLE(id uuid, email text, name text, password_hash text, is_platform_admin boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  SELECT u.id, u.email, u.name, u.password_hash, u.is_platform_admin
  FROM users u
  WHERE lower(u.email) = lower(trim(p_email))
  LIMIT 1
$fn$;

CREATE OR REPLACE FUNCTION start_session(p_user uuid, p_hash text, p_expires timestamptz)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $fn$
  INSERT INTO sessions (user_id, token_hash, expires_at)
  VALUES (p_user, p_hash, p_expires)
$fn$;

CREATE OR REPLACE FUNCTION end_session(p_hash text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $fn$
  DELETE FROM sessions WHERE token_hash = p_hash
$fn$;

CREATE OR REPLACE FUNCTION purge_sessions()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $fn$
  DELETE FROM sessions WHERE expires_at < now()
$fn$;

CREATE OR REPLACE FUNCTION current_session(p_hash text)
RETURNS TABLE(id uuid, email text, name text, is_platform_admin boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  SELECT u.id, u.email, u.name, u.is_platform_admin
  FROM sessions s
  JOIN users u ON u.id = s.user_id
  WHERE s.token_hash = p_hash
    AND s.expires_at > now()
  LIMIT 1
$fn$;

CREATE OR REPLACE FUNCTION public_enquiry_count(p_website uuid, p_email text)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  SELECT count(*)::int
  FROM enquiries
  WHERE website_id = p_website
    AND lower(email) = lower(p_email)
    AND created_at > now() - interval '1 hour'
$fn$;

REVOKE ALL ON FUNCTION login_lookup(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION start_session(uuid, text, timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION end_session(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION purge_sessions() FROM PUBLIC;
REVOKE ALL ON FUNCTION current_session(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public_enquiry_count(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION is_member(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION has_permission(uuid, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION login_lookup(text) TO meridian_app;
GRANT EXECUTE ON FUNCTION start_session(uuid, text, timestamptz) TO meridian_app;
GRANT EXECUTE ON FUNCTION end_session(text) TO meridian_app;
GRANT EXECUTE ON FUNCTION purge_sessions() TO meridian_app;
GRANT EXECUTE ON FUNCTION current_session(text) TO meridian_app;
GRANT EXECUTE ON FUNCTION public_enquiry_count(uuid, text) TO meridian_app;
GRANT EXECUTE ON FUNCTION is_member(uuid) TO meridian_app;
GRANT EXECUTE ON FUNCTION has_permission(uuid, text) TO meridian_app;
GRANT EXECUTE ON FUNCTION app_setting(text) TO meridian_app;
GRANT EXECUTE ON FUNCTION app_platform() TO meridian_app;
GRANT EXECUTE ON FUNCTION app_public() TO meridian_app;
GRANT EXECUTE ON FUNCTION app_website() TO meridian_app;
GRANT EXECUTE ON FUNCTION app_user() TO meridian_app;

CREATE OR REPLACE FUNCTION create_cms_user(p_email text, p_name text, p_hash text, p_platform boolean)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  new_id uuid;
BEGIN
  IF app_setting('app.platform') <> 'on' AND app_setting('app.maintenance') <> 'on' THEN
    RAISE EXCEPTION 'platform permission required';
  END IF;
  INSERT INTO users (email, name, password_hash, is_platform_admin)
  VALUES (lower(trim(p_email)), p_name, p_hash, COALESCE(p_platform, false))
  RETURNING id INTO new_id;
  RETURN new_id;
END;
$fn$;

REVOKE ALL ON FUNCTION create_cms_user(text, text, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION create_cms_user(text, text, text, boolean) TO meridian_app;

CREATE OR REPLACE FUNCTION member_directory(p_website uuid)
RETURNS TABLE(membership_id uuid, user_id uuid, email text, name text, role_slug text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  SELECT m.id, u.id, u.email, u.name, r.slug
  FROM website_members m
  JOIN users u ON u.id = m.user_id
  JOIN roles r ON r.id = m.role_id
  WHERE m.website_id = p_website
    AND (
      app_platform()
      OR is_member(p_website)
      OR app_setting('app.maintenance') = 'on'
    )
$fn$;

REVOKE ALL ON FUNCTION member_directory(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION member_directory(uuid) TO meridian_app;

-- Integrity triggers -------------------------------------------------------

CREATE OR REPLACE FUNCTION lock_website_id()
RETURNS trigger
LANGUAGE plpgsql
AS $fn$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.website_id IS DISTINCT FROM OLD.website_id THEN
    RAISE EXCEPTION 'website_id cannot be reassigned';
  END IF;
  RETURN NEW;
END;
$fn$;

CREATE OR REPLACE FUNCTION enforce_publish()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
BEGIN
  IF NEW.status = 'published' THEN
    IF TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'published' THEN
      IF NOT has_permission(NEW.website_id, TG_ARGV[0]) THEN
        RAISE EXCEPTION 'publish permission required';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$fn$;

CREATE OR REPLACE FUNCTION enforce_website_publish()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
BEGIN
  IF NEW.status = 'published' THEN
    IF TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'published' THEN
      IF NOT has_permission(NEW.id, 'websites.update') AND app_setting('app.maintenance') <> 'on' AND NOT app_platform() THEN
        RAISE EXCEPTION 'publish permission required';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$fn$;

CREATE OR REPLACE FUNCTION enforce_page_section()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  parent_site uuid;
BEGIN
  SELECT website_id INTO parent_site FROM pages WHERE id = NEW.page_id;
  IF parent_site IS NULL OR parent_site <> NEW.website_id THEN
    RAISE EXCEPTION 'page section website mismatch';
  END IF;
  RETURN NEW;
END;
$fn$;

CREATE OR REPLACE FUNCTION enforce_content_field()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  parent_site uuid;
  parent_type uuid;
  parent_kind text;
  parent_parent uuid;
BEGIN
  SELECT website_id INTO parent_site FROM content_types WHERE id = NEW.content_type_id;
  IF parent_site IS NULL OR parent_site <> NEW.website_id THEN
    RAISE EXCEPTION 'content field website mismatch';
  END IF;
  IF NEW.parent_field_id IS NOT NULL THEN
    SELECT content_type_id, website_id, field_type, parent_field_id
      INTO parent_type, parent_site, parent_kind, parent_parent
    FROM content_fields WHERE id = NEW.parent_field_id;
    IF parent_type IS DISTINCT FROM NEW.content_type_id
       OR parent_site IS DISTINCT FROM NEW.website_id
       OR parent_parent IS NOT NULL
       OR parent_kind NOT IN ('repeater', 'group') THEN
      RAISE EXCEPTION 'content field parent mismatch';
    END IF;
  END IF;
  RETURN NEW;
END;
$fn$;

CREATE OR REPLACE FUNCTION enforce_content_entry()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  parent_site uuid;
BEGIN
  SELECT website_id INTO parent_site FROM content_types WHERE id = NEW.content_type_id;
  IF parent_site IS NULL OR parent_site <> NEW.website_id THEN
    RAISE EXCEPTION 'content entry website mismatch';
  END IF;
  RETURN NEW;
END;
$fn$;

CREATE OR REPLACE FUNCTION enforce_relationship()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  from_site uuid;
  to_site uuid;
  field_site uuid;
BEGIN
  SELECT website_id INTO from_site FROM content_entries WHERE id = NEW.from_entry_id;
  SELECT website_id INTO to_site FROM content_entries WHERE id = NEW.to_entry_id;
  SELECT website_id INTO field_site FROM content_fields WHERE id = NEW.field_id;
  IF from_site IS NULL OR from_site <> to_site OR from_site <> field_site OR from_site <> NEW.website_id THEN
    RAISE EXCEPTION 'cross-website content relationship rejected';
  END IF;
  RETURN NEW;
END;
$fn$;

CREATE OR REPLACE FUNCTION enforce_category()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
BEGIN
  IF NEW.content_type_id IS NOT NULL THEN
    PERFORM 1 FROM content_types WHERE id = NEW.content_type_id AND website_id = NEW.website_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'category content type mismatch';
    END IF;
  END IF;
  IF NEW.parent_id IS NOT NULL THEN
    PERFORM 1 FROM categories WHERE id = NEW.parent_id AND website_id = NEW.website_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'category parent mismatch';
    END IF;
  END IF;
  RETURN NEW;
END;
$fn$;

CREATE OR REPLACE FUNCTION enforce_entry_category()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  entry_site uuid;
  category_site uuid;
BEGIN
  SELECT website_id INTO entry_site FROM content_entries WHERE id = NEW.entry_id;
  SELECT website_id INTO category_site FROM categories WHERE id = NEW.category_id;
  IF entry_site IS NULL OR entry_site <> category_site OR entry_site <> NEW.website_id THEN
    RAISE EXCEPTION 'cross-website category assignment rejected';
  END IF;
  RETURN NEW;
END;
$fn$;

CREATE OR REPLACE FUNCTION enforce_nav_item()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  menu_site uuid;
BEGIN
  SELECT website_id INTO menu_site FROM navigation_menus WHERE id = NEW.menu_id;
  IF menu_site IS NULL OR menu_site <> NEW.website_id THEN
    RAISE EXCEPTION 'navigation item website mismatch';
  END IF;
  IF NEW.parent_id IS NOT NULL THEN
    PERFORM 1 FROM navigation_items
      WHERE id = NEW.parent_id AND website_id = NEW.website_id AND menu_id = NEW.menu_id AND parent_id IS NULL;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'navigation parent mismatch';
    END IF;
  END IF;
  IF NEW.page_id IS NOT NULL THEN
    PERFORM 1 FROM pages WHERE id = NEW.page_id AND website_id = NEW.website_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'navigation page mismatch'; END IF;
  END IF;
  IF NEW.category_id IS NOT NULL THEN
    PERFORM 1 FROM categories WHERE id = NEW.category_id AND website_id = NEW.website_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'navigation category mismatch'; END IF;
  END IF;
  IF NEW.content_entry_id IS NOT NULL THEN
    PERFORM 1 FROM content_entries WHERE id = NEW.content_entry_id AND website_id = NEW.website_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'navigation entry mismatch'; END IF;
  END IF;
  RETURN NEW;
END;
$fn$;

CREATE OR REPLACE FUNCTION enforce_seo()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  owner_site uuid;
BEGIN
  IF NEW.entity_type = 'website' THEN
    owner_site := NEW.entity_id;
  ELSIF NEW.entity_type = 'page' THEN
    SELECT website_id INTO owner_site FROM pages WHERE id = NEW.entity_id;
  ELSIF NEW.entity_type = 'content_entry' THEN
    SELECT website_id INTO owner_site FROM content_entries WHERE id = NEW.entity_id;
  ELSIF NEW.entity_type = 'content_type' THEN
    SELECT website_id INTO owner_site FROM content_types WHERE id = NEW.entity_id;
  ELSE
    RAISE EXCEPTION 'unsupported seo entity';
  END IF;
  IF owner_site IS NULL OR owner_site <> NEW.website_id THEN
    RAISE EXCEPTION 'seo website mismatch';
  END IF;
  RETURN NEW;
END;
$fn$;

CREATE OR REPLACE FUNCTION enforce_media_usage()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  media_site uuid;
BEGIN
  SELECT website_id INTO media_site FROM media_assets WHERE id = NEW.media_id;
  IF media_site IS NULL OR media_site <> NEW.website_id THEN
    RAISE EXCEPTION 'media usage website mismatch';
  END IF;
  RETURN NEW;
END;
$fn$;

-- Row level security -------------------------------------------------------

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'users','sessions','business_types','theme_presets','websites','roles','permissions',
    'role_permissions','website_members','website_themes','section_definitions','pages',
    'page_sections','content_types','content_fields','content_entries','content_relationships',
    'categories','entry_categories','navigation_menus','navigation_items','seo_metadata',
    'media_assets','media_usages','enquiries','customers','activity_logs'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
  END LOOP;
END $$;

-- RLS is not FORCE'd. The table owner bypasses it, which is what lets security
-- definer functions (auth, permission checks, integrity triggers) read across
-- tables without recursive policies. Request code must SET ROLE meridian_app.
-- withContext() refuses to continue unless current_user is meridian_app.

DO $$
DECLARE
  pol record;
BEGIN
  FOR pol IN
    SELECT policyname, tablename
    FROM pg_policies
    WHERE schemaname = 'public'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', pol.policyname, pol.tablename);
  END LOOP;
END $$;

CREATE POLICY users_select ON users FOR SELECT TO meridian_app
  USING (false);
CREATE POLICY users_write ON users FOR ALL TO meridian_app
  USING (false) WITH CHECK (false);

CREATE POLICY sessions_all ON sessions FOR ALL TO meridian_app
  USING (false) WITH CHECK (false);

CREATE POLICY business_types_select ON business_types FOR SELECT TO meridian_app
  USING (NOT app_public());
CREATE POLICY business_types_write ON business_types FOR INSERT TO meridian_app
  WITH CHECK (app_platform());
CREATE POLICY business_types_update ON business_types FOR UPDATE TO meridian_app
  USING (app_platform()) WITH CHECK (app_platform());
CREATE POLICY business_types_delete ON business_types FOR DELETE TO meridian_app
  USING (app_platform());

CREATE POLICY theme_presets_select ON theme_presets FOR SELECT TO meridian_app
  USING (NOT app_public());
CREATE POLICY theme_presets_write ON theme_presets FOR INSERT TO meridian_app
  WITH CHECK (app_platform());
CREATE POLICY theme_presets_update ON theme_presets FOR UPDATE TO meridian_app
  USING (app_platform()) WITH CHECK (app_platform());
CREATE POLICY theme_presets_delete ON theme_presets FOR DELETE TO meridian_app
  USING (app_platform());

CREATE POLICY section_definitions_select ON section_definitions FOR SELECT TO meridian_app
  USING (true);
CREATE POLICY section_definitions_write ON section_definitions FOR INSERT TO meridian_app
  WITH CHECK (app_platform());
CREATE POLICY section_definitions_update ON section_definitions FOR UPDATE TO meridian_app
  USING (app_platform()) WITH CHECK (app_platform());
CREATE POLICY section_definitions_delete ON section_definitions FOR DELETE TO meridian_app
  USING (app_platform());

CREATE POLICY permissions_select ON permissions FOR SELECT TO meridian_app USING (true);
CREATE POLICY permissions_write ON permissions FOR ALL TO meridian_app
  USING (false) WITH CHECK (false);

CREATE POLICY roles_select ON roles FOR SELECT TO meridian_app USING (NOT app_public());
CREATE POLICY roles_write ON roles FOR ALL TO meridian_app
  USING (app_platform()) WITH CHECK (app_platform());

CREATE POLICY role_permissions_select ON role_permissions FOR SELECT TO meridian_app USING (true);
CREATE POLICY role_permissions_write ON role_permissions FOR ALL TO meridian_app
  USING (false) WITH CHECK (false);

CREATE POLICY websites_select ON websites FOR SELECT TO meridian_app
  USING (
    app_platform()
    OR is_member(id)
    OR (
      app_public()
      AND status = 'published'
      AND (app_website() = '' OR id::text = app_website())
    )
  );
CREATE POLICY websites_insert ON websites FOR INSERT TO meridian_app
  WITH CHECK (app_platform());
CREATE POLICY websites_update ON websites FOR UPDATE TO meridian_app
  USING (app_platform() OR (has_permission(id, 'websites.update') AND id::text = app_website()))
  WITH CHECK (app_platform() OR (has_permission(id, 'websites.update') AND id::text = app_website()));
CREATE POLICY websites_delete ON websites FOR DELETE TO meridian_app
  USING (app_platform() AND id::text = app_website());

CREATE POLICY website_members_select ON website_members FOR SELECT TO meridian_app
  USING (
    user_id::text = app_user()
    OR app_platform()
    OR (is_member(website_id) AND website_id::text = app_website() AND NOT app_public())
  );
CREATE POLICY website_members_insert ON website_members FOR INSERT TO meridian_app
  WITH CHECK (has_permission(website_id, 'members.manage') AND (app_platform() OR website_id::text = app_website()));
CREATE POLICY website_members_update ON website_members FOR UPDATE TO meridian_app
  USING (has_permission(website_id, 'members.manage') AND website_id::text = app_website())
  WITH CHECK (has_permission(website_id, 'members.manage') AND website_id::text = app_website());
CREATE POLICY website_members_delete ON website_members FOR DELETE TO meridian_app
  USING (has_permission(website_id, 'members.manage') AND website_id::text = app_website());

-- Tenant read: active website, and either a public-safe row or a member/platform admin.
-- Tenant write: matching website, not a public request, and the table's permission.

CREATE POLICY website_themes_select ON website_themes FOR SELECT TO meridian_app
  USING (
    website_id::text = app_website()
    AND (app_public() OR app_platform() OR is_member(website_id))
    AND (NOT app_public() OR status = 'published')
  );
CREATE POLICY website_themes_insert ON website_themes FOR INSERT TO meridian_app
  WITH CHECK (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'theme.manage'));
CREATE POLICY website_themes_update ON website_themes FOR UPDATE TO meridian_app
  USING (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'theme.manage'))
  WITH CHECK (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'theme.manage'));
CREATE POLICY website_themes_delete ON website_themes FOR DELETE TO meridian_app
  USING (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'theme.manage'));

CREATE POLICY pages_select ON pages FOR SELECT TO meridian_app
  USING (
    website_id::text = app_website()
    AND (app_public() OR app_platform() OR is_member(website_id))
    AND (NOT app_public() OR status = 'published')
  );
CREATE POLICY pages_insert ON pages FOR INSERT TO meridian_app
  WITH CHECK (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'pages.manage'));
CREATE POLICY pages_update ON pages FOR UPDATE TO meridian_app
  USING (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'pages.manage'))
  WITH CHECK (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'pages.manage'));
CREATE POLICY pages_delete ON pages FOR DELETE TO meridian_app
  USING (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'pages.manage'));

CREATE POLICY page_sections_select ON page_sections FOR SELECT TO meridian_app
  USING (
    website_id::text = app_website()
    AND (app_public() OR app_platform() OR is_member(website_id))
    AND (
      NOT app_public()
      OR (
        is_visible AND EXISTS (
          SELECT 1 FROM pages p WHERE p.id = page_sections.page_id AND p.status = 'published'
        )
      )
    )
  );
CREATE POLICY page_sections_insert ON page_sections FOR INSERT TO meridian_app
  WITH CHECK (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'pages.manage'));
CREATE POLICY page_sections_update ON page_sections FOR UPDATE TO meridian_app
  USING (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'pages.manage'))
  WITH CHECK (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'pages.manage'));
CREATE POLICY page_sections_delete ON page_sections FOR DELETE TO meridian_app
  USING (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'pages.manage'));

CREATE POLICY content_types_select ON content_types FOR SELECT TO meridian_app
  USING (website_id::text = app_website() AND (app_public() OR app_platform() OR is_member(website_id)));
CREATE POLICY content_types_insert ON content_types FOR INSERT TO meridian_app
  WITH CHECK (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'content.manage'));
CREATE POLICY content_types_update ON content_types FOR UPDATE TO meridian_app
  USING (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'content.manage'))
  WITH CHECK (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'content.manage'));
CREATE POLICY content_types_delete ON content_types FOR DELETE TO meridian_app
  USING (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'content.manage'));

CREATE POLICY content_fields_select ON content_fields FOR SELECT TO meridian_app
  USING (website_id::text = app_website() AND (app_public() OR app_platform() OR is_member(website_id)));
CREATE POLICY content_fields_insert ON content_fields FOR INSERT TO meridian_app
  WITH CHECK (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'content.manage'));
CREATE POLICY content_fields_update ON content_fields FOR UPDATE TO meridian_app
  USING (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'content.manage'))
  WITH CHECK (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'content.manage'));
CREATE POLICY content_fields_delete ON content_fields FOR DELETE TO meridian_app
  USING (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'content.manage'));

CREATE POLICY content_entries_select ON content_entries FOR SELECT TO meridian_app
  USING (
    website_id::text = app_website()
    AND (app_public() OR app_platform() OR is_member(website_id))
    AND (NOT app_public() OR status = 'published')
  );
CREATE POLICY content_entries_insert ON content_entries FOR INSERT TO meridian_app
  WITH CHECK (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'content.manage'));
CREATE POLICY content_entries_update ON content_entries FOR UPDATE TO meridian_app
  USING (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'content.manage'))
  WITH CHECK (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'content.manage'));
CREATE POLICY content_entries_delete ON content_entries FOR DELETE TO meridian_app
  USING (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'content.manage'));

CREATE POLICY content_relationships_select ON content_relationships FOR SELECT TO meridian_app
  USING (website_id::text = app_website() AND (app_public() OR app_platform() OR is_member(website_id)));
CREATE POLICY content_relationships_insert ON content_relationships FOR INSERT TO meridian_app
  WITH CHECK (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'content.manage'));
CREATE POLICY content_relationships_update ON content_relationships FOR UPDATE TO meridian_app
  USING (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'content.manage'))
  WITH CHECK (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'content.manage'));
CREATE POLICY content_relationships_delete ON content_relationships FOR DELETE TO meridian_app
  USING (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'content.manage'));

CREATE POLICY categories_select ON categories FOR SELECT TO meridian_app
  USING (website_id::text = app_website() AND (app_public() OR app_platform() OR is_member(website_id)));
CREATE POLICY categories_insert ON categories FOR INSERT TO meridian_app
  WITH CHECK (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'content.manage'));
CREATE POLICY categories_update ON categories FOR UPDATE TO meridian_app
  USING (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'content.manage'))
  WITH CHECK (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'content.manage'));
CREATE POLICY categories_delete ON categories FOR DELETE TO meridian_app
  USING (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'content.manage'));

CREATE POLICY entry_categories_select ON entry_categories FOR SELECT TO meridian_app
  USING (website_id::text = app_website() AND (app_public() OR app_platform() OR is_member(website_id)));
CREATE POLICY entry_categories_insert ON entry_categories FOR INSERT TO meridian_app
  WITH CHECK (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'content.manage'));
CREATE POLICY entry_categories_delete ON entry_categories FOR DELETE TO meridian_app
  USING (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'content.manage'));

CREATE POLICY navigation_menus_select ON navigation_menus FOR SELECT TO meridian_app
  USING (website_id::text = app_website() AND (app_public() OR app_platform() OR is_member(website_id)));
CREATE POLICY navigation_menus_insert ON navigation_menus FOR INSERT TO meridian_app
  WITH CHECK (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'navigation.manage'));
CREATE POLICY navigation_menus_update ON navigation_menus FOR UPDATE TO meridian_app
  USING (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'navigation.manage'))
  WITH CHECK (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'navigation.manage'));
CREATE POLICY navigation_menus_delete ON navigation_menus FOR DELETE TO meridian_app
  USING (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'navigation.manage'));

CREATE POLICY navigation_items_select ON navigation_items FOR SELECT TO meridian_app
  USING (
    website_id::text = app_website()
    AND (app_public() OR app_platform() OR is_member(website_id))
    AND (NOT app_public() OR is_visible)
  );
CREATE POLICY navigation_items_insert ON navigation_items FOR INSERT TO meridian_app
  WITH CHECK (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'navigation.manage'));
CREATE POLICY navigation_items_update ON navigation_items FOR UPDATE TO meridian_app
  USING (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'navigation.manage'))
  WITH CHECK (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'navigation.manage'));
CREATE POLICY navigation_items_delete ON navigation_items FOR DELETE TO meridian_app
  USING (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'navigation.manage'));

CREATE POLICY seo_select ON seo_metadata FOR SELECT TO meridian_app
  USING (website_id::text = app_website() AND (app_public() OR app_platform() OR is_member(website_id)));
CREATE POLICY seo_insert ON seo_metadata FOR INSERT TO meridian_app
  WITH CHECK (
    website_id::text = app_website()
    AND NOT app_public()
    AND (
      has_permission(website_id, 'seo.manage')
      OR has_permission(website_id, 'pages.manage')
      OR has_permission(website_id, 'content.manage')
      OR has_permission(website_id, 'websites.update')
    )
  );
CREATE POLICY seo_update ON seo_metadata FOR UPDATE TO meridian_app
  USING (
    website_id::text = app_website() AND NOT app_public() AND (
      has_permission(website_id, 'seo.manage')
      OR has_permission(website_id, 'pages.manage')
      OR has_permission(website_id, 'content.manage')
      OR has_permission(website_id, 'websites.update')
    )
  )
  WITH CHECK (
    website_id::text = app_website() AND NOT app_public() AND (
      has_permission(website_id, 'seo.manage')
      OR has_permission(website_id, 'pages.manage')
      OR has_permission(website_id, 'content.manage')
      OR has_permission(website_id, 'websites.update')
    )
  );
CREATE POLICY seo_delete ON seo_metadata FOR DELETE TO meridian_app
  USING (
    website_id::text = app_website() AND NOT app_public() AND (
      has_permission(website_id, 'seo.manage')
      OR has_permission(website_id, 'pages.manage')
      OR has_permission(website_id, 'content.manage')
      OR app_platform()
    )
  );

CREATE POLICY media_select ON media_assets FOR SELECT TO meridian_app
  USING (website_id::text = app_website() AND (app_public() OR app_platform() OR is_member(website_id)));
CREATE POLICY media_insert ON media_assets FOR INSERT TO meridian_app
  WITH CHECK (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'media.manage'));
CREATE POLICY media_update ON media_assets FOR UPDATE TO meridian_app
  USING (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'media.manage'))
  WITH CHECK (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'media.manage'));
CREATE POLICY media_delete ON media_assets FOR DELETE TO meridian_app
  USING (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'media.manage'));

CREATE POLICY media_usages_select ON media_usages FOR SELECT TO meridian_app
  USING (website_id::text = app_website() AND (NOT app_public()) AND (app_platform() OR is_member(website_id)));
CREATE POLICY media_usages_insert ON media_usages FOR INSERT TO meridian_app
  WITH CHECK (
    website_id::text = app_website() AND NOT app_public() AND (
      has_permission(website_id, 'media.manage')
      OR has_permission(website_id, 'pages.manage')
      OR has_permission(website_id, 'content.manage')
      OR has_permission(website_id, 'theme.manage')
      OR has_permission(website_id, 'websites.update')
    )
  );
CREATE POLICY media_usages_delete ON media_usages FOR DELETE TO meridian_app
  USING (
    website_id::text = app_website() AND NOT app_public() AND (
      has_permission(website_id, 'media.manage')
      OR has_permission(website_id, 'pages.manage')
      OR has_permission(website_id, 'content.manage')
      OR has_permission(website_id, 'theme.manage')
      OR has_permission(website_id, 'websites.update')
    )
  );

CREATE POLICY enquiries_select ON enquiries FOR SELECT TO meridian_app
  USING (website_id::text = app_website() AND NOT app_public() AND (app_platform() OR is_member(website_id)));
CREATE POLICY enquiries_insert_public ON enquiries FOR INSERT TO meridian_app
  WITH CHECK (app_public() AND website_id::text = app_website() AND app_website() <> '');
CREATE POLICY enquiries_insert_admin ON enquiries FOR INSERT TO meridian_app
  WITH CHECK (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'enquiries.manage'));
CREATE POLICY enquiries_update ON enquiries FOR UPDATE TO meridian_app
  USING (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'enquiries.manage'))
  WITH CHECK (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'enquiries.manage'));
CREATE POLICY enquiries_delete ON enquiries FOR DELETE TO meridian_app
  USING (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'enquiries.manage'));

CREATE POLICY customers_select ON customers FOR SELECT TO meridian_app
  USING (website_id::text = app_website() AND NOT app_public() AND (app_platform() OR has_permission(website_id, 'customers.manage') OR is_member(website_id)));
CREATE POLICY customers_insert ON customers FOR INSERT TO meridian_app
  WITH CHECK (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'customers.manage'));
CREATE POLICY customers_update ON customers FOR UPDATE TO meridian_app
  USING (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'customers.manage'))
  WITH CHECK (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'customers.manage'));
CREATE POLICY customers_delete ON customers FOR DELETE TO meridian_app
  USING (website_id::text = app_website() AND NOT app_public() AND has_permission(website_id, 'customers.manage'));

CREATE POLICY activity_select ON activity_logs FOR SELECT TO meridian_app
  USING (website_id::text = app_website() AND NOT app_public() AND (app_platform() OR is_member(website_id)));
CREATE POLICY activity_insert ON activity_logs FOR INSERT TO meridian_app
  WITH CHECK (
    website_id::text = app_website()
    AND NOT app_public()
    AND (app_platform() OR is_member(website_id))
  );

-- Grants. users and sessions stay unreachable; auth goes through security definer functions.

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO meridian_app;
REVOKE ALL ON users FROM meridian_app;
REVOKE ALL ON sessions FROM meridian_app;

-- Indexes for JSONB values and search. Definitions stay in content_fields, not new columns.
CREATE INDEX IF NOT EXISTS content_entries_values_gin
  ON content_entries USING gin (values jsonb_path_ops);
CREATE INDEX IF NOT EXISTS content_entries_search_gin
  ON content_entries USING gin (to_tsvector('english', coalesce(search_text, '')));

-- Triggers
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'website_themes','pages','page_sections','content_types','content_fields','content_entries',
    'content_relationships','categories','entry_categories','navigation_menus','navigation_items',
    'seo_metadata','media_assets','media_usages','website_members','enquiries','customers',
    'activity_logs','roles'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS lock_website_%I ON %I', tbl, tbl);
    EXECUTE format('CREATE TRIGGER lock_website_%I BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION lock_website_id()', tbl, tbl);
  END LOOP;
END $$;

DROP TRIGGER IF EXISTS publish_pages ON pages;
CREATE TRIGGER publish_pages BEFORE INSERT OR UPDATE ON pages
  FOR EACH ROW EXECUTE FUNCTION enforce_publish('pages.manage');

DROP TRIGGER IF EXISTS publish_entries ON content_entries;
CREATE TRIGGER publish_entries BEFORE INSERT OR UPDATE ON content_entries
  FOR EACH ROW EXECUTE FUNCTION enforce_publish('content.manage');

DROP TRIGGER IF EXISTS publish_websites ON websites;
CREATE TRIGGER publish_websites BEFORE INSERT OR UPDATE ON websites
  FOR EACH ROW EXECUTE FUNCTION enforce_website_publish();

DROP TRIGGER IF EXISTS check_page_section ON page_sections;
CREATE TRIGGER check_page_section BEFORE INSERT OR UPDATE ON page_sections
  FOR EACH ROW EXECUTE FUNCTION enforce_page_section();

DROP TRIGGER IF EXISTS check_content_field ON content_fields;
CREATE TRIGGER check_content_field BEFORE INSERT OR UPDATE ON content_fields
  FOR EACH ROW EXECUTE FUNCTION enforce_content_field();

DROP TRIGGER IF EXISTS check_content_entry ON content_entries;
CREATE TRIGGER check_content_entry BEFORE INSERT OR UPDATE ON content_entries
  FOR EACH ROW EXECUTE FUNCTION enforce_content_entry();

DROP TRIGGER IF EXISTS check_relationship ON content_relationships;
CREATE TRIGGER check_relationship BEFORE INSERT OR UPDATE ON content_relationships
  FOR EACH ROW EXECUTE FUNCTION enforce_relationship();

DROP TRIGGER IF EXISTS check_category ON categories;
CREATE TRIGGER check_category BEFORE INSERT OR UPDATE ON categories
  FOR EACH ROW EXECUTE FUNCTION enforce_category();

DROP TRIGGER IF EXISTS check_entry_category ON entry_categories;
CREATE TRIGGER check_entry_category BEFORE INSERT OR UPDATE ON entry_categories
  FOR EACH ROW EXECUTE FUNCTION enforce_entry_category();

DROP TRIGGER IF EXISTS check_nav_item ON navigation_items;
CREATE TRIGGER check_nav_item BEFORE INSERT OR UPDATE ON navigation_items
  FOR EACH ROW EXECUTE FUNCTION enforce_nav_item();

DROP TRIGGER IF EXISTS check_seo ON seo_metadata;
CREATE TRIGGER check_seo BEFORE INSERT OR UPDATE ON seo_metadata
  FOR EACH ROW EXECUTE FUNCTION enforce_seo();

DROP TRIGGER IF EXISTS check_media_usage ON media_usages;
CREATE TRIGGER check_media_usage BEFORE INSERT OR UPDATE ON media_usages
  FOR EACH ROW EXECUTE FUNCTION enforce_media_usage();

COMMIT;
