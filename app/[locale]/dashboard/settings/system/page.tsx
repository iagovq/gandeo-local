import { notFound, redirect } from 'next/navigation';

import { isLocale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';

type SystemPageProps = {
  params: Promise<{
    locale: string;
  }>;
  searchParams: Promise<{
    farm?: string;
  }>;
};

export default async function SystemPage({ params, searchParams }: SystemPageProps) {
  const { locale: localeParam } = await params;

  if (!isLocale(localeParam)) {
    notFound();
  }

  const query = await searchParams;
  const farmQuery = query.farm ? `?farm=${encodeURIComponent(query.farm)}` : '';

  redirect(`${localizePath(localeParam, '/dashboard/settings/workspace')}${farmQuery}`);
}
