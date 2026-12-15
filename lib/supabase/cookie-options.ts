import type { CookieOptions } from '@supabase/ssr';

/**
 * Supabase Auth is consumed through the server-side client in Gandeo. Keep the
 * session chunks inaccessible to browser JavaScript and require HTTPS in
 * deployed environments. `sameSite=lax` still allows the OAuth callback while
 * blocking cross-site subrequests from sending the session.
 */
export const supabaseCookieOptions: CookieOptions = {
  path: '/',
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production' && process.env.GANDEO_LOCAL !== '1',
};
