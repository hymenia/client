import { request } from './api.js';

export const fetchDms = async (token) =>
  (await request('/dms', { token, fallback: 'Could not load direct messages' })).dms || [];

export const openDm = (token, username, encrypted) =>
  request('/dms', { method: 'POST', token, body: { username, encrypted }, fallback: 'Could not open direct message' });
