const CLOUD_API_ORIGIN = 'https://dgpcrm.negis.workers.dev';

/**
 * Resolves API URL for both Web (same-origin relative path) and Capacitor Android APK (live Worker origin).
 */
export function apiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  const envBase = (import.meta as { env?: { VITE_API_BASE?: string } }).env?.VITE_API_BASE?.trim();
  if (envBase) {
    return `${envBase.replace(/\/+$/, '')}${normalized}`;
  }

  if (typeof window !== 'undefined') {
    const cap = (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
    const isNative = Boolean(cap?.isNativePlatform?.());
    const isCapacitorOrigin =
      window.location.protocol === 'capacitor:' ||
      (window.location.hostname === 'localhost' && !window.location.port);
    if (isNative || isCapacitorOrigin) {
      return `${CLOUD_API_ORIGIN}${normalized}`;
    }
  }

  return normalized;
}
