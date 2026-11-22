/**
 * Verifies a Firebase Auth ID token (RS256 JWT) without firebase-admin.
 * Checks the signature against Google's securetoken public certificates and
 * validates exp, iat, auth_time, aud, iss and sub as documented in
 * https://firebase.google.com/docs/auth/admin/verify-id-tokens#verify_id_tokens_using_a_third-party_jwt_library
 */
import { X509Certificate, createVerify } from 'node:crypto';

const CERTS_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const CLOCK_SKEW_SEC = 300;

let certCache = { keys: null, expiresAt: 0 };

async function getPublicKeys() {
  if (certCache.keys && Date.now() < certCache.expiresAt) return certCache.keys;
  const res = await fetch(CERTS_URL);
  if (!res.ok) throw new Error(`Could not fetch Firebase signing certificates (HTTP ${res.status}).`);
  const certs = await res.json();
  const keys = {};
  for (const [kid, pem] of Object.entries(certs)) {
    keys[kid] = new X509Certificate(pem).publicKey;
  }
  const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get('cache-control') || '')?.[1]) || 3600;
  certCache = { keys, expiresAt: Date.now() + maxAge * 1000 };
  return keys;
}

function decodeJson(segment) {
  return JSON.parse(Buffer.from(segment, 'base64url').toString('utf8'));
}

export async function verifyFirebaseIdToken(token, projectId) {
  if (!projectId) throw new Error('Firebase project ID is not configured.');
  const parts = typeof token === 'string' ? token.split('.') : [];
  if (parts.length !== 3) throw new Error('Malformed token.');

  let header, payload;
  try {
    header = decodeJson(parts[0]);
    payload = decodeJson(parts[1]);
  } catch {
    throw new Error('Malformed token.');
  }

  if (header.alg !== 'RS256' || !header.kid) throw new Error('Unexpected token algorithm.');

  let keys = await getPublicKeys();
  if (!keys[header.kid]) {
    // Google rotates keys; refetch once before rejecting.
    certCache.expiresAt = 0;
    keys = await getPublicKeys();
  }
  const publicKey = keys[header.kid];
  if (!publicKey) throw new Error('Token signed with an unknown key.');

  const signatureValid = createVerify('RSA-SHA256')
    .update(`${parts[0]}.${parts[1]}`)
    .verify(publicKey, Buffer.from(parts[2], 'base64url'));
  if (!signatureValid) throw new Error('Invalid token signature.');

  const now = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= now - CLOCK_SKEW_SEC) throw new Error('Token has expired.');
  if (typeof payload.iat !== 'number' || payload.iat > now + CLOCK_SKEW_SEC) throw new Error('Token issued in the future.');
  if (typeof payload.auth_time === 'number' && payload.auth_time > now + CLOCK_SKEW_SEC) throw new Error('Invalid auth time.');
  if (payload.aud !== projectId) throw new Error('Token was issued for a different project.');
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) throw new Error('Invalid token issuer.');
  if (typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 128) throw new Error('Invalid token subject.');

  return { uid: payload.sub, email: payload.email || '', claims: payload };
}
