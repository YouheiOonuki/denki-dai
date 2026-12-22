// 順位の図の棒の長さ（rankFrac）と、買い替えの図の印の刻み（stepValue）
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../calc.js');

test('棒の長さ ＝ 月の額 ÷ 物差しの額。物差し 0 なら 0', () => {
  assert.equal(C.rankFrac(500, 1000), 0.5);
  assert.equal(C.rankFrac(1000, 1000), 1);
  assert.equal(C.rankFrac(10, 0), 0);
  assert.equal(C.rankFrac(0, 1000), 0);
});

test('刻みにそろえ、両端で止まる', () => {
  assert.equal(C.stepValue(150000, 1000, 0, 200000, 1000), 151000);
  assert.equal(C.stepValue(199500, 1000, 0, 200000, 1000), 200000);
  assert.equal(C.stepValue(500, -1000, 0, 200000, 1000), 0);
  assert.equal(C.stepValue('', 1000, 0, 200000, 1000), 1000);
  assert.equal(C.stepValue(0.2, 0.25, 0, 24, 0.25), 0.5);   // 刻みに乗っていない値
});
