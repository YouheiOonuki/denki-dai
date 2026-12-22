// ===========================
// 家電の電気代・節約額シミュレーター — 単価・目安値・節約の効果（値・出典・確認日をセットで）
// 値はすべて公式の資料の本文から写したもの。出典の無い値は置かない（W が分からない品目は空にして、本体の表示を入れてもらう）
// ブラウザでは window.Constants、Node（テスト）では module.exports で使う
// ===========================
(function (root) {
  'use strict';

  var SOURCES = {
    eftc: {
      label: 'よくある質問 Q&A（電力料金の目安単価）',
      publisher: '公益社団法人 全国家庭電気製品公正取引協議会',
      url: 'https://www.eftc.or.jp/qa/',
      note: '現在の目安単価は、令和4年7月22日に改定された31円/kWh(税込)',
    },
    howto_air: {
      label: '無理のない省エネ節約（空調）',
      publisher: '資源エネルギー庁 省エネポータルサイト',
      url: 'https://www.enecho.meti.go.jp/category/saving_and_new/saving/general/howto/airconditioning/index.html',
    },
    howto_kitchen: {
      label: '無理のない省エネ節約（キッチン）',
      publisher: '資源エネルギー庁 省エネポータルサイト',
      url: 'https://www.enecho.meti.go.jp/category/saving_and_new/saving/general/howto/kitchen/index.html',
    },
    howto_ent: {
      label: '無理のない省エネ節約（娯楽）',
      publisher: '資源エネルギー庁 省エネポータルサイト',
      url: 'https://www.enecho.meti.go.jp/category/saving_and_new/saving/general/howto/entertainment/index.html',
    },
    howto_light: {
      label: '無理のない省エネ節約（照明）',
      publisher: '資源エネルギー庁 省エネポータルサイト',
      url: 'https://www.enecho.meti.go.jp/category/saving_and_new/saving/general/howto/lighting/index.html',
    },
    howto_clean: {
      label: '無理のない省エネ節約（洗濯・掃除）',
      publisher: '資源エネルギー庁 省エネポータルサイト',
      url: 'https://www.enecho.meti.go.jp/category/saving_and_new/saving/general/howto/cleaning/index.html',
    },
    howto_bath: {
      label: '無理のない省エネ節約（トイレ）',
      publisher: '資源エネルギー庁 省エネポータルサイト',
      url: 'https://www.enecho.meti.go.jp/category/saving_and_new/saving/general/howto/bathtoilet/index.html',
    },
    choice: {
      label: '機器の買換で省エネ節約',
      publisher: '資源エネルギー庁 省エネポータルサイト',
      url: 'https://www.enecho.meti.go.jp/category/saving_and_new/saving/general/choice/',
      checked: '2026-12-21',   // 冷蔵庫の率「今どきの冷蔵庫は10年前と比べると約15〜24%の省エネ」を読んだ日（容量の条件は書かれていない。yorozu-plans D1871）
    },
    catalog: {
      label: '省エネ性能カタログ 2025年版（PDF）',
      publisher: '資源エネルギー庁 省エネ型製品情報サイト',
      url: 'https://seihinjyoho.go.jp/frontguide/pdf/catalog/2025/catalog2025.pdf',
      note: 'エアコンは冷房能力 2.2kW（6 畳）の一覧の平均値 678kWh（期間消費電力量）、冷蔵庫は間冷式・定格内容積 401〜450L の一覧の平均値 286kWh/年（平均 418L）。カタログの目安電気料金は 27 円/kWh（統一省エネラベルの単価）で計算されている',
      // 統一省エネラベルの目安電気料金の単価（円/kWh、税込）。pages は PDF の通し番号（全 284 頁）で「1kWhあたり27円（税込）」と在る頁。
      // 画面の計算はこの値を使わない（計算の単価は UNIT_PRICE）。guide.html・index.html の「27 円」の字と突き合わせる（tests/label-price.test.js）
      labelPrice: { value: 27, pages: [8, 17], checked: '2026-12-10' },
    },
    kakei2p: {
      label: '家計調査 家計収支編 二人以上の世帯 詳細結果表 年次 2025年 第3-1表（世帯人員別）',
      publisher: '総務省統計局',
      url: 'https://www.e-stat.go.jp/dbview?sid=0002070009',
      note: '1 世帯当たり 1 か月間の電気代（年平均）。e-Stat のデータベースの表示で、用途分類「電気代」・二人以上の世帯（2000年～）・全国を選んで 2 人〜6 人以上の列を読んだ',
      checked: '2026-11-17',   // e-Stat で開いて読んだ日（出典ごとの確かめた日。ファイル全体の CHECKED とは別。yorozu-plans D1611）
    },
    kakei1p: {
      label: '家計調査 家計収支編 単身世帯 詳細結果表 年次 2025年 第1表（用途分類）',
      publisher: '総務省統計局',
      url: 'https://www.e-stat.go.jp/dbview?sid=0003000797',
      note: '1 世帯当たり 1 か月間の電気代（年平均）。e-Stat のデータベースの表示で、単身世帯・全国の「電気代」の列を読んだ',
      checked: '2026-11-17',   // e-Stat で開いて読んだ日
    },
    kakeiMonthly: {
      label: '家計調査 家計収支編 二人以上の世帯 用途分類 004 用途分類（世帯人員別）（月次）',
      publisher: '総務省統計局',
      url: 'https://www.e-stat.go.jp/dbview?sid=0002070008',
      note: '1 世帯当たり 1 か月間の電気代（月ごと）。e-Stat のデータベースの表示で、用途分類「電気代」・二人以上の世帯（2000年～）・全国を選んで 2025年10月〜2026年9月の平均と 2 人〜6 人以上の列を読んだ',
      checked: '2026-11-18',   // e-Stat で開いて読んだ日
    },
    user: {
      label: 'お手持ちの製品の表示',
      publisher: '—',
      url: 'https://www.enecho.meti.go.jp/category/saving_and_new/saving/general/choice/',
      note: '公式の目安値が無い品目。本体の銘板・取扱説明書・カタログの値を入れてもらう',
    },
  };

  // user は choice と同じ頁を指す（url が同じ）。その頁を確かめた日も choice と同じ日を参照する（tests/guide-source-date.test.js は url ごとに日を見る）
  SOURCES.user.checked = SOURCES.choice.checked;

  // 冷蔵庫の 10 年前の製品との比較の率（%、幅の両端。出典 choice）。買い替えの目安の字と、開いた時点の買い替えの例の両方がここを読む
  var FRIDGE_PCT = [15, 24];

  var CONSTANTS = {
    CHECKED: '2026-11-12',   // 下の出典の本文を取得して確かめた日
    STALE_MONTHS: 12,        // 確認日からこの月数がたったら画面に注意を出す
    SOURCES: SOURCES,

    // 世帯の人数ごとの 1 か月の電気代（家計調査、年平均）。区切りは表のまま。1 人は単身世帯の表、2 人からは二人以上の世帯の表
    // 家計調査の額は世帯の電気代の全部で、画面の額（入れた家電の分）とは数え方が違う
    HOUSEHOLD: {
      year: 2025,
      // checked（確認日）は rows の出典の SOURCES[…].checked から下で作る（いちばん古い日）。ここには書かない
      rows: [
        { label: '1 人', yen: 7337, source: 'kakei1p' },
        { label: '2 人', yen: 12144, source: 'kakei2p' },
        { label: '3 人', yen: 13915, source: 'kakei2p' },
        { label: '4 人', yen: 13928, source: 'kakei2p' },
        { label: '5 人', yen: 15665, source: 'kakei2p' },
        { label: '6 人以上', yen: 17322, source: 'kakei2p' },
      ],
    },

    // 月ごとの 1 か月の電気代（家計調査の月次、二人以上の世帯）。新しい 12 か月。yen は months と同じ順
    // 単身世帯の月次の表は無いので 1 人の系列は持たない（年平均に季節の比を掛けて作らない）
    HOUSEHOLD_MONTHLY: {
      // checked（確認日）は SOURCES[source].checked から下で作る。ここには書かない
      source: 'kakeiMonthly',
      months: ['2025-10', '2025-11', '2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09'],
      series: [
        { label: '平均', yen: [12913, 11138, 11497, 14378, 15633, 14989, 12840, 11011, 9948, 9591, 11339, 11886] },
        { label: '2 人', yen: [11615, 9897, 10666, 12995, 14380, 13756, 11764, 10163, 9134, 8737, 10251, 10770] },
        { label: '3 人', yen: [14201, 11831, 11680, 14897, 16443, 15997, 13599, 11265, 10588, 10198, 11939, 12569] },
        { label: '4 人', yen: [13795, 12221, 12549, 16058, 16670, 15635, 14098, 12159, 10481, 10244, 12427, 13103] },
        { label: '5 人', yen: [14728, 13971, 13314, 16919, 17988, 17198, 13908, 12516, 11495, 11339, 13130, 13639] },
        { label: '6 人以上', yen: [14557, 14856, 14913, 19106, 19939, 21204, 15058, 14468, 13332, 12375, 17296, 15185] },
      ],
    },

    UNIT_PRICE: { value: 31, label: '新電力料金目安単価（税込）', source: 'eftc', url: SOURCES.eftc.url, revised: '2022-07-22' },

    // 家電のプリセット。method: 'wh'（W×時間）| 'annual'（年間消費電力量）
    // W は省エネポータルの条件から逆算した値（例: テレビは「1 日 1 時間減らすと年 28.87kWh」→ 28.87 ÷ 365 × 1000 ≒ 79W）
    // 冷蔵庫・エアコンの年間消費電力量は、省エネ性能カタログの一覧の平均値（出典 catalog）
    PRESETS: [
      { key: 'aircon', kind: 'aircon', name: 'エアコン（6 畳用）', method: 'annual', annualKwh: 678, source: 'catalog', hint: '省エネ性能カタログ 2025 年版の冷房能力 2.2kW の平均値。お手持ちの製品の「期間消費電力量」にすると正確です' },
      { key: 'fridge', kind: 'fridge', name: '冷蔵庫（400L 台）', method: 'annual', annualKwh: 286, source: 'catalog', hint: '省エネ性能カタログ 2025 年版の 401〜450L の平均値。お手持ちの製品の「年間消費電力量」にすると正確です' },
      { key: 'tv', kind: 'tv', name: 'テレビ（液晶 50V 型）', method: 'wh', watt: 79, hours: 5, days: 30, standbyW: 0, source: 'howto_ent', hint: '1 日 1 時間減らすと年 28.87kWh（省エネポータル）から逆算' },
      { key: 'pc_desk', kind: 'pc', name: 'パソコン（デスクトップ）', method: 'wh', watt: 86, hours: 3, days: 30, standbyW: 0, source: 'howto_ent', hint: '1 日 1 時間短縮で年 31.57kWh（省エネポータル）から逆算' },
      { key: 'pc_note', kind: 'pc', name: 'パソコン（ノート）', method: 'wh', watt: 15, hours: 3, days: 30, standbyW: 0, source: 'howto_ent', hint: '1 日 1 時間短縮で年 5.48kWh（省エネポータル）から逆算' },
      { key: 'led_bulb', kind: 'led', name: '照明（電球形 LED ランプ）', method: 'wh', watt: 7.5, hours: 5, days: 30, qty: 3, standbyW: 0, source: 'howto_light', hint: '省エネポータルの条件の 7.5W' },
      { key: 'led_ceiling', kind: 'led', name: '照明（LED 照明器具）', method: 'wh', watt: 34, hours: 5, days: 30, standbyW: 0, source: 'howto_light', hint: '省エネポータルの条件の 34W' },
      { key: 'incandescent', kind: 'incandescent', name: '照明（白熱電球）', method: 'wh', watt: 54, hours: 5, days: 30, standbyW: 0, source: 'howto_light', hint: '省エネポータルの条件の 54W' },
      { key: 'fluorescent', kind: 'fluorescent', name: '照明（蛍光灯器具）', method: 'wh', watt: 68, hours: 5, days: 30, standbyW: 0, source: 'howto_light', hint: '省エネポータルの条件の 68W' },
      { key: 'vacuum', kind: 'vacuum', name: '掃除機', method: 'wh', watt: 900, hours: 0.25, days: 30, standbyW: 0, source: 'howto_clean', hint: '1 日 1 分短縮で年 5.45kWh（省エネポータル）から逆算' },
      { key: 'pot', kind: 'pot', name: '電気ポット', method: 'wh', watt: null, hours: 1, days: 30, standbyW: 0, source: 'user', hint: '本体の消費電力（W）を入れてください' },
      { key: 'toilet', kind: 'toilet', name: '温水洗浄便座', method: 'wh', watt: null, hours: 24, days: 30, standbyW: 0, source: 'user', hint: '本体の消費電力（W）か、年間消費電力量を入れてください' },
      { key: 'microwave', kind: 'other', name: '電子レンジ', method: 'wh', watt: null, hours: 0.2, days: 30, standbyW: 0, source: 'user', hint: '本体の消費電力（W）を入れてください' },
      { key: 'dryer', kind: 'other', name: 'ドライヤー', method: 'wh', watt: null, hours: 0.2, days: 30, standbyW: 0, source: 'user', hint: '本体の消費電力（W）を入れてください' },
      { key: 'circulator', kind: 'other', name: 'サーキュレーター・扇風機', method: 'wh', watt: null, hours: 8, days: 30, standbyW: 0, source: 'user', hint: '本体の消費電力（W）を入れてください' },
      { key: 'custom', kind: 'other', name: 'その他の家電', method: 'wh', watt: null, hours: 1, days: 30, standbyW: 0, source: 'user', hint: '消費電力（W）と使う時間を入れてください' },
    ],

    // 品目（kind）ごとの、使い方の見直しによる年間の節約電力量（kWh/年）。値と条件は省エネポータルの本文のとおり
    TIPS: {
      aircon: [
        { label: '冷房の設定温度を 1℃上げる', kwhYear: 8.80, condition: '2.5kW のエアコン。東京をモデルとした木造南向き住宅を想定（JIS C 9612:2013）', source: 'howto_air' },
        { label: '暖房の設定温度を 1℃下げる', kwhYear: 15.80, condition: '2.5kW のエアコン。東京をモデルとした木造南向き住宅を想定（JIS C 9612:2013）', source: 'howto_air' },
        { label: '冷房を 1 日 1 時間短くする', kwhYear: 25.38, condition: '2.5kW のエアコン。東京をモデルとした木造南向き住宅を想定（JIS C 9612:2013）', source: 'howto_air' },
        { label: '暖房を 1 日 1 時間短くする', kwhYear: 35.68, condition: '2.5kW のエアコン。東京をモデルとした木造南向き住宅を想定（JIS C 9612:2013）', source: 'howto_air' },
        { label: 'フィルターを月に 1〜2 回掃除する', kwhYear: 37.90, condition: '目詰まりしている 2.5kW のエアコンとの比較。目詰まりによる風量の低下を 20％と想定', source: 'howto_air' },
      ],
      fridge: [
        { label: '温度設定を一段階下げる（中から弱に）', kwhYear: 63.45, condition: '温度設定を「中」から「弱」にした場合の比較', source: 'howto_kitchen' },
        { label: '壁から適切な間隔をあけて置く', kwhYear: 45.08, condition: '上と両側が壁に接している場合と、片側が接している場合の比較', source: 'howto_kitchen' },
        { label: '無駄な開け閉めを減らす', kwhYear: 10.90, condition: '1 日の開閉回数を半分にした場合（冷蔵室 30 回から 15 回に、冷凍室 8 回から 4 回に）。1 回の開閉時間は 10 秒と想定', source: 'howto_kitchen' },
        { label: '開けている時間を短くする', kwhYear: 24.00, condition: '1 回の開放時間が 20 秒の場合と 10 秒の場合の比較。1 日の開閉回数は冷蔵室 30 回、冷凍室 8 回と想定', source: 'howto_kitchen' },
      ],
      tv: [
        { label: '画面の明るさ（輝度）を 1 割下げる', kwhYear: 18.73, condition: '液晶 50V 型', source: 'howto_ent' },
      ],
      incandescent: [
        { label: '電球形 LED ランプ（7.5W）に替える', kwhYear: 93.00, condition: '54W の白熱電球から交換、年間 2,000 時間点灯。1 灯あたり', source: 'howto_light' },
      ],
      fluorescent: [
        { label: 'LED 照明器具（34W）に替える', kwhYear: 68.00, condition: '68W の蛍光灯器具から交換、年間 2,000 時間点灯。1 台あたり', source: 'howto_light' },
      ],
      pot: [
        { label: '長く使わないときはプラグを抜く', kwhYear: 107.45, condition: '2.2L を沸かして 1.2L 使い、6 時間保温する場合と、保温せず再沸騰する場合の比較', source: 'howto_kitchen' },
      ],
      toilet: [
        { label: '使わないときはフタを閉める', kwhYear: 29.23, condition: '貯湯式。フタを閉めた場合と、開けっぱなしの場合の比較', source: 'howto_bath' },
        { label: '便座の温度を一段階下げる（中から弱に）', kwhYear: 20.01, condition: '貯湯式、冷房期間はオフ', source: 'howto_bath' },
        { label: '洗浄水の温度を一段階下げる（中から弱に）', kwhYear: 8.15, condition: '貯湯式', source: 'howto_bath' },
      ],
    },

    // 買い替えの「元が取れるまで」の図の横の端（年）。元が取れる年数の 2 倍を切り上げ、この範囲で止める（payback.js、QUEUE Q-600）
    PAYBACK_YEARS: { min: 10, max: 30 },

    // 買い替えの目安（10 年前の製品との比較。省エネポータル「機器の買換で省エネ節約」）
    REPLACE_HINTS: [
      { name: '冷蔵庫', pct: FRIDGE_PCT, text: '今どきの冷蔵庫は 10 年前と比べて約 ' + FRIDGE_PCT[0] + '〜' + FRIDGE_PCT[1] + '% の省エネ', source: 'choice' },
      { name: 'エアコン', text: '今どきの省エネタイプのエアコンは 10 年前と比べて約 13% の省エネ', source: 'choice' },
      { name: '温水洗浄便座', text: '今どきの省エネタイプの温水洗浄便座は 10 年前と比べて約 9% の省エネ', source: 'choice' },
      { name: '照明', text: '電球形 LED ランプは白熱電球と比べて約 86% の省エネ', source: 'choice' },
    ],

    // 開いた時点で見せる買い替えの例（yorozu-plans QUEUE Q-2205・D1871）。価格は持たない（価格を入れた人に年数を出す）
    // 買い替える製品 = PRESETS の preset の annualKwh、今の製品 = それ ÷ (1 − REPLACE_HINTS の hint の率)。率の両端で幅にする
    // years = 「何年ぶんの差」の年数
    REPLACE_EXAMPLE: { preset: 'fridge', hint: '冷蔵庫', years: 10 },
  };

  // 図の確認日は、その図の出典の確かめた日を参照する（同じ日を 2 か所に書かない。yorozu-plans D1611）
  CONSTANTS.HOUSEHOLD.checked = CONSTANTS.HOUSEHOLD.rows
    .map(function (r) { return SOURCES[r.source].checked; })
    .reduce(function (a, b) { return a < b ? a : b; });
  CONSTANTS.HOUSEHOLD_MONTHLY.checked = SOURCES[CONSTANTS.HOUSEHOLD_MONTHLY.source].checked;

  if (typeof module !== 'undefined' && module.exports) module.exports = CONSTANTS;
  else root.Constants = CONSTANTS;
})(this);
