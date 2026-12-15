import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function GET(request: Request) {
  const key = process.env.GANDEO_DESKTOP_TOKEN;
  const password = process.env.GANDEO_SESSION_PASSWORD;
  if (!password || !key || request.headers.get('x-gandeo-desktop') !== key ||
      process.env.GANDEO_LOCAL !== '1' || process.env.NEXT_PUBLIC_SUPABASE_URL !== 'http://127.0.0.1:3268') {
    return new Response(null,{status:404});
  }
  const client = await createClient();
  const {error} = await client.auth.signInWithPassword({email:'local@gandeo.invalid',password});
  if (error) return new Response(null,{status:503});
  return NextResponse.redirect('http://127.0.0.1:3267/es/dashboard');
}
