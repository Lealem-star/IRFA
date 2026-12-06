import assert from 'node:assert/strict';
import { test } from 'node:test';
import { kebeleBelongsToSubCity, reviewItemIdsAreValid } from '../src/utils/workflowGuards.js';

test('review item decisions must be unique and belong to the reviewed request', () => {
  assert.equal(reviewItemIdsAreValid(['item-1', 'item-2'], ['item-1', 'item-2']), true);
  assert.equal(reviewItemIdsAreValid(['item-1', 'foreign-item'], ['item-1', 'item-2']), false);
  assert.equal(reviewItemIdsAreValid(['item-1', 'item-1'], ['item-1', 'item-2']), false);
});

test('a Kebele must have the selected Sub-City assignment', () => {
  assert.equal(kebeleBelongsToSubCity('subcity-1', 'subcity-1'), true);
  assert.equal(kebeleBelongsToSubCity('subcity-1', 'subcity-2'), false);
  assert.equal(kebeleBelongsToSubCity(null, 'subcity-1'), false);
});
