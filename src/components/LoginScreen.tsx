import React, { useState } from 'react';
import { AlertCircle, Building2, Eye, EyeOff } from 'lucide-react';
import type { PortalSetupSettings } from '../types';
import { resolveBackgroundUrl } from '../utils/portalSetup';

interface LoginScreenProps {
  portalSetup: PortalSetupSettings;
  onLogin: (username: string, password: string) => string | null;
}

/**
 * Clean, light-themed Gmail-style Sign In screen using the active Setup theme and uploaded logo.
 */
export const LoginScreen: React.FC<LoginScreenProps> = ({ portalSetup, onLogin }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const bgUrl = resolveBackgroundUrl(portalSetup);
  const logoPx = Math.min(92, Math.max(52, portalSetup.logoSize || 60));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const err = onLogin(username, password);
    setError(err);
  };

  return (
    <div
      className={`min-h-screen w-full flex items-center justify-center px-4 py-8 relative overflow-hidden ${
        bgUrl ? 'bg-cover bg-center bg-no-repeat' : 'bg-gradient-to-br from-orange-50 via-slate-50 to-white'
      }`}
      style={bgUrl ? { backgroundImage: `url("${bgUrl}")` } : undefined}
    >
      {/* Soft Light Overlay for Clean Logo Contrast */}
      <div
        className={`absolute inset-0 pointer-events-none ${
          bgUrl ? 'bg-white/75 backdrop-blur-xs' : ''
        }`}
      />

      <div className="relative z-10 w-full max-w-[390px] bg-white rounded-3xl border border-slate-200/90 shadow-xl overflow-hidden">
        <div className="h-1.5 w-full bg-orange-600" />

        <div className="px-6 py-8 sm:px-8 sm:py-9">
          <div className="flex flex-col items-center text-center mb-7">
            {portalSetup.logoDataUrl ? (
              <img
                src={portalSetup.logoDataUrl}
                alt="Portal Logo"
                style={{ height: `${logoPx}px`, width: `${logoPx}px` }}
                className="object-contain rounded-2xl mb-4"
              />
            ) : (
              <div
                style={{ height: `${logoPx}px`, width: `${logoPx}px` }}
                className="rounded-2xl bg-orange-600 text-white flex items-center justify-center shadow-sm mb-4"
              >
                <Building2
                  style={{
                    width: `${Math.round(logoPx * 0.54)}px`,
                    height: `${Math.round(logoPx * 0.54)}px`,
                  }}
                />
              </div>
            )}

            <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900">
              Sign in
            </h1>
          </div>

          <form onSubmit={handleSubmit} className="w-full max-w-[300px] mx-auto space-y-4">
            <div>
              <label
                htmlFor="login-username"
                className="block text-sm font-semibold text-slate-700 mb-1.5"
              >
                User ID
              </label>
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
                placeholder="Enter User ID"
                className="w-full rounded-xl border border-slate-300 bg-slate-50/70 px-4 py-3 text-base text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-orange-500 focus:ring-2 focus:ring-orange-500/25 outline-none transition-all"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-sm font-semibold text-slate-700 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  autoComplete="current-password"
                  placeholder="Enter Password"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50/70 pl-4 pr-11 py-3 text-base text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-orange-500 focus:ring-2 focus:ring-orange-500/25 outline-none transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700 transition-colors"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700 font-medium">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full mt-2 py-3 rounded-xl bg-orange-600 hover:bg-orange-700 active:bg-orange-800 text-white text-base font-bold shadow-sm transition-colors cursor-pointer"
            >
              Sign in
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
