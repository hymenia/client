import { sveltekit } from '@sveltejs/kit/vite';
import fs from 'node:fs';
import os from 'node:os';
import { loadEnv } from 'vite';

// the browser dev server and the tauri dev server must not share a port,
// a production `vite preview` may already be holding the browser one
const DEV_PORT = 5173;
const TAURI_DEV_PORT = 5180;
const TAURI_HMR_PORT = 5181;

function lanIp() {
  let interfaces;
  try {
    interfaces = os.networkInterfaces();
  } catch {
    return null;
  }

  for (const list of Object.values(interfaces)) {
    for (const iface of list || []) {
      if (iface.family === 'IPv4' && !iface.internal) return iface.address;
    }
  }
  return null;
}

export default ({ mode }) => {
  let env = loadEnv(mode, process.cwd(), '');
  let tauriDevHost = process.env.TAURI_DEV_HOST;
  let ip = env.TLS_CERT_IP || lanIp();
  let certPath = env.TLS_CERT_PATH || (ip && `/etc/hymenia/certs/${ip}.pem`);
  let keyPath = env.TLS_KEY_PATH || (ip && `/etc/hymenia/certs/${ip}-key.pem`);
  let tls = mode !== 'tauri' && certPath && keyPath && fs.existsSync(certPath) && fs.existsSync(keyPath)
    ? {
        cert: fs.readFileSync(certPath),
        key: fs.readFileSync(keyPath)
      }
    : undefined;

  return {
    plugins: [sveltekit()],
    envPrefix: ['VITE_', 'PUBLIC_'],
    server: {
      host: tauriDevHost || (mode === 'tauri' ? '127.0.0.1' : '0.0.0.0'),
      port: mode === 'tauri' ? TAURI_DEV_PORT : DEV_PORT,
      strictPort: mode === 'tauri',
      hmr: tauriDevHost
        ? {
            protocol: 'ws',
            host: tauriDevHost,
            port: TAURI_HMR_PORT
          }
        : undefined,
      https: tls,
      watch: {
        ignored: ['**/src-tauri/**'],
        usePolling: true,
        interval: 500
      }
    },

    preview: {
      host: '0.0.0.0', 
      port: 5173,
      strictPort: true,
      https: tls
    }
  };

};
