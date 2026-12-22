'use strict';
// 買い替えで片方だけ入れた時（Q-2335）: もう片方は、欄に見えている例の値で答えを出す
// main.js の repAnswer と、それが使う小さい関数をそのまま取り出して走らせる
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Calc = require('../calc.js');
const K = require('../constants.js');

const src = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
const between = (from, to) => {
  const i = src.indexOf(from), j = src.indexOf(to, i);
  assert.ok(i >= 0 && j > i, from);
  return src.slice(i, j);
};
const body = between('  function num(v)', '\n\n') + between('  var EX = K.REPLACE_EXAMPLE;', '  function renderRep()');
function answer(rep) {
  const state = { unitPrice: '', rep: Object.assign({ method: 'annual', old: '', neu: '', hours: '8', days: '30', qty: '1', price: '' }, rep) };
  const PRESET = Object.fromEntries(K.PRESETS.map((p) => [p.key, p]));
  return new Function('K', 'Calc', 'PRESET', 'state', body + '\nreturn repAnswer();')(K, Calc, PRESET, state);
}
const three = (a) => [a.saving, a.span, a.years];

test('今の製品 600 だけ（価格 150,000）: 286 を打った時と同じ 3 つの答え。1 行に例の値が在る', () => {
  const one = answer({ price: '150000', old: '600' });
  assert.deepEqual(three(one), ['年 9,734 円 安くなる', '97,340 円 安くなる', '15.4 年']);
  assert.deepEqual(three(one), three(answer({ price: '150000', old: '600', neu: '286' })));
  assert.equal(one.filled, true);
  assert.equal(one.head, '買い替えたら（買い替える製品は冷蔵庫の例）');
  assert.equal(one.detail, '今の製品 年 600 kWh から、例の冷蔵庫（400L 台） 年 286 kWh。単価 31 円/kWh で計算。');
});

test('買い替える製品 286 だけ: 両方空の例と同じ 3 つの答え', () => {
  for (const price of ['', '150000']) assert.deepEqual(three(answer({ price, neu: '286' })), three(answer({ price })));
  const a = answer({ price: '150000', neu: '286' });
  assert.equal(a.years, '53.6〜95.9 年');
  assert.equal(a.detail, '例の 10 年前の冷蔵庫 年 336〜376 kWh から、買い替える製品 年 286 kWh。単価 31 円/kWh で計算。');
});

test('買い替える製品の値が例の幅の中・上: 高く・安くを両端で言い分ける', () => {
  const mid = answer({ price: '150000', neu: '350' });
  assert.match(mid.saving, /^年 [\d,]+ 円 高くなる〜[\d,]+ 円 安くなる$/);
  assert.match(mid.years, /^[\d.]+ 年〜元は取れない$/);
  const over = answer({ price: '150000', neu: '500' });
  assert.match(over.saving, /^年 [\d,]+〜[\d,]+ 円 高くなる$/);
  assert.equal(over.years, '元は取れない');
});

test('W の比べ方には例の値が無いので、片方だけの間は答えを出さない', () => {
  assert.deepEqual(three(answer({ method: 'wh', old: '100' })), ['—', '—', '—']);
  assert.deepEqual(three(answer({ method: 'wh', neu: '100' })), ['—', '—', '—']);
});

test('両方入れた時の 1 行は、入れた値の額', () => {
  const a = answer({ price: '150000', old: '600', neu: '286' });
  assert.equal(a.head, '買い替えたら');
  assert.match(a.detail, /^今の製品 年 18,600 円（600 kWh）から、買い替え後 年 8,866 円（286 kWh）。単価 31 円\/kWh で計算。/);
});
