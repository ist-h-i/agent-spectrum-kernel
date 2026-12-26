import { explore } from '../state-space.mjs';

const [, , design = 'guarded', ...extra] = process.argv;
if (!['split', 'guarded'].includes(design) || extra.length) {
  console.error('Use model.mjs [guarded|split]');
  process.exit(2);
}

// Each request reads once and, if available, tries to commit once.
// The split design trusts that old read. Guarded rechecks at the write.
const result = explore({
  initial: { A: 'new', B: 'new' },
  invariant: ({ A, B }) => !(A === 'booked' && B === 'booked'),
  next(state) {
    const available = !Object.values(state).includes('booked');
    return ['A', 'B'].flatMap(person => {
      const phase = state[person];
      if (!['new', 'pending'].includes(phase)) return [];
      const read = phase === 'new';
      const allowed = available || (!read && design === 'split');
      const outcome = allowed ? (read ? 'pending' : 'booked') : 'refused';
      return [{
        action: person + (read ? ' read' : ' commit'),
        owner: read ? 'booking.mjs#read' : 'booking.mjs#commit',
        to: { ...state, [person]: outcome },
      }];
    });
  },
});

console.log('reservation__last-seat--specification@2#no-overbooking · ' + design + ' · at most one booking');
console.log('Two clients, one seat, atomic steps. No failures, retries, database or liveness claim.');
const { trace, ...summary } = result;
console.log(JSON.stringify(summary));
if (trace) {
  console.log(trace.map(({ action, owner, state }) =>
    (action ? action + ' [' + owner + '] ' : '') + 'A=' + state.A + ', B=' + state.B
  ).join('\n  → '));
  console.log('Both customers received the same seat. Check availability at the shared write.');
}
process.exitCode = { exhausted: 0, counterexample: 1, inconclusive: 2 }[result.status];
