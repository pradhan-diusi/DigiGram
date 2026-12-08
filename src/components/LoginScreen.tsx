import React, { useState } from 'react';
import {
  AlertCircle,
  Building2,
  Cloud,
  CloudOff,
  Eye,
  EyeOff,
  Lock,
  RefreshCw,
  ShieldCheck,
  User,
} from 'lucide-react';
import type { SyncInfo } from '../store/useDigiGramStore';
import type { PortalSetupSettings } from '../types';
import { resolveBackgroundUrl } from '../utils/portalSetup';

interface LoginScreenProps {
  portalSetup: PortalSetupSettings;
  syncInfo: SyncInfo;
  onSyncNow: () => void;
  onLogin: (username: string, password: string) => string | null;
}

/**
 * Gmail-inspired two-column Sign In screen using the active Setup theme, background, and uploaded logo.
 */
export const LoginScreen: React.FC<LoginScreenProps> = ({
  portalSetup,
  syncInfo,
  onSyncNow,
  onLogin,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const bgUrl = resolveBackgroundUrl(portalSetup);
  const logoPx = Math.min(84, Math.max(48, portalSetup.logoSize || 52));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const err = onLogin(username, password);
    setError(err);
  };

  return (
    <div
      className={`min-h-screen w-full flex flex-col items-center justify-center px-4 py-8 relative overflow-hidden ${
        bgUrl ? 'bg-cover bg-center bg-no-repeat' : 'bg-[#1e1f20]'
      }`}
      style={bgUrl ? { backgroundImage: `url("${bgUrl}")` } : undefined}
    >
      {/* Subtle Backdrop Scrim & Theme Accent Glow */}
      <div
        className={`absolute inset-0 pointer-events-none ${
          bgUrl ? 'bg-slate-950/60 backdrop-blur-[2px]' : 'bg-gradient-to-br from-orange-950/35 via-transparent to-orange-900/20'
        }`}
      />

      <div className="relative z-10 w-full max-w-[900px]">
        {/* Main Gmail-Style Rounded Card */}
        <div className="bg-[#0e0e11]/95 text-slate-100 rounded-[28px] border border-white/10 shadow-2xl overflow-hidden">
          {/* Thin Top Accent Bar in Active Setup Theme */}
          <div className="h-1.5 w-full bg-gradient-to-r from-orange-500 via-orange-600 to-orange-400" />

          <div className="p-7 sm:p-11 grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-10 items-start">
            {/* Left Column: Uploaded Logo + "Sign in" + Subtitle */}
            <div className="md:col-span-5 flex flex-col justify-between space-y-6">
              <div>
                {portalSetup.logoDataUrl ? (
                  <img
                    src={portalSetup.logoDataUrl}
                    alt="Portal Logo"
                    style={{ height: `${logoPx}px`, width: `${logoPx}px` }}
                    className="object-contain rounded-2xl bg-white/5 p-1 border border-white/10"
                  />
                ) : (
                  <div
                    style={{ height: `${logoPx}px`, width: `${logoPx}px` }}
                    className="rounded-2xl bg-orange-600 text-white flex items-center justify-center shadow-md shadow-orange-600/30"
                  >
                    <Building2
                      style={{
                        width: `${Math.round(logoPx * 0.56)}px`,
                        height: `${Math.round(logoPx * 0.56)}px`,
                      }}
                    />
                  </div>
                )}

                <h1 className="text-3xl sm:text-[34px] font-normal tracking-tight text-white mt-6 leading-tight">
                  Sign in
                </h1>
                <p className="text-sm text-slate-300 mt-2.5 leading-relaxed">
                  to continue to <span className="font-semibold text-orange-400">DigiGram CRM</span>
                </p>
              </div>

              <div className="pt-2 flex items-center gap-2 text-xs text-slate-400">
                <button
                  type="button"
                  onClick={onSyncNow}
                  title="Sync users and roles with Cloudflare Cloud"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 transition-colors"
                >
                  {syncInfo.status === 'synced' && <Cloud className="w-3.5 h-3.5 text-emerald-400" />}
                  {syncInfo.status === 'syncing' && (
                    <RefreshCw className="w-3.5 h-3.5 text-orange-400 animate-spin" />
                  )}
                  {(syncInfo.status === 'offline' ||
                    syncInfo.status === 'waiting-primary' ||
                    syncInfo.status === 'conflict') && (
                    <CloudOff className="w-3.5 h-3.5 text-amber-400" />
                  )}
                  <span>
                    {syncInfo.status === 'synced'
                      ? 'Cloud Connected'
                      : syncInfo.status === 'syncing'
                        ? 'Syncing...'
                        : 'Refresh Sync'}
                  </span>
                </button>
              </div>
            </div>

            {/* Right Column: Username + Password Form */}
            <form onSubmit={handleSubmit} className="md:col-span-7 space-y-5 md:pt-4">
              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="login-username"
                    className="block text-xs font-medium text-slate-300 mb-1.5 ml-0.5"
                  >
                    Username
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-username"
                      type="text"
                      value={username}
                      onChange={(e) => {
                        setUsername(e.target.value);
                        if (error) setError(null);
                      }}
                      autoComplete="username"
                      autoFocus
                      placeholder="Enter username"
                      className="w-full rounded-lg border border-slate-600 bg-transparent pl-10 pr-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-orange-400 focus:ring-2 focus:ring-orange-500/30 outline-none transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-medium text-slate-300 mb-1.5 ml-0.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (error) setError(null);
                      }}
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      className="w-full rounded-lg border border-slate-600 bg-transparent pl-10 pr-11 py-3 text-sm text-white placeholder:text-slate-500 focus:border-orange-400 focus:ring-2 focus:ring-orange-500/30 outline-none transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-white transition-colors"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-xl bg-rose-500/15 border border-rose-500/40 px-3.5 py-2.5 text-xs text-rose-200">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <p className="text-xs text-slate-400 leading-relaxed">
                Authorized Gram Sabha personnel only. Role permissions and accounts are managed by the{' '}
                <span className="text-orange-400 font-medium">Super Admin</span> inside Portal Setup.
              </p>

              <div className="flex items-center justify-between pt-3 gap-3">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-orange-400">
                  <ShieldCheck className="w-4 h-4" />
                  Role-Based Access
                </span>
                <button
                  type="submit"
                  className="px-7 py-2.5 rounded-full bg-orange-600 hover:bg-orange-500 active:bg-orange-700 text-white text-sm font-semibold shadow-md shadow-orange-600/25 transition-colors cursor-pointer"
                >
                  Sign in
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Bottom Subtle Gmail-style Bar */}
        <div className="mt-4 px-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span>© {new Date().getFullYear()} DigiGram CRM. All rights reserved. • Created by : Pradeep Negi</span>
          <div className="flex items-center gap-5">
            <span>Gram Sabha Portal</span>
            <span>Protected Access</span>
          </div>
        </div>
      </div>
    </div>
  );
};
