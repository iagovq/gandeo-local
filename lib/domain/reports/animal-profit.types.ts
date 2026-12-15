export type AnimalProfit = {
  animalId: string;
  earTag: string;
  name: string | null;
  breed: string | null;
  sex: string;
  status: string;
  lotId: string | null;
  lotName: string | null;
  daysInFarm: number;
  totalIncome: number;
  totalExpense: number;
  feedCost: number;
  margin: number;
  costPerDay: number;
  roiPercent: number | null;
  latestWeight: number | null;
  adg: number | null;
};

