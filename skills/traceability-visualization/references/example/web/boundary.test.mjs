import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { display } from './order.mjs';

/**
 * @trace {
 *   "namespace": "web",
 *   "kind": "architecture_constraint",
 *   "artifact_id": "order__price-calculation--architecture-constraint",
 *   "item_id": "imports",
 *   "observed_revision": 2,
 *   "check_kind": "structure"
 * }
 */
test("表示専用モジュールに静的な import はない", () => {
  const source = readFileSync(new URL('./order.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /^\s*import\b/m);
});

// @trace {"namespace":"orders","kind":"requirement","artifact_id":"order__confirmed-total--requirement","observed_revision":2}
test("応答の総額をそのまま表示する", () => {
  assert.equal(display({ total: 105 }), 105);
});
