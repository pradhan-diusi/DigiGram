import type { ActiveTab, AppRole, AppUser, PermissionKey } from '../types';

export const SUPER_ADMIN_ROLE_ID = 'role_super_admin';
export const SUPER_ADMIN_USER_ID = 'user_super_admin';
export const AUTH_SESSION_KEY = 'digigram_auth_session_v1';

export interface PermissionMeta {
  key: PermissionKey;
  label: string;
  description: string;
}

export interface PermissionGroup {
  group: string;
  items: PermissionMeta[];
}

export const PERMISSION_GROUPS: PermissionGroup[] = [
  {
    group: 'Home & Analytics',
    items: [
      {
        key: 'dashboard.view',
        label: 'View Home Analytics Dashboard',
        description: 'View KPIs, charts, scheme completion ratios and project overview',
      },
    ],
  },
  {
    group: 'Work Plan (Finance Commission & VB-GRAM-G)',
    items: [
      {
        key: 'workplan.view',
        label: 'View Work Plan',
        description: 'Browse year-wise Finance Commission & VB-GRAM-G work plans',
      },
      {
        key: 'workplan.manage',
        label: 'Upload / Manage Work Plan',
        description: 'Import Excel/CSV templates and edit work plan entries',
      },
    ],
  },
  {
    group: 'Projects & Daily Site Execution',
    items: [
      {
        key: 'projects.view',
        label: 'View Projects & Progress',
        description: 'Open Projects list and inspect project details',
      },
      {
        key: 'projects.create',
        label: 'Start & Edit Projects',
        description: 'Start new projects, update progress, status and team assignments',
      },
      {
        key: 'projects.attendance',
        label: 'Daily Attendance & Site Diary',
        description: 'Mark worker haziri attendance and add daily site logs',
      },
      {
        key: 'projects.expenses',
        label: 'Add & Edit Expenses / Bills',
        description: 'Record Material, Khacchar Dhulai, Transport & other bills',
      },
    ],
  },
  {
    group: 'Assets Management & Register',
    items: [
      {
        key: 'assets.view',
        label: 'View Assets Register',
        description: 'Browse Immovable, Movable & Panchayat Land assets register',
      },
      {
        key: 'assets.manage',
        label: 'Register & Edit Assets',
        description: 'Register new assets, capture GPS/photos and update status',
      },
    ],
  },
  {
    group: 'Workers, Vendors & Payments',
    items: [
      {
        key: 'workers.view',
        label: 'View Workers & Vendors Master',
        description: 'View worker profiles, vendor list and ledger history',
      },
      {
        key: 'workers.manage',
        label: 'Add & Edit Workers / Vendors',
        description: 'Create or update worker wage rates and vendor details',
      },
      {
        key: 'payments.view',
        label: 'View Payments & Dues',
        description: 'Check pending wages (Baaki) and vendor bill dues',
      },
      {
        key: 'payments.manage',
        label: 'Make Wage & Vendor Payouts',
        description: 'Record worker wage payments and settle vendor bills',
      },
    ],
  },
  {
    group: 'Reports & Destructive Actions',
    items: [
      {
        key: 'reports.view',
        label: 'Reports & Export Backup',
        description: 'Download Excel reports and JSON backups',
      },
      {
        key: 'records.delete',
        label: 'Delete Records (With PIN)',
        description: 'Allow deleting projects, work plans, workers, expenses or resetting data',
      },
    ],
  },
];

export const ALL_PERMISSIONS: PermissionKey[] = PERMISSION_GROUPS.flatMap((g) =>
  g.items.map((i) => i.key)
);

export const TAB_PERMISSION_MAP: Record<ActiveTab, PermissionKey> = {
  dashboard: 'dashboard.view',
  workplan: 'workplan.view',
  projects: 'projects.view',
  assets: 'assets.view',
  workers: 'workers.view',
  payments: 'payments.view',
  reports: 'reports.view',
};

