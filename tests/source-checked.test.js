'use strict';
// e-Stat の 3 出典は、出典ごとに確かめた日（SOURCES[…].checked）を持つ（yorozu-plans D1611・Q-1953）。
// ファイル全体の CHECKED は個別の日を持たない出典の日で、画面の「確認日」はそのまま。
// HOUSEHOLD・HOUSEHOLD_MONTHLY の確認日は出典の側を参照する（同じ日を 2 か所に書かない）。値を 1 つ変えると落ちる
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const K = require('../constants.js');

// 出典の key・sid・確かめた日（e-Stat で開いて読んだ日）
const ESTAT = [
  ['kakei2p', '0002070009', '2026-11-17'],
  ['kakei1p', '0003000797', '2026-11-17'],
  ['kakeiMonthly', '0002070008', '2026-11-18'],
];

for (const [key, sid, day] of ESTAT) {
  test(`${key}（sid=${sid}）は確かめた日 ${day} を持ち、ファイル全体の CHECKED と別の日`, () => {
    const s = K.SOURCES[key];
    assert.equal(s.url, `https://www.e-stat.go.jp/dbview?sid=${sid}`);
    assert.equal(s.checked, day);
    assert.notEqual(s.checked, K.CHECKED);
  });
}

test('CHECKED（画面の確認日）は 2026-11-12 のまま', () => {
  assert.equal(K.CHECKED, '2026-11-12');
});

test('HOUSEHOLD・HOUSEHOLD_MONTHLY の確認日は出典の checked から作り、本体には書かない', () => {
  const rowsDays = K.HOUSEHOLD.rows.map((r) => K.SOURCES[r.source].checked);
  assert.equal(K.HOUSEHOLD.checked, rowsDays.sort()[0]);
  assert.equal(K.HOUSEHOLD.checked, '2026-11-17');
  assert.equal(K.HOUSEHOLD_MONTHLY.checked, K.SOURCES[K.HOUSEHOLD_MONTHLY.source].checked);
  assert.equal(K.HOUSEHOLD_MONTHLY.checked, '2026-11-18');

  // 本体の字に checked: の日付を置いていない（置くと出典の側と 2 か所になる）
  const src = fs.readFileSync(path.join(__dirname, '..', 'constants.js'), 'utf8');
  for (const name of ['HOUSEHOLD', 'HOUSEHOLD_MONTHLY']) {
    const start = src.indexOf(`    ${name}: {`);
    assert.ok(start >= 0, name);
    const body = src.slice(start, src.indexOf('\n    },', start));
    assert.doesNotMatch(body, /checked:\s*'/, `${name} の本体に checked の日付`);
  }
});
