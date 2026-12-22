import { NextResponse } from 'next/server';
import { SESSION_COOKIE, checkPassword, createSessionToken, sessionCookieOptions } from '@/lib/auth';

export async function POST(req: Request) {
    let password: unknown;
    try {
        ({ password } = await req.json());
    } catch {
        return NextResponse.json({ success: false }, { status: 400 });
    }
    const result = await checkPassword(password);
    if (result === 'unconfigured') {
        return NextResponse.json(
            { success: false, error: 'ADMIN_PASSWORD is not configured on the server' },
            { status: 503 },
        );
    }
    if (result !== 'ok') {
        return NextResponse.json({ success: false }, { status: 401 });
    }
    const token = await createSessionToken();
    if (!token) {
        return NextResponse.json({ success: false, error: 'Session signing is not configured' }, { status: 503 });
    }
    const response = NextResponse.json({ success: true });
    response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
    return response;
}
