export const PERMISSIONS = [
  ["site.read", "View the website in the admin"],
  ["websites.update", "Edit website settings and publish the site"],
  ["members.manage", "Invite and manage website members"],
  ["pages.manage", "Create and publish pages"],
  ["content.manage", "Manage content types, entries, and categories"],
  ["navigation.manage", "Edit menus"],
  ["theme.manage", "Edit and publish the theme"],
  ["media.manage", "Upload and edit media"],
  ["seo.manage", "Edit website SEO defaults"],
  ["enquiries.manage", "Read and update enquiries"],
  ["customers.manage", "Manage customers"],
] as const;

export type PermissionKey = (typeof PERMISSIONS)[number][0];

export const ROLE_PERMISSIONS: Record<string, PermissionKey[]> = {
  owner: PERMISSIONS.map(([key]) => key),
  editor: [
    "site.read",
    "pages.manage",
    "content.manage",
    "navigation.manage",
    "media.manage",
    "seo.manage",
    "enquiries.manage",
    "customers.manage",
  ],
  viewer: ["site.read"],
};
