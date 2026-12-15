import type { Messages } from '@/lib/i18n/request';

type DashboardMessages = Messages['dashboard'];
export type AnimalMessages = Pick<DashboardMessages, 'animals' | 'breedingModule' | 'healthModule' | 'weightModule' | 'economy'> & {
  dairy: Pick<DashboardMessages['dairy'], 'animal'>;
};

export function pickAnimalMessages(dashboard: DashboardMessages): AnimalMessages {
  return {
    animals: dashboard.animals,
    breedingModule: dashboard.breedingModule,
    healthModule: dashboard.healthModule,
    weightModule: dashboard.weightModule,
    economy: dashboard.economy,
    dairy: { animal: dashboard.dairy.animal },
  };
}
