"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { defaultLocale, getLocale } from "@/lib/i18n/config";
import { localizePath } from "@/lib/i18n/navigation";
export async function signOut(formData?: FormData) {
  const locale = getLocale(String(formData?.get("locale") ?? defaultLocale));
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect(localizePath(locale, "/login"));
}

export async function localLogin(form: FormData) {
  const locale = getLocale(String(form.get("locale")));
  const request = await headers();
  if (process.env.GANDEO_LOCAL !== "1" || process.env.NEXT_PUBLIC_SUPABASE_URL !== "http://127.0.0.1:3168" ||
      request.get("origin") !== "http://127.0.0.1:3167") throw Error("local_only");
  const supabase = await createClient();
  const {error} = await supabase.auth.signInWithPassword({
    email: "local@gandeo.invalid", password: String(form.get("password") ?? ""),
  });
  redirect(localizePath(locale, error ? "/login?error=access" : "/dashboard"));
}
