'use server';

import { redirect } from 'next/navigation';
import { createAccountingEntity } from '@/lib/domain/accounting/accounting-entity.service';
import { isLocale } from '@/lib/i18n/config';

export async function initializeAccounting(formData: FormData) {
  const locale = String(formData.get('locale'));
  const farmId = String(formData.get('farmId'));
  if (!isLocale(locale)) throw new Error('invalid_locale');
  await createAccountingEntity({
    legalName: String(formData.get('legalName')),
    taxIdentifier: String(formData.get('taxIdentifier') || '') || null,
    farmId,
    fiscalYear: new Date().getFullYear(),
  });
  redirect(`/${locale}/dashboard/economy/accounting?farm=${farmId}`);
}
