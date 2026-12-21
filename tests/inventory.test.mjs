import test from "node:test";
import assert from "node:assert/strict";
import { seed, adjust, transact } from "../lib/inventory.ts";

test("adjustments record stock movements", () => {
  const initial = seed();
  const result = adjust(initial, "p1", 5, "Count");
  assert.equal(result.products[0].stock, initial.products[0].stock + 5);
  assert.equal(result.movements[0].change, 5);
  assert.equal(result.movements[0].reason, "Count");
  assert.throws(() => adjust(initial, "p1", -10000, "Count"));
});
test("sales reduce stock and purchases increase it", () => {
  const initial = seed();
  const sale = transact(initial, "sale", [{productId:"p1",quantity:2},{productId:"p2",quantity:1}]);
  assert.equal(sale.products[0].stock, initial.products[0].stock - 2);
  assert.equal(sale.transactions[0].total, 2 * 79 + 99);
  assert.equal(sale.movements[0].change, -1);
  const purchase = transact(sale, "purchase", [{productId:"p1",quantity:4}], "Supplier");
  assert.equal(purchase.products[0].stock, initial.products[0].stock + 2);
  assert.equal(purchase.transactions[0].total, 4 * 42);
  assert.equal(purchase.movements[0].change, 4);
});
test("invalid transactions leave the input unchanged", () => {
  const initial = seed();
  const snapshot = JSON.stringify(initial);
  assert.throws(() => transact(initial, "sale", [{productId:"p1",quantity:1},{productId:"p6",quantity:1}]));
  assert.equal(JSON.stringify(initial), snapshot);
  assert.throws(() => transact(initial, "sale", [{productId:"p1",quantity:100},{productId:"p1",quantity:100}]));
});
test("seed movement totals match current stock", () => {
  const s = seed();
  for (const p of s.products) assert.equal(s.movements.filter(m=>m.productId===p.id).reduce((n,m)=>n+m.change,0),p.stock);
});

