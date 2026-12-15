import { headers } from "next/headers";

import { DashboardErrorView } from "@/components/dashboard/DashboardErrorView";
import { getMessages } from "@/lib/i18n/request";

export default async function NotFound() {
  const locale = (await headers()).get("x-gandeo-locale") === "gl" ? "gl" : "es";

  return (
    <DashboardErrorView
      locale={locale}
      labels={getMessages(locale).dashboard.errorView}
      mode="notFound"
      backHref={`/${locale}`}
      backLabel={locale === 'gl' ? 'Volver á inicio' : 'Volver a inicio'}
    />
  );
}
