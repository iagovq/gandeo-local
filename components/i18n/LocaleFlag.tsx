import type { Locale } from '@/lib/i18n/config';

type LocaleFlagProps = {
  locale: Locale;
  className?: string;
};

function SpainFlag({ className = '' }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`relative block aspect-[3/2] w-6 shrink-0 overflow-hidden rounded-[3px] border border-black/10 bg-[#aa151b] shadow-sm ${className}`}
    >
      <span className="absolute inset-x-0 top-1/4 h-1/2 bg-[#f1bf00]" />
    </span>
  );
}

function GaliciaFlag({ className = '' }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`relative block aspect-[3/2] w-6 shrink-0 overflow-hidden rounded-[3px] border border-black/10 bg-white shadow-sm ${className}`}
    >
      <span className="absolute left-1/2 top-1/2 h-[18%] w-[150%] -translate-x-1/2 -translate-y-1/2 rotate-[-35deg] bg-[#4a90c2]" />
    </span>
  );
}

export function LocaleFlag({ locale, className }: LocaleFlagProps) {
  return locale === 'es' ? <SpainFlag className={className} /> : <GaliciaFlag className={className} />;
}
