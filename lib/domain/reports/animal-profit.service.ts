import { cache } from 'react';
import type { AnimalProfit } from '@/lib/domain/reports/animal-profit.types';
import { createClient } from '@/lib/supabase/server';

type AnimalRow = {
  id: string;
  lot_id: string | null;
  ear_tag: string;
  name: string | null;
  breed: string | null;
  sex: string;
  status: string;
  birth_date: string | null;
  entry_date: string | null;
  lots?: { name: string | null } | { name: string | null }[] | null;
};

type TransactionRow = {
  id: string;
  type: 'expense' | 'income';
  status: string;
  category: string;
  total_amount: string | number;
};

type TransactionAnimalRow = {
  transaction_id: string;
  animal_id: string;
  allocation_amount: string | number | null;
};

type FeedMovementRow = {
  transaction_id: string | null;
};

type WeightRow = {
  animal_id: string;
  weight_kg: string | number;
  weight_date: string;
};

function getRelationName(value: AnimalRow['lots']) {
  const relation = Array.isArray(value) ? value[0] : value;
  return relation?.name ?? null;
}

function daysSince(date: string | null) {
  if (!date) {
    return 1;
  }

  const start = new Date(`${date}T00:00:00`);
  const now = new Date();
  const diff = now.getTime() - start.getTime();

  return Math.max(1, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}

function roundMoney(value: number) {
  return Math.round(value * 100) / 100;
}

export const getAnimalProfitability = cache(async function getAnimalProfitability(
  farmId: string,
): Promise<AnimalProfit[]> {
  const supabase = await createClient();
  const [
    animalsResult,
    transactionsResult,
    linksResult,
    feedMovementsResult,
    weightsResult,
  ] = await Promise.all([
    supabase
      .from('animals')
      .select('id,lot_id,ear_tag,name,breed,sex,status,birth_date,entry_date,lots(name)')
      .eq('farm_id', farmId)
      .neq('status', 'archived')
      .order('created_at', { ascending: false }),
    supabase
      .from('transactions')
      .select('id,type,status,category,total_amount')
      .eq('farm_id', farmId)
      .eq('status', 'confirmed'),
    supabase
      .from('transaction_animals')
      .select('transaction_id,animal_id,allocation_amount')
      .eq('farm_id', farmId),
    supabase
      .from('feed_stock_movements')
      .select('transaction_id')
      .eq('farm_id', farmId)
      .not('transaction_id', 'is', null),
    supabase
      .from('weight_records')
      .select('animal_id,weight_kg,weight_date')
      .eq('farm_id', farmId)
      .order('weight_date', { ascending: false }),
  ]);

  if (animalsResult.error) throw new Error(animalsResult.error.message);
  if (transactionsResult.error) throw new Error(transactionsResult.error.message);
  if (linksResult.error) throw new Error(linksResult.error.message);
  if (feedMovementsResult.error) throw new Error(feedMovementsResult.error.message);
  if (weightsResult.error) throw new Error(weightsResult.error.message);

  const animals = (animalsResult.data ?? []) as AnimalRow[];
  const transactions = (transactionsResult.data ?? []) as TransactionRow[];
  const links = (linksResult.data ?? []) as TransactionAnimalRow[];
  const feedMovementTransactionIds = new Set(
    ((feedMovementsResult.data ?? []) as FeedMovementRow[])
      .map((movement) => movement.transaction_id)
      .filter((transactionId): transactionId is string => Boolean(transactionId)),
  );
  const transactionById = new Map(transactions.map((transaction) => [transaction.id, transaction]));
  const linksByTransaction = new Map<string, TransactionAnimalRow[]>();

  for (const link of links) {
    const current = linksByTransaction.get(link.transaction_id) ?? [];
    current.push(link);
    linksByTransaction.set(link.transaction_id, current);
  }

  const weightsByAnimal = new Map<string, WeightRow[]>();

  for (const weight of (weightsResult.data ?? []) as WeightRow[]) {
    const current = weightsByAnimal.get(weight.animal_id) ?? [];
    current.push(weight);
    weightsByAnimal.set(weight.animal_id, current);
  }

  const profitByAnimal = new Map<string, AnimalProfit>();

  for (const animal of animals) {
    const basisDate = animal.entry_date ?? animal.birth_date;
    const daysInFarm = daysSince(basisDate);
    const weights = weightsByAnimal.get(animal.id) ?? [];
    const latest = weights[0] ?? null;
    const oldest = weights.at(-1) ?? null;
    const adg =
      latest && oldest && latest !== oldest
        ? (Number(latest.weight_kg) - Number(oldest.weight_kg)) /
          Math.max(
            1,
            Math.round(
              (new Date(`${latest.weight_date}T00:00:00`).getTime() -
                new Date(`${oldest.weight_date}T00:00:00`).getTime()) /
                (1000 * 60 * 60 * 24),
            ),
          )
        : null;

    profitByAnimal.set(animal.id, {
      animalId: animal.id,
      earTag: animal.ear_tag,
      name: animal.name,
      breed: animal.breed,
      sex: animal.sex,
      status: animal.status,
      lotId: animal.lot_id,
      lotName: getRelationName(animal.lots),
      daysInFarm,
      totalIncome: 0,
      totalExpense: 0,
      feedCost: 0,
      margin: 0,
      costPerDay: 0,
      roiPercent: null,
      latestWeight: latest ? Number(latest.weight_kg) : null,
      adg: adg == null ? null : Math.round(adg * 1000) / 1000,
    });
  }

  for (const [transactionId, transactionLinks] of linksByTransaction) {
    const transaction = transactionById.get(transactionId);

    if (!transaction || transactionLinks.length === 0) {
      continue;
    }

    const splitAmount = Number(transaction.total_amount) / transactionLinks.length;

    for (const link of transactionLinks) {
      const animal = profitByAnimal.get(link.animal_id);

      if (!animal) {
        continue;
      }

      const amount = link.allocation_amount == null
        ? splitAmount
        : Number(link.allocation_amount);

      if (!Number.isFinite(amount) || amount <= 0) {
        continue;
      }

      if (transaction.type === 'income') {
        animal.totalIncome += amount;
      } else {
        animal.totalExpense += amount;

        if (
          transaction.category === 'feed' ||
          feedMovementTransactionIds.has(transaction.id)
        ) {
          animal.feedCost += amount;
        }
      }
    }
  }

  for (const animal of profitByAnimal.values()) {
    animal.totalIncome = roundMoney(animal.totalIncome);
    animal.totalExpense = roundMoney(animal.totalExpense);
    animal.feedCost = roundMoney(animal.feedCost);
    animal.margin = roundMoney(animal.totalIncome - animal.totalExpense);
    animal.costPerDay = roundMoney(animal.totalExpense / animal.daysInFarm);
    animal.roiPercent =
      animal.totalExpense > 0
        ? Math.round((animal.margin / animal.totalExpense) * 10000) / 100
        : null;
  }

  return Array.from(profitByAnimal.values()).sort((a, b) => b.margin - a.margin);
});
