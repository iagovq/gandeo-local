'use client';

import type { ComponentProps, ReactNode } from 'react';

import type { Locale } from '@/lib/i18n/config';

type LocalePreferenceLinkProps = Omit<ComponentProps<'a'>, 'href' | 'lang' | 'onClick'> & {
  children: ReactNode;
  href: string;
  locale: Locale;
};

export function LocalePreferenceLink({ children, href, locale, ...props }: LocalePreferenceLinkProps) {
  return (
    <a
      {...props}
      href={href}
      lang={locale}
      onClick={() => {
        void fetch('/api/preferences/locale', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ locale }),
          keepalive: true,
        });
      }}
    >
      {children}
    </a>
  );
}
