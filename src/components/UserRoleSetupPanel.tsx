import React, { useState } from 'react';
import {
  Check,
  Edit3,
  Eye,
  EyeOff,
  Lock,
  Plus,
  Shield,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  UserX,
} from 'lucide-react';
import type { AppRole, AppUser, PermissionKey } from '../types';
import { generateId } from '../utils/format';
import {
  ALL_PERMISSIONS,
  PERMISSION_GROUPS,
  SUPER_ADMIN_ROLE_ID,
  SUPER_ADMIN_USER_ID,
} from '../utils/rbac';
import { Badge } from './ui/Primitives';

interface UserRoleSetupPanelProps {
  roles: AppRole[];
  users: AppUser[];
  onUpsertRole: (role: AppRole) => void;
  onDeleteRole: (roleId: string) => void;
  onUpsertUser: (user: AppUser) => void;
  onDeleteUser: (userId: string) => void;
}

export const UserRoleSetupPanel: React.FC<UserRoleSetupPanelProps> = ({
  roles,
  users,
  onUpsertRole,
  onDeleteRole,
  onUpsertUser,
  onDeleteUser,
}) => {
  const [subTab, setSubTab] = useState<'roles' | 'users'>('roles');

  // Role Editor State
  const [selectedRoleId, setSelectedRoleId] = useState<string>(
    roles[1]?.id ?? roles[0]?.id ?? SUPER_ADMIN_ROLE_ID
  );
  const [creatingRole, setCreatingRole] = useState(false);
  const [roleName, setRoleName] = useState('');
  const [roleDesc, setRoleDesc] = useState('');
  const [rolePerms, setRolePerms] = useState<PermissionKey[]>([]);
  const [roleFeedback, setRoleFeedback] = useState<string | null>(null);

  // Initialize editor when picking a role
  const loadRoleIntoEditor = (role: AppRole) => {
    setCreatingRole(false);
    setSelectedRoleId(role.id);
    setRoleName(role.name);
    setRoleDesc(role.description ?? '');
    setRolePerms([...role.permissions]);
    setRoleFeedback(null);
  };

  // Sync initial selection if nothing loaded yet
  const activeRoleObj = roles.find((r) => r.id === selectedRoleId) ?? roles[0];
  const [editorInitializedFor, setEditorInitializedFor] = useState<string | null>(null);
  if (!creatingRole && activeRoleObj && editorInitializedFor !== activeRoleObj.id) {
    setEditorInitializedFor(activeRoleObj.id);
    setRoleName(activeRoleObj.name);
    setRoleDesc(activeRoleObj.description ?? '');
    setRolePerms([...activeRoleObj.permissions]);
  }

  const startNewRole = () => {
    setCreatingRole(true);
    setRoleName('');
    setRoleDesc('');
    setRolePerms(['dashboard.view']);
    setRoleFeedback(null);
  };

  const togglePerm = (perm: PermissionKey) => {
    if (!creatingRole && activeRoleObj?.id === SUPER_ADMIN_ROLE_ID) return;
    setRolePerms((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const handleSaveRole = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = roleName.trim();
    if (!cleanName) {
      setRoleFeedback('Role name required.');
      return;
    }
    const isSuper = !creatingRole && activeRoleObj?.id === SUPER_ADMIN_ROLE_ID;
    const saved: AppRole = {
      id: creatingRole ? generateId('role') : activeRoleObj.id,
      name: isSuper ? 'Super Admin' : cleanName,
      description: roleDesc.trim(),
      isSystem: isSuper ? true : activeRoleObj?.isSystem,
      permissions: isSuper ? [...ALL_PERMISSIONS] : rolePerms,
      createdAt: creatingRole
        ? new Date().toISOString()
        : activeRoleObj?.createdAt ?? new Date().toISOString(),
    };
    onUpsertRole(saved);
    setCreatingRole(false);
    setSelectedRoleId(saved.id);
    setEditorInitializedFor(saved.id);
    setRoleFeedback(`Role "${saved.name}" saved.`);
  };

  const handleDeleteCurrentRole = () => {
    if (!activeRoleObj || activeRoleObj.id === SUPER_ADMIN_ROLE_ID) return;
    onDeleteRole(activeRoleObj.id);
    const next = roles.find((r) => r.id !== activeRoleObj.id) ?? roles[0];
    if (next) loadRoleIntoEditor(next);
    setRoleFeedback('Role deleted. Assigned users were moved to fallback role.');
  };

  // User Editor State
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [userRoleId, setUserRoleId] = useState<string>(
    roles.find((r) => r.id !== SUPER_ADMIN_ROLE_ID)?.id ?? SUPER_ADMIN_ROLE_ID
  );
  const [isActive, setIsActive] = useState(true);
  const [userFeedback, setUserFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(
    null
  );

  const resetUserForm = () => {
    setEditingUserId(null);
    setFullName('');
    setUsername('');
    setPassword('');
    setShowPwd(false);
    setUserRoleId(roles.find((r) => r.id !== SUPER_ADMIN_ROLE_ID)?.id ?? SUPER_ADMIN_ROLE_ID);
    setIsActive(true);
  };

  const startEditUser = (u: AppUser) => {
    setEditingUserId(u.id);
    setFullName(u.fullName);
    setUsername(u.username);
    setPassword(u.password);
    setUserRoleId(u.roleId);
    setIsActive(u.isActive);
    setUserFeedback(null);
  };

  const handleSaveUser = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUsername = username.trim();
    const cleanName = fullName.trim() || cleanUsername;
    if (!cleanUsername) {
      setUserFeedback({ type: 'err', msg: 'Username is required.' });
      return;
    }
    if (!password) {
      setUserFeedback({ type: 'err', msg: 'Password is required.' });
      return;
    }

    const dup = users.find(
      (u) =>
        u.id !== editingUserId &&
        u.username.trim().toLowerCase() === cleanUsername.toLowerCase()
    );
    if (dup) {
      setUserFeedback({ type: 'err', msg: `Username "${cleanUsername}" already exists.` });
      return;
    }

    const existing = editingUserId ? users.find((u) => u.id === editingUserId) : undefined;
    const isSuper = Boolean(existing?.isSuperAdmin || existing?.id === SUPER_ADMIN_USER_ID);

    const saved: AppUser = {
      id: existing ? existing.id : generateId('usr'),
      username: isSuper ? existing?.username ?? 'pradeep.negi' : cleanUsername,
      fullName: cleanName,
      password,
      roleId: isSuper ? SUPER_ADMIN_ROLE_ID : userRoleId,
      isSuperAdmin: isSuper,
      isActive: isSuper ? true : isActive,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    };
    onUpsertUser(saved);
    setUserFeedback({
      type: 'ok',
      msg: existing
        ? `User "${saved.username}" updated.`
        : `User "${saved.username}" created with selected role.`,
    });
    resetUserForm();
  };

  const isLockedSuperRole = !creatingRole && activeRoleObj?.id === SUPER_ADMIN_ROLE_ID;

  return (
    <div className="space-y-4">
      {/* Sub-navigation: Role Setup vs User Setup */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-100 p-1 rounded-xl">
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => setSubTab('roles')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              subTab === 'roles'
                ? 'bg-white text-orange-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            1. Role &amp; Access Setup ({roles.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('users')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              subTab === 'users'
                ? 'bg-white text-orange-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            2. User Accounts ({users.length})
          </button>
        </div>
        <span className="text-[11px] font-medium text-slate-500 pr-2">
          Super Admin Exclusive Control
        </span>
      </div>

      {/* TAB 1: ROLES & TICK PERMISSIONS */}
      {subTab === 'roles' && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          {/* Role List */}
          <div className="md:col-span-4 space-y-2">
            <button
              type="button"
              onClick={startNewRole}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" /> Create New Role
            </button>

            <div className="space-y-1.5 max-h-[360px] overflow-y-auto pr-0.5">
              {roles.map((r) => {
                const isSelected = !creatingRole && activeRoleObj?.id === r.id;
                const userCount = users.filter((u) => u.roleId === r.id).length;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => loadRoleIntoEditor(r)}
                    className={`w-full text-left p-2.5 rounded-xl border transition-colors ${
                      isSelected
                        ? 'border-orange-500 bg-orange-50/70'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 truncate">{r.name}</span>
                      {r.id === SUPER_ADMIN_ROLE_ID && (
                        <Lock className="w-3 h-3 text-orange-600 shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {r.permissions.length} access • {userCount} user(s)
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Role Permission Checkboxes */}
          <form
            onSubmit={handleSaveRole}
            className="md:col-span-8 bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold text-slate-900">
                {creatingRole ? 'New Role Setup' : `Edit Role: ${activeRoleObj?.name}`}
              </h4>
              {!isLockedSuperRole && (
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setRolePerms([...ALL_PERMISSIONS])}
                    className="px-2 py-1 rounded-md bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={() => setRolePerms([])}
                    className="px-2 py-1 rounded-md bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>

            {isLockedSuperRole && (
              <div className="text-[11px] bg-amber-50 border border-amber-200 text-amber-900 rounded-lg px-2.5 py-1.5">
                Super Admin role has full access to all modules including Portal Setup and cannot be restricted.
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Role Name *
                </label>
                <input
                  type="text"
                  value={roleName}
                  onChange={(e) => setRoleName(e.target.value)}
                  disabled={isLockedSuperRole}
                  placeholder="e.g., Field Mate / Data Entry"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Description (Optional)
                </label>
                <input
                  type="text"
                  value={roleDesc}
                  onChange={(e) => setRoleDesc(e.target.value)}
                  placeholder="Short description of access"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                />
              </div>
            </div>

            <div className="space-y-2.5 max-h-[250px] overflow-y-auto pr-1">
              {PERMISSION_GROUPS.map((grp) => (
                <div key={grp.group} className="bg-white border border-slate-200 rounded-lg p-2.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                    {grp.group}
                  </p>
                  <div className="space-y-1.5">
                    {grp.items.map((perm) => {
                      const checked = isLockedSuperRole || rolePerms.includes(perm.key);
                      return (
                        <label
                          key={perm.key}
                          className={`flex items-start gap-2 rounded-lg p-1.5 transition-colors ${
                            isLockedSuperRole
                              ? 'opacity-80 cursor-not-allowed'
                              : 'cursor-pointer hover:bg-orange-50/50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={isLockedSuperRole}
                            onChange={() => togglePerm(perm.key)}
                            className="mt-0.5 h-3.5 w-3.5 rounded accent-orange-600"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-800 leading-tight">
                              {perm.label}
                            </p>
                            <p className="text-[11px] text-slate-500 leading-tight mt-0.5">
                              {perm.description}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {roleFeedback && (
              <p className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                {roleFeedback}
              </p>
            )}

            <div className="flex items-center justify-between pt-1">
              {!creatingRole && !isLockedSuperRole ? (
                <button
                  type="button"
                  onClick={handleDeleteCurrentRole}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete Role
                </button>
              ) : (
                <span />
              )}
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold"
              >
                <Check className="w-3.5 h-3.5" />
                {creatingRole ? 'Create Role' : 'Save Role Permissions'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 2: USER ACCOUNTS ASSIGNED TO ROLES */}
      {subTab === 'users' && (
        <div className="space-y-4">
          {/* Create / Edit User Card */}
          <form
            onSubmit={handleSaveUser}
            className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
                <UserPlus className="w-3.5 h-3.5 text-orange-600" />
                {editingUserId ? 'Edit User Account' : 'Create New User & Assign Role'}
              </h4>
              {editingUserId && (
                <button
                  type="button"
                  onClick={resetUserForm}
                  className="text-[11px] font-semibold text-slate-500 hover:text-slate-800"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g., Suresh Bisht"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Username (User ID) *
                </label>
                <input
                  type="text"
                  value={username}
                  disabled={editingUserId === SUPER_ADMIN_USER_ID}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g., suresh.mate"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 disabled:bg-slate-100"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Password *
                </label>
                <div className="relative">
                  <input
                    type={showPwd ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Set password"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 pr-8 text-xs text-slate-800"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    {showPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Assign Role *
                </label>
                <select
                  value={userRoleId}
                  disabled={editingUserId === SUPER_ADMIN_USER_ID}
                  onChange={(e) => setUserRoleId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 disabled:bg-slate-100"
                >
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.permissions.length} perms)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {userFeedback && (
              <p
                className={`text-xs font-semibold rounded-lg px-2.5 py-1.5 border ${
                  userFeedback.type === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-rose-50 border-rose-200 text-rose-700'
                }`}
              >
                {userFeedback.msg}
              </p>
            )}

            <div className="flex items-center justify-between">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={editingUserId === SUPER_ADMIN_USER_ID ? true : isActive}
                  disabled={editingUserId === SUPER_ADMIN_USER_ID}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-orange-600"
                />
                Account Active (Can sign in)
              </label>

              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold"
              >
                <Check className="w-3.5 h-3.5" />
                {editingUserId ? 'Update User' : 'Create User'}
              </button>
            </div>
          </form>

          {/* Users List */}
          <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
            {users.map((u) => {
              const role = roles.find((r) => r.id === u.roleId);
              const isSuper = Boolean(u.isSuperAdmin || u.id === SUPER_ADMIN_USER_ID);

              return (
                <div
                  key={u.id}
                  className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-slate-900">{u.fullName}</span>
                      <span className="text-[11px] font-mono text-slate-500">@{u.username}</span>
                      <Badge tone={isSuper ? 'indigo' : 'sky'}>
                        {role?.name ?? 'Unassigned'}
                      </Badge>
                      <Badge tone={u.isActive ? 'emerald' : 'rose'}>
                        {u.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {!isSuper && (
                      <select
                        value={u.roleId}
                        onChange={(e) => onUpsertUser({ ...u, roleId: e.target.value })}
                        title="Quick switch role"
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700"
                      >
                        {roles.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                    )}

                    <button
                      type="button"
                      onClick={() => startEditUser(u)}
                      title="Edit user / change password"
                      className="p-1.5 rounded-lg text-slate-500 hover:text-orange-700 hover:bg-orange-50"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>

                    {!isSuper && (
                      <>
                        <button
                          type="button"
                          onClick={() => onUpsertUser({ ...u, isActive: !u.isActive })}
                          title={u.isActive ? 'Disable user' : 'Activate user'}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-amber-700 hover:bg-amber-50"
                        >
                          {u.isActive ? (
                            <UserX className="w-3.5 h-3.5" />
                          ) : (
                            <UserCheck className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteUser(u.id)}
                          title="Delete user"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
