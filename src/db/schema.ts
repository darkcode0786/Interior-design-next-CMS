import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
};

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  isPlatformAdmin: boolean("is_platform_admin").notNull().default(false),
  ...timestamps,
}, (t) => [uniqueIndex("users_email_unique").on(t.email)]);

export const sessions = pgTable("sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex("sessions_token_unique").on(t.tokenHash),
  index("sessions_user_idx").on(t.userId),
]);

export const businessTypes = pgTable("business_types", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull(),
  description: text("description").notNull().default(""),
  defaultSections: jsonb("default_sections").notNull().default([]),
  defaultContentTypes: jsonb("default_content_types").notNull().default([]),
  recommendedCategories: jsonb("recommended_categories").notNull().default([]),
  defaultThemePresetId: uuid("default_theme_preset_id"),
  ...timestamps,
}, (t) => [uniqueIndex("business_types_slug_unique").on(t.slug)]);

export const themePresets = pgTable("theme_presets", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull(),
  description: text("description").notNull().default(""),
  tokens: jsonb("tokens").notNull(),
  isSystem: boolean("is_system").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("theme_presets_slug_unique").on(t.slug)]);

export const websites = pgTable("websites", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull(),
  domain: text("domain"),
  businessTypeId: uuid("business_type_id").references(() => businessTypes.id, { onDelete: "restrict" }),
  logoMediaId: uuid("logo_media_id"),
  faviconMediaId: uuid("favicon_media_id"),
  status: text("status").notNull().default("draft"),
  ...timestamps,
}, (t) => [
  uniqueIndex("websites_slug_unique").on(t.slug),
  uniqueIndex("websites_domain_unique").on(t.domain),
  index("websites_status_idx").on(t.status),
]);

