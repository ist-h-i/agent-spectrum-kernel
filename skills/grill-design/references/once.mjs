// The quote owns this map. It must not survive a change of quote or customer.
export function once(ids, lookup) {
  const distinct = [...new Set(ids)];
  const prices = lookup(distinct);
  const byId = new Map(distinct.map((id, index) => [id, prices[index]]));
  return ids.map(id => byId.get(id));
}
