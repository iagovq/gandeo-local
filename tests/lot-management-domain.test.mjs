import assert from 'node:assert/strict';
import test from 'node:test';

import { normalizeUpdateLotInput } from '../lib/domain/lots/lot.schema.ts';
import { getLotMembershipChangesForOperation } from '../lib/domain/lots/lot-membership-form.ts';
import { getRetiredStatus } from '../lib/domain/animals/animal-retirement-rules.ts';

test('normalizes editable lot data and rejects a blank name', () => {
  assert.deepEqual(
    normalizeUpdateLotInput({
      farmId: ' farm-1 ',
      lotId: ' lot-1 ',
      name: '  Novillas  ',
      purpose: 'breeding',
      description: '  Revisión primavera  ',
      status: 'active',
    }),
    {
      farmId: 'farm-1',
      lotId: 'lot-1',
      name: 'Novillas',
      purpose: 'breeding',
      managementFamily: 'location',
      description: 'Revisión primavera',
      status: 'active',
    },
  );

  assert.throws(
    () => normalizeUpdateLotInput({ farmId: 'farm-1', lotId: 'lot-1', name: '   ' }),
    { message: 'lot_name_required' },
  );
});

test('adding animals to a lot preserves their other active memberships', () => {
  assert.deepEqual(
    getLotMembershipChangesForOperation({
      operation: 'add',
      activeLotIds: ['lot-a', 'lot-b'],
      targetLotId: 'lot-c',
    }),
    { lotIdsToClose: [], lotIdsToCreate: ['lot-c'] },
  );
});

test('moving animals to a lot closes other memberships but keeps the target', () => {
  assert.deepEqual(
    getLotMembershipChangesForOperation({
      operation: 'move',
      activeLotIds: ['lot-a', 'lot-b'],
      targetLotId: 'lot-b',
    }),
    { lotIdsToClose: ['lot-a'], lotIdsToCreate: [] },
  );
});

test('sacrificed animals use the dead status while sold animals use sold', () => {
  assert.equal(getRetiredStatus('slaughtered'), 'dead');
  assert.equal(getRetiredStatus('sold'), 'sold');
  assert.equal(getRetiredStatus('exported'), 'exported');
});
