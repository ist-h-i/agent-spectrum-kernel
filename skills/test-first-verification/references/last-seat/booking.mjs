// Offline CLI fixture. Each occurrence of a customer advances one operation.
import { readFileSync } from 'node:fs';

let seats = 1;
const seen = new Set();
const pending = new Set();
const booked = [];
function read(person) {
  seen.add(person);
  if (seats) pending.add(person);
}
function commit(person) {
  pending.delete(person);
  if (seats > 0) {
    seats--;
    booked.push(person);
  }
}

const before = seats;
for (const person of JSON.parse(readFileSync(0, 'utf8'))) {
  if (pending.has(person)) commit(person);
  else if (!seen.has(person)) read(person);
}
console.log(JSON.stringify({ before, booked, remaining: seats }));
