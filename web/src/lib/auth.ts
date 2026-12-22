// Admin session auth.
//
// Before: the login route fell back to a hard-coded default password when
// ADMIN_PASSWORD was unset, set the session cookie to the literal string
// 'true', and middleware only checked that the cookie existed -- so anyone
// could forge the cookie and open the dashboard, and the /api/config +
// /api/streamers mutations had no auth check at all.
//
// Now: no default password (fail closed), constant-time password compare,
// and an HMAC-signed, expiring session token verified in middleware and in
// every mutating API route.

export const SESSION_COOKIE = 'admin_session';
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

function adminPassword(): string | null {
    const pw = process.env.ADMIN_PASSWORD;
    if (!pw || pw.length < 12) return null;
    return pw;
}

async function signingKey(): Promise<CryptoKey | null> {
    const secret = process.env.ADMIN_SESSION_SECRET || adminPassword();
    if (!secret) return null;
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`nwg-admin-session:${secret}`));
    return crypto.subtle.importKey('raw', digest, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

function b64url(bytes: ArrayBuffer | Uint8Array): string {
    const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    let bin = '';
    arr.forEach((b) => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64url(s: string): Uint8Array {
    const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4);
    const bin = atob(b64);
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export function safeEqual(a: string, b: string): boolean {
    const enc = new TextEncoder();
    const ab = enc.encode(a);
    const bb = enc.encode(b);
    let diff = ab.length ^ bb.length;
    const len = Math.max(ab.length, bb.length);
    for (let i = 0; i < len; i++) diff |= (ab[i % ab.length] || 0) ^ (bb[i % bb.length] || 0);
    return diff === 0;
}

export async function checkPassword(candidate: unknown): Promise<'ok' | 'bad' | 'unconfigured'> {
    const pw = adminPassword();
    if (!pw) return 'unconfigured';
    if (typeof candidate !== 'string' || !candidate) return 'bad';
    return safeEqual(candidate, pw) ? 'ok' : 'bad';
}

export async function createSessionToken(): Promise<string | null> {
    const key = await signingKey();
    if (!key) return null;
    const payload = b64url(new TextEncoder().encode(JSON.stringify({
        exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
    })));
    const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
    return `${payload}.${b64url(sig)}`;
}

export async function verifySessionToken(token: string | undefined | null): Promise<boolean> {
    if (!token) return false;
    const [payload, sig, ...rest] = token.split('.');
    if (!payload || !sig || rest.length) return false;
    const key = await signingKey();
    if (!key) return false;
    try {
        const ok = await crypto.subtle.verify('HMAC', key, fromB64url(sig) as BufferSource, new TextEncoder().encode(payload));
        if (!ok) return false;
        const data = JSON.parse(new TextDecoder().decode(fromB64url(payload)));
        return typeof data.exp === 'number' && data.exp > Math.floor(Date.now() / 1000);
    } catch {
        return false;
    }
}

export function sessionCookieOptions() {
    return {
        httpOnly: true,
        path: '/',
        sameSite: 'lax' as const,
        secure: process.env.NODE_ENV === 'production',
        maxAge: SESSION_TTL_SECONDS,
    };
}

export async function isAdminRequest(req: Request): Promise<boolean> {
    const cookie = req.headers.get('cookie') || '';
    const match = cookie.split(';').map((c) => c.trim()).find((c) => c.startsWith(`${SESSION_COOKIE}=`));
    return verifySessionToken(match ? decodeURIComponent(match.slice(SESSION_COOKIE.length + 1)) : null);
}
