'use strict';
// 型 A（yorozu-plans D992・Q-1199）: <main> の最初の段落は答えの文。今の最初の段落（「▶ …」のリンク）は字を変えずにその後ろ。
// title・description・h1 は変えない（このテストは見ない。字は行のまま）
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const firstP = html => {
  const main = html.slice(html.indexOf('<main'));
  return { main, text: main.match(/<p\b[^>]*>([\s\S]*?)<\/p>/)[1] };
};

const PAGES = [
  ["guide.html",
    "家電の電気代は、消費電力（W）× 1 日の使用時間 × 使用日数 ÷ 1000 で電力量（kWh）を出し、単価（円/kWh）を掛けます。1000W の家電を 1 日 1 時間、30 日使うと 30kWh で、単価 31 円なら 1 か月 930 円です。31 円/kWh は家電公取協の目安単価です。統一省エネラベルの目安電気料金は、1kWh あたり 27 円（税込）で計算されています。",
    "▶ 家電の電気代・節約額シミュレーターを使う"],
];

for (const [file, answer, link] of PAGES) {
  test(`型 A: ${file} の最初の段落は答えの文、リンクの段落はその後ろ`, () => {
    const { main, text } = firstP(read(file));
    assert.equal(text, answer);
    assert.ok(main.indexOf(link) > main.indexOf(answer));
    assert.equal(main.split(answer).length - 1, 1);
  });
}
