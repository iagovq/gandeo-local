import { redirect } from "next/navigation";

import { getSafeRedirectPath } from "@/lib/auth/redirects";
import { localizePath } from "@/lib/i18n/navigation";

type LoginPageProps = {
  searchParams: Promise<{
    next?: string;
  }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const next = getSafeRedirectPath(params.next ?? localizePath("es", "/dashboard"));
  const localizedNext = next.replace(/^\/(es|gl)(?=\/|$)/, "/es");

  redirect(`${localizePath("es", "/login")}?next=${encodeURIComponent(localizedNext)}`);
}
