/**
 * Cryptographic Firebase Auth ID Token (RS256 JWT) verifier for Cloud Functions.
 * Verifies the RSA-SHA256 signature against Google's securetoken x509 public keys
 * and validates alg, kid, exp, iat, auth_time, aud, iss, and sub.
 */
import { X509Certificate, createVerify } from 'node:crypto';

const CERTS_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const CLOCK_SKEW_SEC = 300;

let certCache = { keys: null, expiresAt: 0 };

async function getPublicKeys() {
  if (certCache.keys && Date.now() < certCache.expiresAt) return certCache.keys;
  const res = await fetch(CERTS_URL);
  if (!res.ok) {
    throw new Error(`Could not fetch Firebase signing certificates (HTTP ${res.status}).`);
  }
  const certs = await res.json();
  const keys = {};
  for (const [kid, pem] of Object.entries(certs)) {
    keys[kid] = new X509Certificate(pem).publicKey;
  }
  const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get('cache-control') || '')?.[1]) || 3600;
  certCache = { keys, expiresAt: Date.now() + maxAge * 1000 };
  return keys;
}

function decodeBase64UrlJson(segment) {
  return JSON.parse(Buffer.from(segment, 'base64url').toString('utf8'));
}

export async function verifyFirebaseAuthToken(
  idToken,
  projectId = process.env.VITE_FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT || 'kampuskash-82b7c'
) {
  if (!idToken || typeof idToken !== 'string') {
    throw new Error('Missing authentication token.');
  }
  if (!projectId) {
    throw new Error('Firebase project ID is not configured.');
  }

  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed authentication token.');
  }

  let header;
  let payload;
  try {
    header = decodeBase64UrlJson(parts[0]);
    payload = decodeBase64UrlJson(parts[1]);
  } catch {
    throw new Error('Malformed authentication token.');
  }

  if (header?.alg !== 'RS256' || !header?.kid) {
    throw new Error('Invalid or unsupported token algorithm.');
  }

  let keys = await getPublicKeys();
  if (!keys[header.kid]) {
    certCache.expiresAt = 0;
    keys = await getPublicKeys();
  }
  const publicKey = keys[header.kid];
  if (!publicKey) {
    throw new Error('Token signed with an unknown key.');
  }

  const signatureValid = createVerify('RSA-SHA256')
    .update(`${parts[0]}.${parts[1]}`)
    .verify(publicKey, Buffer.from(parts[2], 'base64url'));
  if (!signatureValid) {
    throw new Error('Invalid token signature.');
  }

  const now = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= now - CLOCK_SKEW_SEC) {
    throw new Error('Authentication token has expired. Please log in again.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > now + CLOCK_SKEW_SEC) {
    throw new Error('Authentication token was issued in the future.');
  }
  if (typeof payload.auth_time === 'number' && payload.auth_time > now + CLOCK_SKEW_SEC) {
    throw new Error('Invalid token auth_time.');
  }
  if (payload.aud !== projectId) {
    throw new Error('Token audience mismatch.');
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Invalid token issuer.');
  }
  if (typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 128) {
    throw new Error('Token missing valid subject (UID).');
  }

  return {
    uid: payload.sub,
    email: payload.email || '',
    name: payload.name || '',
    claims: payload
  };
}
