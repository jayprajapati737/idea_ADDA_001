export const ROLES = {
  USER: 'USER',
  MODERATOR: 'MODERATOR',
  FINANCE_ADMIN: 'FINANCE_ADMIN',
  SUPER_ADMIN: 'SUPER_ADMIN',
  OWNER: 'OWNER',
} as const;

export type RoleCode = (typeof ROLES)[keyof typeof ROLES];

export const ADMIN_ROLES: RoleCode[] = [
  ROLES.MODERATOR,
  ROLES.FINANCE_ADMIN,
  ROLES.SUPER_ADMIN,
  ROLES.OWNER,
];

export const PERMISSIONS = {
  USERS_READ: 'users:read',
  USERS_MANAGE: 'users:manage',
  IDEAS_MODERATE: 'ideas:moderate',
  CATEGORIES_MANAGE: 'categories:manage',
  FINANCE_READ: 'finance:read',
  PAYOUTS_MANAGE: 'payouts:manage',
  REFUNDS_MANAGE: 'refunds:manage',
  COMMISSION_MANAGE: 'commission:manage',
  EMPLOYEES_MANAGE: 'employees:manage',
  SETTINGS_MANAGE: 'settings:manage',
  AUDIT_READ: 'audit:read',
  REPORTS_READ: 'reports:read',
} as const;

export type PermissionCode = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const IDEA_STATUS = {
  DRAFT: 'DRAFT',
  PENDING_REVIEW: 'PENDING_REVIEW',
  PUBLISHED: 'PUBLISHED',
  REJECTED: 'REJECTED',
  SUSPENDED: 'SUSPENDED',
  ARCHIVED: 'ARCHIVED',
} as const;

export type IdeaStatus = (typeof IDEA_STATUS)[keyof typeof IDEA_STATUS];

export const LICENSE_TYPES = {
  NON_EXCLUSIVE: 'NON_EXCLUSIVE',
  EXCLUSIVE: 'EXCLUSIVE',
  LIMITED: 'LIMITED',
  CUSTOM: 'CUSTOM',
} as const;

export type LicenseType = (typeof LICENSE_TYPES)[keyof typeof LICENSE_TYPES];

export const ALLOWED_MATERIAL_MIME_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
  'text/markdown',
  'text/x-markdown',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/zip',
  'application/x-zip',
  'application/x-zip-compressed',
  'multipart/x-zip',
  'application/octet-stream',
]);

export const ALLOWED_MATERIAL_EXTENSIONS = new Set([
  '.pdf',
  '.doc',
  '.docx',
  '.ppt',
  '.pptx',
  '.xls',
  '.xlsx',
  '.txt',
  '.md',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.zip',
]);

export const ALLOWED_COVER_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export const MAX_MATERIAL_FILE_BYTES = 25 * 1024 * 1024; // 25 MB per file
export const MAX_COVER_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB cover image
export const MAX_FILES_PER_IDEA = 15;
