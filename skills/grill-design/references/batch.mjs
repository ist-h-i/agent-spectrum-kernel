// The catalog adapter owns the provider's two-key request limit.
export function batch(ids, read) {
  const prices = [];
  for (let i = 0; i < ids.length; i += 2) prices.push(...read(ids.slice(i, i + 2)));
  return prices;
}
