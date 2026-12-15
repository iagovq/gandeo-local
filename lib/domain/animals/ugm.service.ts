import { getAnimalsForFarm } from '@/lib/domain/animals/animal.service';
import { getPasturesForFarm } from '@/lib/domain/pastures/pasture.service';

export type UgmKpi = {
  totalUgm: number;
  totalHectares: number;
  ugmPerHectare: number | null;
  animalCount: {
    adults: number;
    youths: number;
    calves: number;
  };
};

export async function getUgmKpiForFarm(farmId: string): Promise<UgmKpi> {
  const [animals, pastures] = await Promise.all([
    getAnimalsForFarm(farmId),
    getPasturesForFarm(farmId),
  ]);

  const activeAnimals = animals.filter((a) => a.status === 'active');
  let totalUgm = 0;
  
  const animalCount = {
    adults: 0,
    youths: 0,
    calves: 0,
  };

  const today = new Date();

  for (const animal of activeAnimals) {
    if (!animal.birthDate) {
      // Default to adult if birth date is unknown
      totalUgm += 1.0;
      animalCount.adults++;
      continue;
    }

    const birthDate = new Date(animal.birthDate);
    const ageInMonths = (today.getTime() - birthDate.getTime()) / (1000 * 60 * 60 * 24 * 30.44);

    if (ageInMonths > 24) {
      totalUgm += 1.0;
      animalCount.adults++;
    } else if (ageInMonths >= 6) {
      totalUgm += 0.6;
      animalCount.youths++;
    } else {
      totalUgm += 0.4;
      animalCount.calves++;
    }
  }

  const totalHectares = pastures.reduce((acc, p) => {
    return acc + (p.areaHectares ? Number(p.areaHectares) : 0);
  }, 0);

  return {
    totalUgm: Number(totalUgm.toFixed(2)),
    totalHectares: Number(totalHectares.toFixed(2)),
    ugmPerHectare: totalHectares > 0 ? Number((totalUgm / totalHectares).toFixed(2)) : null,
    animalCount,
  };
}
