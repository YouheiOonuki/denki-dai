'use strict';
// 使い方の頁（guide.html）に手で書いた数が、画面と同じ定数（constants.js）と同じか（yorozu-plans D1899・Q-2223）。
// 見るのは 3 つ: 買い替えの率（REPLACE_HINTS）、目安単価（UNIT_PRICE）、エアコンと冷蔵庫の初期値（PRESETS の annualKwh）。
// ラベルの 27 円は label-price.test.js、確認日は guide-date.test.js が見る
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const K = require('../constants.js');

const html = fs.readFileSync(path.join(__dirname, '..', 'guide.html'), 'utf8');
const all = (re) => [...html.matchAll(re)].map((m) => m[1]);
const pct = (name) => K.REPLACE_HINTS.find((h) => h.name === name).text.match(/約 ([\d〜]+)%/)[1];
const kwh = (key) => K.PRESETS.find((p) => p.key === key).annualKwh;

// 頁の字の形と、相手の定数、頁に出る数（字が消えたり増えたりしたら数え直す）
const VALUES = [
  ['買い替えの率: 冷蔵庫', /冷蔵庫は 10 年前と比べて約 ([\d〜]+)%/g, pct('冷蔵庫'), 1],
  ['買い替えの率: エアコン', /エアコンは約 ([\d〜]+)%/g, pct('エアコン'), 1],
  ['買い替えの率: 温水洗浄便座', /温水洗浄便座は約 ([\d〜]+)%/g, pct('温水洗浄便座'), 1],
  ['買い替えの率: 照明', /白熱電球と比べて約 ([\d〜]+)%/g, pct('照明'), 1],
  ['目安単価', /(?:目安単価|単価の|単価|です。|kWh・|家電公取協の|金額は) ?([\d.]+) ?円(?:\/kWh|なら|）とは)/g, K.UNIT_PRICE.value, 11],
  ['エアコンの初期値', /期間消費電力量の平均 ([\d.]+)kWh/g, kwh('aircon'), 2],
  ['冷蔵庫の初期値', /年間消費電力量の平均 ([\d.]+)kWh/g, kwh('fridge'), 2],
];

test('使い方の頁の率・目安単価・初期値の kWh は、どれも constants.js の値と同じ', () => {
  for (const [name, re, want, count] of VALUES) {
    assert.deepEqual(all(re), Array(count).fill(String(want)), name);
  }
  // 率は、上の 4 つのほかに頁に無い
  assert.equal(all(/([\d〜]+) ?[%％]/g).length, 4, '頁の率の数');
});
