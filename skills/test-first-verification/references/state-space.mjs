// Explore a trusted, synchronous safety model. The entire history relevant to
// future steps must be in the state, including any outstanding operation.
function identify(state) {
  if (!state || Object.getPrototypeOf(state) !== Object.prototype) throw new Error('Expected a flat state record');
  const entries = Object.keys(state).sort().map(key => [key, state[key]]);
  if (Reflect.ownKeys(state).length !== entries.length || entries.some(([key, value]) =>
    !Object.hasOwn(Object.getOwnPropertyDescriptor(state, key), 'value') ||
    !(typeof value === 'boolean' || typeof value === 'string' || (Number.isSafeInteger(value) && !Object.is(value, -0)))
  )) throw new Error('Use only enumerable string keys with boolean, string or safe integer values (no -0)');
  Object.freeze(state);
  return JSON.stringify(entries);
}

export function explore({ initial, next, invariant }, { maxStates = 10000, maxTransitions = 50000 } = {}) {
  if (![maxStates, maxTransitions].every(n => Number.isSafeInteger(n) && n > 0)) throw new Error('Invalid search limits');
  const queue = [{ state: initial }];
  const seen = new Set([identify(initial)]);
  let transitions = 0;
  const result = (status, details = {}) => ({
    status, states: seen.size, transitions, maxStates, maxTransitions, ...details,
  });
  function violation(node) {
    const holds = invariant(node.state);
    if (typeof holds !== 'boolean') throw new Error('Invariant must return a boolean');
    if (holds) return;
    const trace = [];
    for (let cursor = node; cursor; cursor = cursor.parent) {
      const { parent, ...step } = cursor;
      trace.push(step);
    }
    return result('counterexample', { trace: trace.reverse() });
  }

  const start = violation(queue[0]);
  if (start) return start;
  for (const parent of queue) {
    const steps = next(parent.state);
    if (!Array.isArray(steps)) throw new Error('Expected an array of enabled transitions');
    for (const { action, owner, to } of steps) {
      if (![action, owner].every(x => typeof x === 'string' && x.trim())) throw new Error('Missing action or owner');
      if (transitions === maxTransitions) return result('inconclusive', { reason: 'maxTransitions' });
      transitions++;
      const key = identify(to);
      if (seen.has(key)) continue;
      if (seen.size === maxStates) return result('inconclusive', { reason: 'maxStates' });
      seen.add(key);
      const node = { parent, action, owner, state: to };
      const failure = violation(node);
      if (failure) return failure;
      queue.push(node);
    }
  }
  return result('exhausted');
}
