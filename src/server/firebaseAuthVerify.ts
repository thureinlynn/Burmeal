import crypto from 'crypto';
import { firebaseConfig } from '../firebaseConfig.js';

export interface VerifiedFirebaseToken {
  uid: string;
  email: string;
  emailVerified: boolean;
  name?: string;
}

export type FirebaseTokenVerifyReason =
  | 'missing'
  | 'not_jwt'
  | 'malformed'
  | 'bad_alg'
  | 'invalid_project'
  | 'invalid_issuer'
  | 'invalid_subject'
  | 'expired'
  | 'issued_in_future'
  | 'cert_fetch_failed'
  | 'unknown_kid'
  | 'bad_signature';

export interface FirebaseTokenVerifyResult {
  user: VerifiedFirebaseToken | null;
  reason?: FirebaseTokenVerifyReason;
}

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: Record<string, string> | null = null;
let cachedCertsExpiresAt = 0;

function decodeBase64UrlJson<T = Record<string, unknown>>(segment: string): T | null {
  try {
    const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
    const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
    const json = Buffer.from(normalized + pad, 'base64').toString('utf8');
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

function decodeBase64UrlBuffer(segment: string): Buffer | null {
  try {
    const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
    const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
    return Buffer.from(normalized + pad, 'base64');
  } catch {
    return null;
  }
}

async function fetchFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedCerts && Object.keys(cachedCerts).length > 0 && now < cachedCertsExpiresAt) {
    return cachedCerts;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(GOOGLE_CERTS_URL, { method: 'GET', signal: controller.signal });
    if (!res.ok) {
      throw new Error(`Failed to fetch Firebase public certificates (${res.status}).`);
    }
    const certs = (await res.json()) as Record<string, string>;
    if (!certs || typeof certs !== 'object' || Object.keys(certs).length === 0) {
      throw new Error('Received empty Firebase public certificate set.');
    }
    const cacheControl = res.headers.get('cache-control') || '';
    const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
    const ttlSeconds = maxAgeMatch ? Math.max(60, Math.min(86400, Number(maxAgeMatch[1]))) : 3600;

    cachedCerts = certs;
    cachedCertsExpiresAt = now + ttlSeconds * 1000;
    return certs;
  } finally {
    clearTimeout(timeout);
  }
}

export function looksLikeJwt(token: string): boolean {
  const parts = token.split('.');
  return parts.length === 3 && parts.every((p) => p.length > 0);
}

/**
 * Cryptographically verifies a Firebase Auth ID token (RS256 JWT) against
 * Google's public x509 certificates without requiring firebase-admin, returning
 * a non-sensitive diagnostic reason code when verification fails.
 */
export async function verifyFirebaseIdTokenDetailed(
  idToken: string,
  expectedProjectId: string = firebaseConfig.projectId
): Promise<FirebaseTokenVerifyResult> {
  const trimmed = (idToken || '').trim();
  if (!trimmed) return { user: null, reason: 'missing' };
  if (!looksLikeJwt(trimmed)) return { user: null, reason: 'not_jwt' };

  const [headerB64, payloadB64, signatureB64] = trimmed.split('.');
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  const payload = decodeBase64UrlJson<{
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    auth_time?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
  }>(payloadB64);
  const signature = decodeBase64UrlBuffer(signatureB64);

  if (!header || !payload || !signature) return { user: null, reason: 'malformed' };
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    return { user: null, reason: 'bad_alg' };
  }

  const expectedIssuer = `https://securetoken.google.com/${expectedProjectId}`;
  const nowSec = Math.floor(Date.now() / 1000);

  if (payload.aud !== expectedProjectId) return { user: null, reason: 'invalid_project' };
  if (payload.iss !== expectedIssuer) return { user: null, reason: 'invalid_issuer' };
  if (typeof payload.sub !== 'string' || !payload.sub.trim() || payload.sub.length > 128) {
    return { user: null, reason: 'invalid_subject' };
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    return { user: null, reason: 'expired' };
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    return { user: null, reason: 'issued_in_future' };
  }

  try {
    let certs = await fetchFirebasePublicCerts();
    let certPem = certs[header.kid];
    if (!certPem) {
      // Force one refresh in case Google rotated keys right before this call.
      cachedCertsExpiresAt = 0;
      certs = await fetchFirebasePublicCerts();
      certPem = certs[header.kid];
    }
    if (!certPem) return { user: null, reason: 'unknown_kid' };

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const isValid = verifier.verify(certPem, signature);
    if (!isValid) return { user: null, reason: 'bad_signature' };

    return {
      user: {
        uid: payload.sub.trim(),
        email: typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '',
        emailVerified: Boolean(payload.email_verified),
        name: typeof payload.name === 'string' ? payload.name.trim() : undefined,
      },
    };
  } catch {
    return { user: null, reason: 'cert_fetch_failed' };
  }
}

/**
 * Cryptographically verifies a Firebase Auth ID token (RS256 JWT) against
 * Google's public x509 certificates without requiring firebase-admin.
 */
export async function verifyFirebaseIdToken(
  idToken: string,
  expectedProjectId: string = firebaseConfig.projectId
): Promise<VerifiedFirebaseToken | null> {
  const result = await verifyFirebaseIdTokenDetailed(idToken, expectedProjectId);
  return result.user;
}
