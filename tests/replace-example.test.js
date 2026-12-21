'use strict';
// 開いた時点の買い替えの例（yorozu-plans QUEUE Q-2205・D1871）
// 例の答えは、同じ値（今の製品 = 一覧の冷蔵庫の kWh/年 ÷ (1 − 率)、買い替える製品 = 一覧の冷蔵庫の kWh/年）を欄に入れた時の答えと同じ。
// 率は REPLACE_HINTS の冷蔵庫の pct（出典 choice の字と同じ数）。例は価格を持たない
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../calc.js');
const K = require('../constants.js');

const EX = K.REPLACE_EXAMPLE;
const HINT = K.REPLACE_HINTS.find((h) => h.name === EX.hint);
const NEW = K.PRESETS.find((p) => p.key === EX.preset).annualKwh;
const UNIT = K.UNIT_PRICE.value;

test('例の品目は一覧の冷蔵庫（401〜450L・286 kWh/年）で、率は省エネポータルの約 15〜24%', () => {
  assert.equal(EX.preset, 'fridge');
  assert.equal(NEW, 286);
  assert.deepEqual(HINT.pct, [15, 24]);
  assert.equal(HINT.source, 'choice');
  assert.equal(K.SOURCES.choice.checked, '2026-12-21');
  assert.match(HINT.text, /約 15〜24% の省エネ/);
  assert.equal(EX.years, 10);
});

test('例は価格を持たない（定数に price を置かない）', () => {
  assert.equal(EX.price, undefined);
  const src = fs.readFileSync(path.join(__dirname, '..', 'constants.js'), 'utf8');
  const start = src.indexOf('    REPLACE_EXAMPLE:');
  const body = src.slice(start, src.indexOf('\n', start));
  assert.doesNotMatch(body, /price/);
});

for (const price of [0, 150000]) {
  test(`例の答えは、同じ値を欄に入れた時の答えと同じ（価格 ${price}）`, () => {
    const ex = C.replaceExample(NEW, HINT.pct, UNIT, price);
    [[ex.low, HINT.pct[0]], [ex.high, HINT.pct[1]]].forEach(([got, rate]) => {
      const typed = C.replacement({ method: 'annual', oldAnnualKwh: NEW / (1 - rate / 100), newAnnualKwh: NEW, hours: 8, days: 30, qty: 1, price, unitPrice: UNIT });
      assert.deepEqual(got, typed);
    });
  });
}

test('幅の両端の額（単価 31 円/kWh）: 1 年 1,565〜2,800 円、10 年 15,646〜27,998 円', () => {
  const ex = C.replaceExample(NEW, HINT.pct, UNIT, 0);
  assert.equal(Math.round(ex.low.oldKwhYear), 336);
  assert.equal(Math.round(ex.high.oldKwhYear), 376);
  assert.equal(Math.round(ex.low.savingYear), 1565);
  assert.equal(Math.round(ex.high.savingYear), 2800);
  assert.equal(Math.round(ex.low.savingYear * EX.years), 15646);
  assert.equal(Math.round(ex.high.savingYear * EX.years), 27998);
  assert.equal(ex.low.years, 0);   // 価格 0 は 0 年（画面は「価格を入れてください」）
});

test('価格を入れると年数が出る。図の上限（30 年）を超えてもそのまま', () => {
  const ex = C.replaceExample(NEW, HINT.pct, UNIT, 150000);
  assert.equal(Math.round(ex.high.years * 10) / 10, 53.6);
  assert.equal(Math.round(ex.low.years * 10) / 10, 95.9);
  assert.ok(ex.high.years > K.PAYBACK_YEARS.max);
});
