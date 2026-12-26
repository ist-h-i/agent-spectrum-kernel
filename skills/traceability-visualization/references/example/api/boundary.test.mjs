import test from 'node:test';
import assert from 'node:assert/strict';
import * as order from './order.mjs';

// Deliberately references revision two. A passing run does not cover revision three.
// @trace {"kind":"architecture_constraint","artifact_id":"order__price-calculation--architecture-constraint","item_id":"imports","observed_revision":2,"check_kind":"structure"}
test("注文確定の入口だけを公開する", () => {
  assert.deepEqual(Object.keys(order), ['confirm']);
});

// @trace {"namespace":"orders","kind":"requirement","artifact_id":"order__confirmed-total--requirement","observed_revision":2}
test("注文に確定総額が含まれる", () => {
  assert.deepEqual(order.confirm(110, 5), { total: 105 });
});
