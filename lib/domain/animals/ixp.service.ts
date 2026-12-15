import { getAnimalsForFarm } from '@/lib/domain/animals/animal.service';
import type { Animal } from '@/lib/domain/animals/animal.types';

export type IxpSummary = {
  pendingCount: number;
  inscribedCount: number;
  urgentPendingCount: number; // Pending and nearing 90 days
  pendingAnimals: Animal[];
};

export async function getTerneraGallegaSummary(farmId: string): Promise<IxpSummary> {
  const animals = await getAnimalsForFarm(farmId);
  
  const today = new Date();
  
  const pendingAnimals = animals.filter(a => a.ixpStatus === 'pending');
  const inscribedCount = animals.filter(a => a.ixpStatus === 'inscribed').length;
  
  let urgentPendingCount = 0;
  
  pendingAnimals.forEach(animal => {
    if (animal.birthDate) {
      const birthDate = new Date(animal.birthDate);
      const diffTime = Math.abs(today.getTime() - birthDate.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      
      // If it's over 70 days, it's urgent to register before 90 days.
      if (diffDays >= 70 && diffDays <= 90) {
        urgentPendingCount++;
      }
    }
  });

  return {
    pendingCount: pendingAnimals.length,
    inscribedCount,
    urgentPendingCount,
    pendingAnimals,
  };
}
