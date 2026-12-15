import { cache } from 'react';
import { recordAuditEvent } from '@/lib/domain/audit/audit.service';
import {
  normalizeCreateFeedMovementInput,
  normalizeCreateFeedProductInput,
} from '@/lib/domain/feed/feed.schema';
import type {
  CreateFeedMovementInput,
  CreateFeedProductInput,
  FeedMovementType,
  FeedProduct,
  FeedStockMovement,
} from '@/lib/domain/feed/feed.types';
import { createClient } from '@/lib/supabase/server';

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

type FeedProductRow = {
  id: string;
  farm_id: string;
  name: string;
  category: FeedProduct['category'];
  supplier_name: string | null;
  unit: 'kg';
  daily_consumption_kg: string | number | null;
  notes: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
};

type FeedMovementRow = {
  id: string;
  farm_id: string;
  product_id: string;
  transaction_id: string | null;
  type: FeedMovementType;
  quantity_kg: string | number;
  movement_date: string;
  notes: string | null;
  unit_cost_eur: string | number | null;
  created_by: string;
  created_at: string;
  updated_at: string;
};

function mapMovement(row: FeedMovementRow): FeedStockMovement {
  return {
    id: row.id,
    farmId: row.farm_id,
    productId: row.product_id,
    transactionId: row.transaction_id,
    type: row.type,
    quantityKg: String(row.quantity_kg),
    movementDate: row.movement_date,
    notes: row.notes,
    unitCostEur: row.unit_cost_eur == null ? null : String(row.unit_cost_eur),
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapProduct(row: FeedProductRow, movements: FeedStockMovement[]): FeedProduct {
  const stockKg = movements
    .filter((movement) => movement.productId === row.id)
    .reduce((sum, movement) => {
      const quantity = Number(movement.quantityKg);
      return movement.type === 'out' ? sum - quantity : sum + quantity;
    }, 0);
  const dailyConsumption = row.daily_consumption_kg == null
    ? null
    : Number(row.daily_consumption_kg);

  return {
    id: row.id,
    farmId: row.farm_id,
    name: row.name,
    category: row.category,
    supplierName: row.supplier_name,
    unit: row.unit,
    dailyConsumptionKg: row.daily_consumption_kg == null
      ? null
      : String(row.daily_consumption_kg),
    notes: row.notes,
    stockKg,
    estimatedDaysRemaining:
      dailyConsumption && dailyConsumption > 0
        ? Math.max(0, Math.floor(stockKg / dailyConsumption))
        : null,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function getAuthenticatedUser(supabase: SupabaseClient) {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error) {
    throw new Error(error.message);
  }

  if (!user) {
    throw new Error('Authentication required');
  }

  return user;
}

async function fetchFeedMovementsForFarm(farmId: string, supabase: SupabaseClient) {
  const { data, error } = await supabase
    .from('feed_stock_movements')
    .select('id,farm_id,product_id,transaction_id,type,quantity_kg,movement_date,notes,unit_cost_eur,created_by,created_at,updated_at')
    .eq('farm_id', farmId)
    .order('movement_date', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as FeedMovementRow[]).map(mapMovement);
}

const getFeedMovementsForFarmCached = cache(async (farmId: string) => {
  const supabase = await createClient();
  return fetchFeedMovementsForFarm(farmId, supabase);
});

export async function getFeedMovementsForFarm(farmId: string, customClient?: SupabaseClient) {
  if (!customClient) {
    return getFeedMovementsForFarmCached(farmId);
  }
  return fetchFeedMovementsForFarm(farmId, customClient);
}

async function fetchFeedProductsForFarm(farmId: string, supabase: SupabaseClient, customClient?: SupabaseClient) {
  const [productsResult, movements] = await Promise.all([
    supabase
      .from('feed_products')
      .select('id,farm_id,name,category,supplier_name,unit,daily_consumption_kg,notes,created_by,created_at,updated_at')
      .eq('farm_id', farmId)
      .order('created_at', { ascending: false }),
    getFeedMovementsForFarm(farmId, customClient),
  ]);

  if (productsResult.error) {
    throw new Error(productsResult.error.message);
  }

  return ((productsResult.data ?? []) as FeedProductRow[]).map((product) =>
    mapProduct(product, movements),
  );
}

const getFeedProductsForFarmCached = cache(async (farmId: string) => {
  const supabase = await createClient();
  return fetchFeedProductsForFarm(farmId, supabase);
});

export async function getFeedProductsForFarm(farmId: string, customClient?: SupabaseClient) {
  if (!customClient) {
    return getFeedProductsForFarmCached(farmId);
  }
  return fetchFeedProductsForFarm(farmId, customClient, customClient);
}

export async function createFeedProductForFarm(input: CreateFeedProductInput) {
  const normalized = normalizeCreateFeedProductInput(input);
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);

  const { data, error } = await supabase
    .from('feed_products')
    .insert({
      farm_id: normalized.farmId,
      name: normalized.name,
      category: normalized.category,
      supplier_name: normalized.supplierName,
      daily_consumption_kg: normalized.dailyConsumptionKg,
      notes: normalized.notes,
      created_by: user.id,
    })
    .select('id,farm_id,name,category,supplier_name,unit,daily_consumption_kg,notes,created_by,created_at,updated_at')
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new Error('feed_product_duplicate');
    }

    throw new Error(error.message);
  }

  await recordAuditEvent({
    farmId: normalized.farmId,
    actorUserId: user.id,
    action: 'feed.product_created',
    entityType: 'feed_product',
    entityId: (data as FeedProductRow).id,
    metadata: {
      name: normalized.name,
    },
  });

  return mapProduct(data as FeedProductRow, []);
}

export async function createFeedMovementForFarm(input: CreateFeedMovementInput) {
  const normalized = normalizeCreateFeedMovementInput(input);
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);

  const { data, error } = await supabase
    .from('feed_stock_movements')
    .insert({
      farm_id: normalized.farmId,
      product_id: normalized.productId,
      type: normalized.type,
      quantity_kg: normalized.quantityKg,
      movement_date: normalized.movementDate,
      notes: normalized.notes,
      unit_cost_eur: normalized.unitCostEur,
      created_by: user.id,
    })
    .select('id,farm_id,product_id,transaction_id,type,quantity_kg,movement_date,notes,unit_cost_eur,created_by,created_at,updated_at')
    .single();

  if (error) {
    throw new Error(error.message);
  }

  const movement = mapMovement(data as FeedMovementRow);

  await recordAuditEvent({
    farmId: movement.farmId,
    actorUserId: user.id,
    action: 'feed.movement_created',
    entityType: 'feed_stock_movement',
    entityId: movement.id,
    metadata: {
      productId: movement.productId,
      type: movement.type,
      quantityKg: movement.quantityKg,
    },
  });

  return movement;
}
