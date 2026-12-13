const { PUBLIC_API_URL, PUBLIC_WS_URL } = import.meta.env;

const port = import.meta.env.PUBLIC_API_PORT || '9070';
const isTauri = typeof window !== 'undefined'
  && (window.location.protocol === 'tauri:' || window.location.hostname === 'tauri.localhost');
const localApiHost = typeof window !== 'undefined'
  ? `${isTauri ? 'http:' : window.location.protocol}//${isTauri ? 'localhost' : window.location.hostname}:${port}`
  : `http://localhost:${port}`;

export const DEFAULT_API_HOST = PUBLIC_API_URL
  ? new URL(PUBLIC_API_URL).origin
  : localApiHost;

let savedApiHost = null;
if (typeof window !== 'undefined') {
  try {
    savedApiHost = window.localStorage.getItem('hymenia_server_url');
  } catch {
    // storage access is sometimes blocked in some webviews
  }
}

export const API_HOST = savedApiHost
  ? new URL(savedApiHost).origin
  : DEFAULT_API_HOST;
export const API_BASE = `${API_HOST}/api/v2`;
export const WS_HOST = savedApiHost
  ? API_HOST.replace(/^http/, 'ws')
  : PUBLIC_WS_URL || API_HOST.replace(/^http/, 'ws');