export const DEFAULT_ROLES: AppRole[] = [
  {
    id: SUPER_ADMIN_ROLE_ID,
    name: 'Super Admin',
    description: 'Full access to all modules, Setup, Appearance, Role & User Management',
    isSystem: true,
    permissions: [...ALL_PERMISSIONS],
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'role_supervisor',
    name: 'Site Supervisor / Mate',
    description: 'Manage daily attendance, site logs, and site expenses',
    permissions: [
      'dashboard.view',
      'projects.view',
      'projects.attendance',
      'projects.expenses',
      'assets.view',
      'assets.manage',
      'workers.view',
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'role_accountant',
    name: 'Accountant / Gram Sachiv',
    description: 'Manage Work Plans, Projects, Bills, Payouts and Reports',
    permissions: [
      'dashboard.view',
      'workplan.view',
      'workplan.manage',
      'projects.view',
      'projects.create',
      'projects.expenses',
      'assets.view',
      'assets.manage',
      'workers.view',
      'workers.manage',
      'payments.view',
      'payments.manage',
      'reports.view',
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'role_viewer',
    name: 'Viewer (Read Only)',
    description: 'Read-only access to dashboards, work plans and reports',
    permissions: [
      'dashboard.view',
      'workplan.view',
      'projects.view',
      'assets.view',
      'workers.view',
      'payments.view',
      'reports.view',
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

export const DEFAULT_SUPER_ADMIN_USER: AppUser = {
  id: SUPER_ADMIN_USER_ID,
  username: 'pradeep.negi',
  fullName: 'Pradeep Negi',
  password: 'India@2026',
  roleId: SUPER_ADMIN_ROLE_ID,
  isSuperAdmin: true,
  isActive: true,
  createdAt: '2026-01-01T00:00:00.000Z',
};

/**
 * Ensures built-in Super Admin role and pradeep.negi profile are always present and valid.
 */
export function normalizeRolesAndUsers(
  rawRoles?: AppRole[],
  rawUsers?: AppUser[]
): { roles: AppRole[]; users: AppUser[] } {
  const validPermSet = new Set<string>(ALL_PERMISSIONS);
  const inputRoles = Array.isArray(rawRoles) && rawRoles.length > 0 ? rawRoles : DEFAULT_ROLES;

  const rolesMap = new Map<string, AppRole>();
  for (const r of inputRoles) {
    if (!r || !r.id) continue;
    rolesMap.set(r.id, {
      ...r,
      permissions:
        r.id === SUPER_ADMIN_ROLE_ID
          ? [...ALL_PERMISSIONS]
          : (Array.isArray(r.permissions) ? r.permissions : []).filter((p): p is PermissionKey =>
              validPermSet.has(p)
            ),
    });
  }

  if (!rolesMap.has(SUPER_ADMIN_ROLE_ID)) {
    rolesMap.set(SUPER_ADMIN_ROLE_ID, DEFAULT_ROLES[0]);
  }

  const inputUsers = Array.isArray(rawUsers) ? rawUsers : [];
  const usersMap = new Map<string, AppUser>();
  for (const u of inputUsers) {
    if (!u || !u.id || !u.username) continue;
    usersMap.set(u.id, {
      ...u,
      username: u.username.trim(),
      isActive: u.isActive !== false,
    });
  }

  const existingSuper =
    usersMap.get(SUPER_ADMIN_USER_ID) ??
    Array.from(usersMap.values()).find(
      (u) => u.username.trim().toLowerCase() === 'pradeep.negi'
    );

  if (!existingSuper) {
    usersMap.set(SUPER_ADMIN_USER_ID, { ...DEFAULT_SUPER_ADMIN_USER });
  } else {
    usersMap.set(existingSuper.id, {
      ...existingSuper,
      roleId: SUPER_ADMIN_ROLE_ID,
      isSuperAdmin: true,
      isActive: true,
    });
  }

  return {
    roles: Array.from(rolesMap.values()),
    users: Array.from(usersMap.values()),
  };
}

export function isUserSuperAdmin(user: AppUser | null | undefined): boolean {
  if (!user) return false;
  return Boolean(user.isSuperAdmin || user.roleId === SUPER_ADMIN_ROLE_ID);
}

export function hasPermission(
  user: AppUser | null | undefined,
  role: AppRole | null | undefined,
  perm: PermissionKey
): boolean {
  if (!user || !user.isActive) return false;
  if (isUserSuperAdmin(user)) return true;
  if (!role) return false;
  return role.permissions.includes(perm);
}

export function authenticateUser(
  usernameInput: string,
  passwordInput: string,
  users: AppUser[],
  roles: AppRole[]
): { ok: true; user: AppUser; role: AppRole } | { ok: false; error: string } {
  const cleanUser = usernameInput.trim().toLowerCase();
  if (!cleanUser) {
    return { ok: false, error: 'Please enter your username.' };
  }
  if (!passwordInput) {
    return { ok: false, error: 'Please enter your password.' };
  }

  const found = users.find((u) => u.username.trim().toLowerCase() === cleanUser);
  if (!found || found.password !== passwordInput) {
    return { ok: false, error: 'Wrong username or password. Try again.' };
  }
  if (!found.isActive) {
    return {
      ok: false,
      error: 'This user account is inactive. Please contact Super Admin.',
    };
  }

  const role =
    roles.find((r) => r.id === found.roleId) ??
    roles.find((r) => r.id === SUPER_ADMIN_ROLE_ID) ??
    DEFAULT_ROLES[0];

  return { ok: true, user: found, role };
}
