'use strict';
// 統一省エネラベルの単価（27 円/kWh）は constants.js の SOURCES.catalog.labelPrice に 1 か所で持つ。
// 頁の字（guide.html・index.html）に出るラベルの単価が、どれもその値と同じか（yorozu-plans D1594・Q-1913）。定数を変えると落ちる
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const K = require('../constants.js');

const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const LP = K.SOURCES.catalog.labelPrice;

// ラベルの単価を言う字の形（31 円の家電公取協の単価の字は拾わない）
const FORMS = [
  /省エネラベル\s*(\d+)\s*円/g,
  /1kWh\s*あたり\s*(\d+)\s*円/g,
  /単価(?:の欄)?を\s*(\d+)\s*に/g,
  /目安電気料金」は\s*(\d+)\s*円\/kWh/g,
];
const found = html => FORMS.flatMap(re => [...html.matchAll(re)].map(m => Number(m[1])));

// 頁ごとの、ラベルの単価の字の数（main の字のとおり。字が消えたり増えたりしたら数え直す）
const PAGES = [['guide.html', 9], ['index.html', 1]];

test('labelPrice は 27 円/kWh・頁・確かめた日を持つ', () => {
  assert.equal(typeof LP.value, 'number');
  assert.ok(LP.pages.length > 0 && LP.pages.every(n => Number.isInteger(n) && n >= 1 && n <= 284));
  assert.match(LP.checked, /^\d{4}-\d{2}-\d{2}$/);
});

for (const [file, count] of PAGES) {
  test(`${file} に出るラベルの単価は、どれも constants.js の値と同じ`, () => {
    const nums = found(read(file));
    assert.equal(nums.length, count, `${file} のラベルの単価の字の数`);
    for (const n of nums) assert.equal(n, LP.value, `${file} の ${n} 円`);
  });
}
