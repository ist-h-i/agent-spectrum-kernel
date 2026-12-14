export const confirm = (price, discount) => ({ total: Math.floor(price - discount) });
