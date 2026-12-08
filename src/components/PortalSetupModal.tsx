import React, { useRef, useState } from 'react';
import {
  Building2,
  Image as ImageIcon,
  Minus,
  Palette,
  Plus,
  RotateCcw,
  Shield,
  Trash2,
  Upload,
} from 'lucide-react';
import type { AppRole, AppUser, PortalSetupSettings, PortalThemeId } from '../types';
import {
  DEFAULT_PORTAL_SETUP,
  PORTAL_BACKGROUNDS,
  PORTAL_THEMES,
  resizeLogoFileToDataUrl,
} from '../utils/portalSetup';
import { UserRoleSetupPanel } from './UserRoleSetupPanel';
import { Modal } from './ui/Primitives';

interface PortalSetupModalProps {
  open: boolean;
  onClose: () => void;
  setup: PortalSetupSettings;
  onSaveSetup: (next: PortalSetupSettings) => void;
  roles: AppRole[];
  users: AppUser[];
  onUpsertRole: (role: AppRole) => void;
  onDeleteRole: (roleId: string) => void;
  onUpsertUser: (user: AppUser) => void;
  onDeleteUser: (userId: string) => void;
}

export const PortalSetupModal: React.FC<PortalSetupModalProps> = ({
  open,
  onClose,
  setup,
  onSaveSetup,
  roles,
  users,
  onUpsertRole,
  onDeleteRole,
  onUpsertUser,
  onDeleteUser,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const faviconRef = useRef<HTMLInputElement>(null);
  const bgFileRef = useRef<HTMLInputElement>(null);
  const [uploadErr, setUploadErr] = useState('');
  const [setupTab, setSetupTab] = useState<'appearance' | 'rbac'>('appearance');

  const updateField = <K extends keyof PortalSetupSettings>(
    key: K,
    value: PortalSetupSettings[K]
  ) => {
    onSaveSetup({ ...setup, [key]: value });
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadErr('');
    if (!file.type.startsWith('image/')) {
      setUploadErr('Please select a valid image file (PNG, JPG, SVG, WebP).');
      return;
    }
    try {
      const dataUrl = await resizeLogoFileToDataUrl(file, 220);
      updateField('logoDataUrl', dataUrl);
    } catch {
      setUploadErr('Logo image upload karne mein error aaya.');
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  const handleFaviconUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadErr('');
    if (!file.type.startsWith('image/') && !file.name.toLowerCase().endsWith('.ico')) {
      setUploadErr('Please select a valid favicon image (.png, .ico, .svg, .jpg).');
      return;
    }
    try {
      const dataUrl = await resizeLogoFileToDataUrl(file, 64);
      updateField('faviconDataUrl', dataUrl);
    } catch {
      setUploadErr('Favicon upload karne mein error aaya.');
    }
    if (faviconRef.current) faviconRef.current.value = '';
  };

  const handleBackgroundUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadErr('');
    if (!file.type.startsWith('image/')) {
      setUploadErr('Please select a valid image file for background.');
      return;
    }
    try {
      const dataUrl = await resizeLogoFileToDataUrl(file, 1440);
      onSaveSetup({
        ...setup,
        backgroundId: 'custom',
        backgroundCustomUrl: dataUrl,
      });
    } catch {
      setUploadErr('Background image upload karne mein error aaya.');
    }
    if (bgFileRef.current) bgFileRef.current.value = '';
  };

  const activeTheme =
    setup.themeId === 'custom'
      ? { id: 'custom' as PortalThemeId, name: '11. Custom Color', swatch: setup.customThemeColor || '#ea580c' }
      : PORTAL_THEMES.find((t) => t.id === setup.themeId) ?? PORTAL_THEMES[0];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Portal Setup & Admin Console"
      subtitle="Appearance, Logo, Themes & Super Admin User/Role Access Control"
      maxWidth="max-w-3xl"
    >
      <div className="space-y-4">
        {/* Top Setup Tab Switcher */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          <button
            type="button"
            onClick={() => setSetupTab('appearance')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
              setupTab === 'appearance'
                ? 'bg-orange-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            Appearance &amp; Theme
          </button>
          <button
            type="button"
            onClick={() => setSetupTab('rbac')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
              setupTab === 'rbac'
                ? 'bg-orange-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            User &amp; Role Management ({users.length} Users • {roles.length} Roles)
          </button>
        </div>

        {setupTab === 'rbac' ? (
          <div className="space-y-4">
            <UserRoleSetupPanel
              roles={roles}
              users={users}
              onUpsertRole={onUpsertRole}
              onDeleteRole={onDeleteRole}
              onUpsertUser={onUpsertUser}
              onDeleteUser={onDeleteUser}
            />
            <div className="flex items-center justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 rounded-xl text-sm font-semibold bg-orange-600 hover:bg-orange-700 text-white"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
        {/* Logo Upload & Preview */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold text-slate-800">Portal Logo</h4>
              <p className="text-[11px] text-slate-500">
                Upload custom Gram Sabha / Panchayat logo (click on logo goes to Home)
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold"
              >
                <Upload className="w-3.5 h-3.5" />
                {setup.logoDataUrl ? 'Change Logo' : 'Upload Logo'}
              </button>
              {setup.logoDataUrl && (
                <button
                  type="button"
                  onClick={() => updateField('logoDataUrl', '')}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                  title="Remove custom logo"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleLogoUpload(e)}
              className="hidden"
            />
          </div>

          <div className="flex items-center gap-4 bg-white border border-slate-200 rounded-xl p-3">
            <div className="flex items-center justify-center rounded-xl bg-slate-100 p-2 min-w-[68px] min-h-[56px]">
              {setup.logoDataUrl ? (
                <img
                  src={setup.logoDataUrl}
                  alt="Portal Logo Preview"
                  style={{ height: `${setup.logoSize}px`, width: `${setup.logoSize}px` }}
                  className="object-contain rounded-lg"
                />
              ) : (
                <div
                  style={{ height: `${setup.logoSize}px`, width: `${setup.logoSize}px` }}
                  className="rounded-xl bg-orange-600 text-white flex items-center justify-center"
                >
                  <Building2
                    style={{
                      width: `${Math.round(setup.logoSize * 0.55)}px`,
                      height: `${Math.round(setup.logoSize * 0.55)}px`,
                    }}
                  />
                </div>
              )}
            </div>

            <div className="flex-1 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                <span>Logo Size</span>
                <span className="font-mono text-orange-700">{setup.logoSize}px</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => updateField('logoSize', Math.max(24, setup.logoSize - 2))}
                  className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100"
                  aria-label="Decrease logo size"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <input
                  type="range"
                  min={24}
                  max={64}
                  step={2}
                  value={setup.logoSize}
                  onChange={(e) => updateField('logoSize', Number(e.target.value))}
                  className="flex-1 accent-orange-600"
                />
                <button
                  type="button"
                  onClick={() => updateField('logoSize', Math.min(64, setup.logoSize + 2))}
                  className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100"
                  aria-label="Increase logo size"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {uploadErr && <p className="text-xs text-rose-600 font-semibold">{uploadErr}</p>}
        </div>

        {/* Portal Favicon Upload */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0">
              {setup.faviconDataUrl ? (
                <img
                  src={setup.faviconDataUrl}
                  alt="Portal Favicon"
                  className="w-6 h-6 object-contain"
                />
              ) : (
                <Building2 className="w-5 h-5 text-slate-400" />
              )}
            </div>
            <div className="min-w-0">
              <h4 className="text-xs font-bold text-slate-800">Portal Favicon (Browser Tab Icon)</h4>
              <p className="text-[11px] text-slate-500 truncate">
                Upload `.png`, `.ico`, ya `.svg` icon shown on browser tab
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => faviconRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold"
            >
              <Upload className="w-3.5 h-3.5 text-orange-600" />
              {setup.faviconDataUrl ? 'Change' : 'Upload Favicon'}
            </button>
            {setup.faviconDataUrl && (
              <button
                type="button"
                onClick={() => updateField('faviconDataUrl', '')}
                className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                title="Remove favicon"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
          <input
            ref={faviconRef}
            type="file"
            accept="image/*,.ico"
            onChange={(e) => void handleFaviconUpload(e)}
            className="hidden"
          />
        </div>

        {/* Menu Icon Size & Portal Font Size */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700">
              <span>Menu Icon Size</span>
              <span className="font-mono text-orange-700">{setup.menuIconSize}px</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => updateField('menuIconSize', Math.max(13, setup.menuIconSize - 1))}
                className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100"
                aria-label="Decrease menu icon size"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <input
                type="range"
                min={13}
                max={26}
                step={1}
                value={setup.menuIconSize}
                onChange={(e) => updateField('menuIconSize', Number(e.target.value))}
                className="flex-1 accent-orange-600"
              />
              <button
                type="button"
                onClick={() => updateField('menuIconSize', Math.min(26, setup.menuIconSize + 1))}
                className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100"
                aria-label="Increase menu icon size"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700">
              <span>Portal Font Size</span>
              <span className="font-mono text-orange-700">{setup.fontSize}px</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => updateField('fontSize', Math.max(11, setup.fontSize - 1))}
                className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100"
                aria-label="Decrease font size"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <input
                type="range"
                min={11}
                max={18}
                step={1}
                value={setup.fontSize}
                onChange={(e) => updateField('fontSize', Number(e.target.value))}
                className="flex-1 accent-orange-600"
              />
              <button
                type="button"
                onClick={() => updateField('fontSize', Math.min(18, setup.fontSize + 1))}
                className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100"
                aria-label="Increase font size"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Preset Themes Dropdown (10 Presets + Custom Color) */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="portal-theme-select"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800"
            >
              <Palette className="w-3.5 h-3.5 text-orange-600" />
              Portal Preset Theme (10 Presets + Custom Color)
            </label>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
              <span
                className="w-3.5 h-3.5 rounded-full border border-white shadow-xs"
                style={{ backgroundColor: activeTheme.swatch }}
              />
              {activeTheme.name}
            </span>
          </div>

          <select
            id="portal-theme-select"
            value={setup.themeId}
            onChange={(e) => updateField('themeId', e.target.value as PortalThemeId)}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-800 focus:ring-2 focus:ring-orange-500 outline-none"
          >
            {PORTAL_THEMES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
            <option value="custom">11. Custom Color (Pick Your Own)</option>
          </select>

          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {PORTAL_THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => updateField('themeId', t.id)}
                title={t.name}
                className={`w-6 h-6 rounded-full border-2 transition-transform ${
                  setup.themeId === t.id
                    ? 'border-slate-900 scale-110 shadow-xs'
                    : 'border-white hover:scale-105'
                }`}
                style={{ backgroundColor: t.swatch }}
              />
            ))}
            <label
              title="Pick Custom Color"
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-bold cursor-pointer ${
                setup.themeId === 'custom'
                  ? 'border-slate-900 bg-white text-slate-900'
                  : 'border-slate-300 bg-white text-slate-600'
              }`}
            >
              <input
                type="color"
                value={setup.customThemeColor || '#ea580c'}
                onChange={(e) =>
                  onSaveSetup({
                    ...setup,
                    themeId: 'custom',
                    customThemeColor: e.target.value,
                  })
                }
                className="w-4 h-4 border-0 p-0 bg-transparent cursor-pointer"
              />
              Custom
            </label>
          </div>

          {setup.themeId === 'custom' && (
            <div className="flex items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-3 py-2">
              <span className="text-xs font-semibold text-slate-700">
                Selected Custom Theme Color:
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={setup.customThemeColor || '#ea580c'}
                  onChange={(e) => updateField('customThemeColor', e.target.value)}
                  className="w-8 h-8 rounded border border-slate-200 cursor-pointer"
                />
                <span className="font-mono text-xs font-bold text-slate-700 uppercase">
                  {setup.customThemeColor || '#ea580c'}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Page Background Image (Gmail-matched Presets + Custom Upload) */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <ImageIcon className="w-3.5 h-3.5 text-orange-600" />
              Page Background Image (Gmail-style + Custom Upload)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => bgFileRef.current?.click()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-xs font-semibold text-slate-700"
              >
                <Upload className="w-3 h-3 text-orange-600" /> Upload Image
              </button>
              {setup.backgroundCustomUrl && (
                <button
                  type="button"
                  onClick={() =>
                    onSaveSetup({
                      ...setup,
                      backgroundId:
                        setup.backgroundId === 'custom' ? 'none' : setup.backgroundId,
                      backgroundCustomUrl: '',
                    })
                  }
                  className="p-1 rounded-lg text-slate-400 hover:text-rose-600"
                  title="Remove custom background"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <input
              ref={bgFileRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleBackgroundUpload(e)}
              className="hidden"
            />
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {PORTAL_BACKGROUNDS.map((bg) => {
              const active = (setup.backgroundId || 'none') === bg.id;
              return (
                <button
                  key={bg.id}
                  type="button"
                  onClick={() => updateField('backgroundId', bg.id)}
                  title={bg.name}
                  className={`group rounded-xl overflow-hidden border-2 text-left transition-all ${
                    active
                      ? 'border-orange-600 ring-2 ring-orange-200'
                      : 'border-slate-200 hover:border-slate-400'
                  }`}
                >
                  <div
                    className="h-10 w-full"
                    style={{
                      background: bg.previewCss,
                    }}
                  />
                  <div className="px-1.5 py-1 bg-white text-[10px] font-semibold text-slate-700 truncate">
                    {bg.name}
                  </div>
                </button>
              );
            })}
            {setup.backgroundCustomUrl && (
              <button
                type="button"
                onClick={() => updateField('backgroundId', 'custom')}
                title="Custom Uploaded Background"
                className={`rounded-xl overflow-hidden border-2 text-left transition-all ${
                  setup.backgroundId === 'custom'
                    ? 'border-orange-600 ring-2 ring-orange-200'
                    : 'border-slate-200 hover:border-slate-400'
                }`}
              >
                <div
                  className="h-10 w-full bg-cover bg-center"
                  style={{ backgroundImage: `url("${setup.backgroundCustomUrl}")` }}
                />
                <div className="px-1.5 py-1 bg-white text-[10px] font-semibold text-slate-700 truncate">
                  Custom
                </div>
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => onSaveSetup({ ...DEFAULT_PORTAL_SETUP })}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset Defaults
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl text-sm font-semibold bg-orange-600 hover:bg-orange-700 text-white"
          >
            Done
          </button>
        </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
