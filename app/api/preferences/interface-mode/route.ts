import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import {
  INTERFACE_MODE_COOKIE,
  parseDashboardInterfaceMode,
} from '@/lib/domain/dashboard/interface-mode';

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const mode = parseDashboardInterfaceMode(body?.mode);
  if (!mode) {
    return NextResponse.json({ error: 'invalid_interface_mode' }, { status: 400 });
  }

  const response = NextResponse.json({ ok: true, mode });
  response.cookies.set(INTERFACE_MODE_COOKIE, mode, {
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
    sameSite: 'lax',
    httpOnly: false,
    secure: process.env.NODE_ENV === 'production',
  });
  return response;
}