export const roles = pgTable("roles", {
  id: uuid("id").primaryKey().defaultRandom(),
  websiteId: uuid("website_id").references(() => websites.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  slug: text("slug").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex("roles_global_slug_unique").on(t.slug).where(sql`${t.websiteId} is null`),
  uniqueIndex("roles_website_slug_unique").on(t.websiteId, t.slug),
]);

export const permissions = pgTable("permissions", {
  id: uuid("id").primaryKey().defaultRandom(),
  key: text("key").notNull(),
  description: text("description").notNull().default(""),
}, (t) => [uniqueIndex("permissions_key_unique").on(t.key)]);

export const rolePermissions = pgTable("role_permissions", {
  roleId: uuid("role_id").notNull().references(() => roles.id, { onDelete: "cascade" }),
  permissionId: uuid("permission_id").notNull().references(() => permissions.id, { onDelete: "cascade" }),
}, (t) => [
  uniqueIndex("role_permissions_pk").on(t.roleId, t.permissionId),
]);

export const websiteMembers = pgTable("website_members", {
  id: uuid("id").primaryKey().defaultRandom(),
  websiteId: uuid("website_id").notNull().references(() => websites.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  roleId: uuid("role_id").notNull().references(() => roles.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex("website_members_unique").on(t.websiteId, t.userId),
  index("website_members_user_idx").on(t.userId),
]);

export const websiteThemes = pgTable("website_themes", {
  id: uuid("id").primaryKey().defaultRandom(),
  websiteId: uuid("website_id").notNull().references(() => websites.id, { onDelete: "cascade" }),
  presetId: uuid("preset_id").references(() => themePresets.id, { onDelete: "set null" }),
  name: text("name").notNull().default("Custom"),
  status: text("status").notNull().default("draft"),
  tokens: jsonb("tokens").notNull(),
  ...timestamps,
}, (t) => [
  uniqueIndex("website_themes_status_unique").on(t.websiteId, t.status),
  index("website_themes_website_idx").on(t.websiteId),
]);

export const sectionDefinitions = pgTable("section_definitions", {
  id: uuid("id").primaryKey().defaultRandom(),
  key: text("key").notNull(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  schema: jsonb("schema").notNull(),
  defaultConfig: jsonb("default_config").notNull().default({}),
  variants: jsonb("variants").notNull().default([]),
  isSystem: boolean("is_system").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("section_definitions_key_unique").on(t.key)]);

export const pages = pgTable("pages", {
  id: uuid("id").primaryKey().defaultRandom(),
  websiteId: uuid("website_id").notNull().references(() => websites.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  slug: text("slug").notNull(),
  status: text("status").notNull().default("draft"),
  isHomepage: boolean("is_homepage").notNull().default(false),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  ...timestamps,
}, (t) => [
  uniqueIndex("pages_website_slug_unique").on(t.websiteId, t.slug),
  uniqueIndex("pages_one_homepage").on(t.websiteId).where(sql`${t.isHomepage} = true`),
  index("pages_website_status_idx").on(t.websiteId, t.status),
]);

export const pageSections = pgTable("page_sections", {
  id: uuid("id").primaryKey().defaultRandom(),
  websiteId: uuid("website_id").notNull().references(() => websites.id, { onDelete: "cascade" }),
  pageId: uuid("page_id").notNull().references(() => pages.id, { onDelete: "cascade" }),
  sectionDefinitionId: uuid("section_definition_id").references(() => sectionDefinitions.id, { onDelete: "restrict" }),
  sectionKey: text("section_key").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  isVisible: boolean("is_visible").notNull().default(true),
  config: jsonb("config").notNull().default({}),
  ...timestamps,
}, (t) => [
  index("page_sections_page_idx").on(t.pageId, t.sortOrder),
  index("page_sections_website_idx").on(t.websiteId),
]);

export const contentTypes = pgTable("content_types", {
  id: uuid("id").primaryKey().defaultRandom(),
  websiteId: uuid("website_id").notNull().references(() => websites.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  slug: text("slug").notNull(),
  description: text("description").notNull().default(""),
  icon: text("icon").notNull().default("folder"),
  displaySettings: jsonb("display_settings").notNull().default({}),
  features: jsonb("features").notNull().default({}),
  supportsSeo: boolean("supports_seo").notNull().default(true),
  supportsPublishing: boolean("supports_publishing").notNull().default(true),
  ...timestamps,
}, (t) => [
  uniqueIndex("content_types_website_slug_unique").on(t.websiteId, t.slug),
  index("content_types_website_idx").on(t.websiteId),
]);

export const contentFields = pgTable("content_fields", {
  id: uuid("id").primaryKey().defaultRandom(),
  websiteId: uuid("website_id").notNull().references(() => websites.id, { onDelete: "cascade" }),
  contentTypeId: uuid("content_type_id").notNull().references(() => contentTypes.id, { onDelete: "cascade" }),
  parentFieldId: uuid("parent_field_id").references((): AnyPgColumn => contentFields.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  key: text("key").notNull(),
  description: text("description").notNull().default(""),
  placeholder: text("placeholder").notNull().default(""),
  fieldType: text("field_type").notNull(),
  required: boolean("required").notNull().default(false),
  defaultValue: jsonb("default_value"),
  validation: jsonb("validation"),
  displayOrder: integer("display_order").notNull().default(0),
  visibility: jsonb("visibility"),
  searchable: boolean("searchable").notNull().default(false),
  settings: jsonb("settings"),
  ...timestamps,
}, (t) => [
  uniqueIndex("content_fields_type_key_unique").on(t.contentTypeId, t.key),
  index("content_fields_type_idx").on(t.contentTypeId, t.displayOrder),
]);

export const contentEntries = pgTable("content_entries", {
  id: uuid("id").primaryKey().defaultRandom(),
  websiteId: uuid("website_id").notNull().references(() => websites.id, { onDelete: "cascade" }),
  contentTypeId: uuid("content_type_id").notNull().references(() => contentTypes.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  slug: text("slug").notNull(),
  status: text("status").notNull().default("draft"),
  values: jsonb("values").notNull().default({}),
  searchText: text("search_text").notNull().default(""),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  ...timestamps,
}, (t) => [
  uniqueIndex("content_entries_slug_unique").on(t.websiteId, t.contentTypeId, t.slug),
  index("content_entries_lookup_idx").on(t.websiteId, t.contentTypeId, t.status),
]);

export const contentRelationships = pgTable("content_relationships", {
  id: uuid("id").primaryKey().defaultRandom(),
  websiteId: uuid("website_id").notNull().references(() => websites.id, { onDelete: "cascade" }),
  fieldId: uuid("field_id").notNull().references(() => contentFields.id, { onDelete: "cascade" }),
  fromEntryId: uuid("from_entry_id").notNull().references(() => contentEntries.id, { onDelete: "cascade" }),
  toEntryId: uuid("to_entry_id").notNull().references(() => contentEntries.id, { onDelete: "cascade" }),
  sortOrder: integer("sort_order").notNull().default(0),
}, (t) => [
  index("content_relationships_from_idx").on(t.fromEntryId),
  index("content_relationships_to_idx").on(t.toEntryId),
]);

export const categories = pgTable("categories", {
  id: uuid("id").primaryKey().defaultRandom(),
  websiteId: uuid("website_id").notNull().references(() => websites.id, { onDelete: "cascade" }),
  contentTypeId: uuid("content_type_id").references(() => contentTypes.id, { onDelete: "cascade" }),
  parentId: uuid("parent_id").references((): AnyPgColumn => categories.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  slug: text("slug").notNull(),
  description: text("description").notNull().default(""),
  sortOrder: integer("sort_order").notNull().default(0),
  ...timestamps,
}, (t) => [
  uniqueIndex("categories_website_slug_unique").on(t.websiteId, t.slug),
  index("categories_website_idx").on(t.websiteId),
]);

export const entryCategories = pgTable("entry_categories", {
  entryId: uuid("entry_id").notNull().references(() => contentEntries.id, { onDelete: "cascade" }),
  categoryId: uuid("category_id").notNull().references(() => categories.id, { onDelete: "cascade" }),
  websiteId: uuid("website_id").notNull().references(() => websites.id, { onDelete: "cascade" }),
}, (t) => [
  uniqueIndex("entry_categories_pk").on(t.entryId, t.categoryId),
  index("entry_categories_category_idx").on(t.categoryId),
]);

export const navigationMenus = pgTable("navigation_menus", {
  id: uuid("id").primaryKey().defaultRandom(),
  websiteId: uuid("website_id").notNull().references(() => websites.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  location: text("location").notNull(),
  ...timestamps,
}, (t) => [
  uniqueIndex("navigation_singleton_location").on(t.websiteId, t.location).where(sql`${t.location} <> 'custom'`),
  index("navigation_menus_website_idx").on(t.websiteId),
]);

export const navigationItems = pgTable("navigation_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  websiteId: uuid("website_id").notNull().references(() => websites.id, { onDelete: "cascade" }),
  menuId: uuid("menu_id").notNull().references(() => navigationMenus.id, { onDelete: "cascade" }),
  parentId: uuid("parent_id").references((): AnyPgColumn => navigationItems.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  linkType: text("link_type").notNull().default("url"),
  pageId: uuid("page_id").references(() => pages.id, { onDelete: "set null" }),
  categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
  contentEntryId: uuid("content_entry_id").references(() => contentEntries.id, { onDelete: "set null" }),
  url: text("url"),
  sortOrder: integer("sort_order").notNull().default(0),
  isVisible: boolean("is_visible").notNull().default(true),
  openInNewTab: boolean("open_in_new_tab").notNull().default(false),
}, (t) => [
  index("navigation_items_menu_idx").on(t.menuId, t.sortOrder),
  index("navigation_items_website_idx").on(t.websiteId),
]);

export const seoMetadata = pgTable("seo_metadata", {
  id: uuid("id").primaryKey().defaultRandom(),
  websiteId: uuid("website_id").notNull().references(() => websites.id, { onDelete: "cascade" }),
  entityType: text("entity_type").notNull(),
  entityId: uuid("entity_id").notNull(),
  title: text("title").notNull().default(""),
  description: text("description").notNull().default(""),
  focusKeyword: text("focus_keyword").notNull().default(""),
  canonicalUrl: text("canonical_url").notNull().default(""),
  ogTitle: text("og_title").notNull().default(""),
  ogDescription: text("og_description").notNull().default(""),
  ogImageId: uuid("og_image_id"),
  twitterTitle: text("twitter_title").notNull().default(""),
  twitterDescription: text("twitter_description").notNull().default(""),
  twitterImageId: uuid("twitter_image_id"),
  keywords: text("keywords").notNull().default(""),
  author: text("author").notNull().default(""),
  locale: text("locale").notNull().default("en_IN"),
  robotsIndex: boolean("robots_index").notNull().default(true),
  robotsFollow: boolean("robots_follow").notNull().default(true),
  structuredData: jsonb("structured_data"),
  ...timestamps,
}, (t) => [
  uniqueIndex("seo_entity_unique").on(t.entityType, t.entityId),
  index("seo_website_idx").on(t.websiteId),
]);

export const mediaAssets = pgTable("media_assets", {
  id: uuid("id").primaryKey().defaultRandom(),
  websiteId: uuid("website_id").notNull().references(() => websites.id, { onDelete: "cascade" }),
  storageKey: text("storage_key").notNull(),
  filename: text("filename").notNull(),
  mimeType: text("mime_type").notNull(),
  sizeBytes: integer("size_bytes").notNull().default(0),
  alt: text("alt").notNull().default(""),
  caption: text("caption").notNull().default(""),
  width: integer("width"),
  height: integer("height"),
  ...timestamps,
}, (t) => [
  uniqueIndex("media_storage_key_unique").on(t.storageKey),
  index("media_website_idx").on(t.websiteId),
]);

export const mediaUsages = pgTable("media_usages", {
  id: uuid("id").primaryKey().defaultRandom(),
  websiteId: uuid("website_id").notNull().references(() => websites.id, { onDelete: "cascade" }),
  mediaId: uuid("media_id").notNull().references(() => mediaAssets.id, { onDelete: "restrict" }),
  entityType: text("entity_type").notNull(),
  entityId: uuid("entity_id").notNull(),
  fieldKey: text("field_key").notNull().default(""),
}, (t) => [
  uniqueIndex("media_usages_unique").on(t.mediaId, t.entityType, t.entityId, t.fieldKey),
  index("media_usages_entity_idx").on(t.entityType, t.entityId),
]);

export const enquiries = pgTable("enquiries", {
  id: uuid("id").primaryKey().defaultRandom(),
  websiteId: uuid("website_id").notNull().references(() => websites.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  email: text("email").notNull(),
  phone: text("phone").notNull().default(""),
  message: text("message").notNull(),
  status: text("status").notNull().default("new"),
  sourcePath: text("source_path").notNull().default(""),
  metadata: jsonb("metadata").notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("enquiries_website_created_idx").on(t.websiteId, t.createdAt)]);

export const customers = pgTable("customers", {
  id: uuid("id").primaryKey().defaultRandom(),
  websiteId: uuid("website_id").notNull().references(() => websites.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  email: text("email").notNull().default(""),
  phone: text("phone").notNull().default(""),
  notes: text("notes").notNull().default(""),
  metadata: jsonb("metadata").notNull().default({}),
  ...timestamps,
}, (t) => [index("customers_website_idx").on(t.websiteId)]);

export const activityLogs = pgTable("activity_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  websiteId: uuid("website_id").references(() => websites.id, { onDelete: "cascade" }),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull().default(""),
  entityId: uuid("entity_id"),
  metadata: jsonb("metadata").notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("activity_logs_website_idx").on(t.websiteId, t.createdAt)]);
