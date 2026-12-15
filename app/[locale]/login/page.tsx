import { notFound, redirect } from "next/navigation";

import { localLogin } from "@/app/login/actions";
import { GandeoLogo } from "@/components/brand/GandeoLogo";
import { resolveCommercialAccessByEmail } from "@/lib/billing/commercial-access";
import { getSafeRedirectPath } from "@/lib/auth/redirects";
import { isAuthSessionError } from "@/lib/auth/session-errors";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { localizePath } from "@/lib/i18n/navigation";
import { createClient } from "@/lib/supabase/server";

type LoginPageProps = {
  params: Promise<{
    locale: string;
  }>;
  searchParams: Promise<{
    error?: string;
    message?: string;
    next?: string;
    email?: string;
  }>;
};

export const dynamic = "force-dynamic";

export default async function LoginPage({ params, searchParams }: LoginPageProps) {
  const { locale: localeParam } = await params;

  if (!isLocale(localeParam)) {
    notFound();
  }

  const locale: Locale = localeParam;
  const query = await searchParams;
  const next = getSafeRedirectPath(query.next ?? localizePath(locale, "/dashboard"));
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (user && !userError) {
    const access = await resolveCommercialAccessByEmail(
      String(user.email ?? ''),
      String(user.id ?? ''),
    );
    if (access.allowed) redirect(next);
    await supabase.auth.signOut();
  } else if (isAuthSessionError(userError)) {
    await supabase.auth.signOut();
  }

  if (process.env.GANDEO_DESKTOP_TOKEN) {
    return <main className="mx-auto max-w-md space-y-6 p-12"><GandeoLogo />
      <form action="/api/desktop/session" method="get"><button className="block rounded-xl bg-primary p-4 text-center text-primary-foreground">Abrir Gandeo Local</button></form></main>;
  }
  if (process.env.GANDEO_LOCAL === '1') {
    const gl = locale === 'gl';
    return <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-5">
      <GandeoLogo />
      <form action={localLogin} className="space-y-5 rounded-3xl border border-border bg-card p-8 shadow-sm">
        <h1 className="text-2xl font-bold">Gandeo Local</h1>
        <p>{gl ? 'Os datos gárdanse neste equipo.' : 'Los datos se guardan en este equipo.'}</p>
        <input type="hidden" name="locale" value={locale} />
        <label className="block">{gl ? 'Contrasinal local' : 'Contraseña local'}
          <input required autoComplete="current-password" name="password" type="password" className="mt-2 block w-full rounded-xl border border-border bg-background px-4 py-3" />
        </label>
        {query.error && <p role="alert">{gl ? 'Revisa o contrasinal.' : 'Revisa la contraseña.'}</p>}
        <button className="w-full rounded-xl bg-primary p-3 font-semibold text-primary-foreground">Entrar</button>
        <p className="text-sm text-muted-foreground">{gl ? 'Para consultar o contrasinal, executa' : 'Para consultar la contraseña, ejecuta'} <code>npm run local:clave</code></p>
      </form>
      <a href="https://buy.stripe.com/bJefZh2zv6o83tE6v093y01" rel="noopener noreferrer" target="_blank">{gl ? 'Apoiar' : 'Apoyar'} Gandeo ↗</a>
    </main>;
  }
  notFound();
}
