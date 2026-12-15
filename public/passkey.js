// Passkey sign-in in the browser. The server checks every answer.
import { api } from './util.js';

function toBytes(b64url) {
  const s = atob(b64url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64url.length + 3) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}
function toB64url(buf) {
  let s = '';
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function passkeysSupported() {
  return typeof window.PublicKeyCredential === 'function' && !!navigator.credentials;
}

function creationOptions(o) {
  if (PublicKeyCredential.parseCreationOptionsFromJSON) return PublicKeyCredential.parseCreationOptionsFromJSON(o);
  return {
    ...o,
    challenge: toBytes(o.challenge),
    user: { ...o.user, id: toBytes(o.user.id) },
    excludeCredentials: (o.excludeCredentials || []).map((c) => ({ ...c, id: toBytes(c.id) }))
  };
}
function requestOptions(o) {
  if (PublicKeyCredential.parseRequestOptionsFromJSON) return PublicKeyCredential.parseRequestOptionsFromJSON(o);
  return { ...o, challenge: toBytes(o.challenge), allowCredentials: (o.allowCredentials || []).map((c) => ({ ...c, id: toBytes(c.id) })) };
}
function credentialJSON(cred) {
  try { if (typeof cred.toJSON === 'function') return cred.toJSON(); } catch {}
  const r = cred.response;
  const out = { id: cred.id, rawId: toB64url(cred.rawId), type: cred.type, clientExtensionResults: cred.getClientExtensionResults?.() || {},
    authenticatorAttachment: cred.authenticatorAttachment || undefined, response: { clientDataJSON: toB64url(r.clientDataJSON) } };
  if (r.attestationObject) {
    out.response.attestationObject = toB64url(r.attestationObject);
    out.response.transports = r.getTransports?.() || [];
  } else {
    out.response.authenticatorData = toB64url(r.authenticatorData);
    out.response.signature = toB64url(r.signature);
    out.response.userHandle = r.userHandle ? toB64url(r.userHandle) : undefined;
  }
  return out;
}

function friendly(err) {
  if (err && err.name === 'NotAllowedError') return 'The passkey step was cancelled or timed out.';
  if (err && err.name === 'InvalidStateError') return 'This device already has a passkey for Goventi.';
  return (err && err.message) || 'Something went wrong.';
}

export async function join(name, invite) {
  try {
    const { challengeId, options } = await api('/auth/register/options', { method: 'POST', body: { name, invite } });
    const cred = await navigator.credentials.create({ publicKey: creationOptions(options) });
    return await api('/auth/register/verify', { method: 'POST', body: { challengeId, response: credentialJSON(cred) } });
  } catch (e) { throw new Error(friendly(e)); }
}

export async function signIn() {
  try {
    const { challengeId, options } = await api('/auth/login/options', { method: 'POST', body: {} });
    const cred = await navigator.credentials.get({ publicKey: requestOptions(options) });
    return await api('/auth/login/verify', { method: 'POST', body: { challengeId, response: credentialJSON(cred) } });
  } catch (e) { throw new Error(friendly(e)); }
}

// A new device for an existing member: the code comes from a device that is already signed in.
export async function addDevice(code) {
  try {
    const { challengeId, options } = await api('/auth/device/options', { method: 'POST', body: { code } });
    const cred = await navigator.credentials.create({ publicKey: creationOptions(options) });
    return await api('/auth/device/verify', { method: 'POST', body: { challengeId, response: credentialJSON(cred) } });
  } catch (e) { throw new Error(friendly(e)); }
}
