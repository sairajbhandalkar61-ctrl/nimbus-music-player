import { Capacitor } from '@capacitor/core';

const envBaseUrl = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const isLocalHttpServer =
  typeof window !== 'undefined' &&
  !Capacitor.isNativePlatform() &&
  window.location.protocol.startsWith('http') &&
  (/^(localhost|127\.0\.0\.1|192\.168\.|10\.)/.test(window.location.hostname) ||
    window.location.port === '3000');

export const API_BASE_URL = isLocalHttpServer ? '' : envBaseUrl;

export function resolveApiUrl(url?: string | null): string | null {
  if (!url) return null;
  if (/^(https?:|blob:|data:)/i.test(url)) return url;
  // Bundled offline assets under /music/ resolve directly from local Vite/PWA/Capacitor assets
  if (url.startsWith('/music/')) return url;
  return `${API_BASE_URL}${url.startsWith('/') ? url : `/${url}`}`;
}
