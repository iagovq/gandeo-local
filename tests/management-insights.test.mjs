import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('management migration adds compatible lot groups and atomic historical moves', () => {
  const migration = read('supabase/migrations/20260919185716_herd_management_history_and_stats.sql');
  assert.match(migration, /management_family/);
  assert.match(migration, /lot_sire_exposures/);
  assert.match(migration, /management_alert_preferences/);
  assert.match(migration, /move_animals_between_lots/);
  assert.match(migration, /left_at = p_effective_date/);
  assert.match(migration, /animal_not_found/);
});

test('feed data stores categories and unit prices without making quantities mandatory', () => {
  const migration = read('supabase/migrations/20260919185716_herd_management_history_and_stats.sql');
  assert.match(migration, /feed_products[\s\S]*category text/);
  assert.match(migration, /feed_stock_movements[\s\S]*unit_cost_eur/);
  assert.match(read('components/dashboard/FeedPanel.tsx'), /name="category"/);
  assert.match(read('components/dashboard/FeedPanel.tsx'), /name="unitCostEur"/);
});

test('management stats expose per-animal days, annual totals, timeline and attention signals', () => {
  const stats = read('lib/domain/management/management.stats.ts');
  assert.match(stats, /buildManagementAnimalStats/);
  assert.match(stats, /daysPastureOnly/);
  assert.match(stats, /daysSilo/);
  assert.match(stats, /estimatedFeedCostEur/);
  assert.match(stats, /buildManagementAnnualStats/);
  assert.match(stats, /buildManagementLotSnapshots/);
  assert.match(stats, /deriveManagementAttention/);
  assert.match(read('lib/domain/management/management.service.ts'), /recordManagementAlertForFarm/);
});

test('animals workspace exposes fast lot changes, parcel/feed templates and historical management', () => {
  const panel = read('components/dashboard/ManagementInsightsPanel.tsx');
  const page = read('app/[locale]/dashboard/animals/page.tsx');
  assert.match(panel, /moveManagementAnimalsAction/);
  assert.match(panel, /assignManagementPastureAction/);
  assert.match(panel, /createManagementFeedTemplateAction/);
  assert.match(panel, /createManagementSireExposureAction/);
  assert.match(panel, /updateManagementAlertsAction/);
  assert.match(panel, /data-management-panel/);
  assert.match(panel, /timeline/);
  assert.match(page, /ManagementInsightsPanel/);
  assert.match(page, /getManagementOverviewForFarm/);
});

test('management lists identify active animals without observations and occupied lots without feed', async () => {
  const { deriveManagementAttention } = await import('../lib/domain/management/management.stats.ts');
  const source = {
    animals: [{ id: 'a', status: 'active' }, { id: 'b', status: 'active' }, { id: 'c', status: 'archived' }],
    lots: ['full', 'empty'].map(id => ({ id, name: id, status: 'active', managementFamily: 'location', purpose: 'pasture' })),
    memberships: [{ id: 'm', animalId: 'a', lotId: 'full', joinedDate: '2020-01-01', leftDateExclusive: null }],
    lotFeedAssignments: [], animalFeedAssignments: [], rotations: [], feedPlans: [],
    feedOverrides: [], feedRecords: [], feedMovements: [], exposures: [],
  };
  const [missing, review] = deriveManagementAttention(source, 2025);
  assert.deepEqual(missing.animalIds, ['b']);
  assert.deepEqual(missing.lotIds, ['full']);
  assert.equal(missing.count, 2);
  assert.deepEqual(review.animalIds, ['b']);
  assert.equal(review.count, 1);
  assert.deepEqual(deriveManagementAttention(source, 2025, [
    { animalId: 'a', daysObserved: 1 }, { animalId: 'b', daysObserved: 1 },
  ])[1].animalIds, []);
});
