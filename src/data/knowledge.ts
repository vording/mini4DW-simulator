import type { KnowledgeNote, KnowledgeSource } from '../types';

/**
 * 知識プール（アプリ同梱）。ネットの公式ガイド・製品説明・大会レポート・記事から、
 * 「コースの状況・症状 → 対策」を要約したもの。文章は要約・言い換えで、原文の引用ではない。
 * 古い記事（2013〜2017年）は当時のレギュレーション・パーツが前提なので、考え方の参考として使う。
 */
const SRC = {
  tamiyaGuide: { label: 'タミヤ ミニ四駆マシンセッティングガイド（基本編）', url: 'https://tamiya.com/japan/cms/mini4wdsettingguide_basic.html' },
  tamiyaIntro: { label: 'タミヤ ミニ四駆ガイド', url: 'https://www.tamiya.com/cms/japan/mini4wd/lp/st/mini4wd_guide.html' },
  gameWatch2013: { label: 'GAME Watch：ジャパンカップ2013 東京大会レポート（2013年）', url: 'https://game.watch.impress.co.jp/docs/news/20130624_604976.html' },
  getnavi2017: { label: 'GetNavi：チャンピオンに聞くセッティング（2017年）', url: 'https://getnavi.jp/gamehobby/mini4wd/103559' },
  chibimegane: { label: 'ちびめがね：立体レーンチェンジ対策（2022年）', url: 'https://chibimegane.jp/mini4wd8/' },
  nlab2020: { label: 'ねとらぼ：着地を安定させる衝撃吸収パーツの試作（2020年）', url: 'https://nlab.itmedia.co.jp/cont/articles/3307006/' },
  dengeki2020: { label: '電撃オンライン：アプリ「超速グランプリ」攻略（2020年・ゲーム内の考え方）', url: 'https://dengekionline.com/articles/27122/' },
  massDamperBlock: { label: 'タミヤ 製品説明：マスダンパー スクエア（95345）', url: 'https://www.tamiya.com/japan/products/95345/index.html' },
  massDamperHg: { label: 'タミヤ 製品説明：HG ボールコネクター付きマスダンパーセット（95180）', url: 'https://tamiya.com/japan/products/95180/index.html' },
  massDamperSet: { label: 'タミヤ 製品説明：マスダンパーセット（15392）', url: 'https://tamiya.com/japan/products/15392/index.html' },
  doubleRoller: { label: 'タミヤ 製品説明：2段低摩擦プラローラー 19-19mm（15532）', url: 'https://www.tamiya.com/japan/products/15532/index.html' },
  lfTire31: { label: 'タミヤ 製品説明：ローフリクション大径ローハイトタイヤ（15544）', url: 'https://tamiya.com/japan/products/15544/index.html' },
  jc2025Final: { label: 'タミヤ 大会レポート：ジャパンカップ2025 チャンピオン決定戦', url: 'https://tamiya.com/japan/report/event_report_1618' },
  jc2025Tokyo3: { label: 'タミヤ 大会レポート：ジャパンカップ2025 東京大会3', url: 'https://tamiya.com/japan/report/event_report_1609' },
} satisfies Record<string, KnowledgeSource>;

const k = (note: Omit<KnowledgeNote, 'builtin'>): KnowledgeNote => ({ ...note, builtin: true });

export const BUILTIN_KNOWLEDGE: KnowledgeNote[] = [
  k({
    id: 'k-stable-first',
    title: '大会は「安定して走り切れる範囲でどこまで速くするか」',
    sections: [],
    demands: ['brake', 'landing'],
    body: '大会では、大きく飛ばすマシンは勝ち進むほど減っていき、安定した姿勢のまま速く走るマシンが残った。モーターで速くするほどコースアウトしやすくなるので、モーター以外（ブレーキ・ローラー・マスダンパーなど）のセッティングが大事になる。',
    sources: [SRC.gameWatch2013, SRC.tamiyaIntro],
  }),
  k({
    id: 'k-brake-slope',
    title: '急な坂・ジャンプの前はブレーキで減速する',
    sections: ['steepSlope', 'dragonBack', 'jump'],
    demands: ['brake'],
    body: '急な登りで減速できないと、頂上や水平になる部分で飛び出す。前後のステーの底などにブレーキを付け、坂で路面とこすらせて速度を落とす。厚さ・枚数・大きさで効きを調整する。効かせすぎると平らな所でもブレーキがかかってタイムを落とすので、坂だけで効く高さに合わせる。車体の姿勢によって路面に触れるかどうかが変わる点にも注意。',
    sources: [SRC.gameWatch2013, SRC.tamiyaGuide],
  }),
  k({
    id: 'k-massdamper-landing',
    title: 'マスダンパーで着地の跳ねを抑える',
    sections: ['dragonBack', 'jump', 'steepSlope', 'rocking'],
    demands: ['landing'],
    body: '着地の衝撃でおもりが動き、マシンの跳ね上がりを抑える。取り付ける位置を変えて調整でき、低い位置に付けると重心を下げる効果もある（動かないように付ければ固定のウェイトとしても使える）。ジャンプ後の姿勢が悪いとコースアウトしたり、着地できても再加速が遅れたりする。',
    sources: [SRC.massDamperBlock, SRC.massDamperHg, SRC.nlab2020],
  }),
  k({
    id: 'k-weight-lift',
    title: 'レーンチェンジ・テーブルトップで浮くならバンパーに重りを',
    sections: ['laneChange', 'jump'],
    demands: ['hold', 'landing'],
    body: 'マシンが一瞬浮き上がるセクション（レーンチェンジ・テーブルトップなど）では、前後のバンパーにマスダンパー（重り）を付けると上下の動きが抑えられ、コースアウトしにくくなる。',
    sources: [SRC.massDamperSet],
  }),
  k({
    id: 'k-upper-roller',
    title: '上段ローラーで乗り上げ・飛び出しを防ぐ',
    sections: ['laneChange', 'rolling', 'bank'],
    demands: ['hold'],
    body: 'レーンチェンジなどでマシンがバランスを崩したとき、上の段のローラーがフェンスに当たってコースアウトを防ぐ。フェンスとの段差が大きいコースでも効く。2段ローラーはリヤに付けることが多い。',
    sources: [SRC.doubleRoller],
  }),
  k({
    id: 'k-roller-angle',
    title: 'フロントローラーに下向きの角度（ダウンスラスト）を付ける',
    sections: ['laneChange', 'rolling'],
    demands: ['hold'],
    body: '立体レーンチェンジの頂点で浮いて壁に当たるときは、フロントローラーを1〜3度ほど下向きにする（角度調整プレートなど）。下向きにするほど押さえつける力が働き、壁に沿って安定する。その分スピードは落ちるので、直線の多いコースには向かない。',
    sources: [SRC.chibimegane, SRC.dengeki2020],
  }),
  k({
    id: 'k-under-stabi',
    title: 'フロントローラー下のスタビがブレーキ代わりになる',
    sections: ['laneChange'],
    demands: ['brake', 'hold'],
    body: 'フロントローラーの下に付けるスタビ（アンダースタビヘッドなど）は、レーンチェンジで壁に触れてブレーキの代わりになり、スピードを抑える。直線の多いコースには向かない。',
    sources: [SRC.chibimegane],
  }),
  k({
    id: 'k-flexible',
    title: 'ドラゴンバックで跳ねるならシャーシやタイヤで衝撃を吸収',
    sections: ['dragonBack', 'rocking'],
    demands: ['landing'],
    body: 'ドラゴンバック（ビギニングバンプ）で跳ねると、直後のコーナーで飛び出しやすい。上級者はシャーシを分割してバネで動くようにする改造（フレキシブル）で着地の衝撃を吸収している。改造なしなら、反発の少ないタイヤで跳ねを抑えるのが手軽。',
    sources: [SRC.getnavi2017],
  }),
  k({
    id: 'k-tire-landing',
    title: 'タイヤ・ホイールで着地を安定させる',
    sections: ['dragonBack', 'jump', 'steepSlope'],
    demands: ['landing'],
    body: '跳ねにくい硬めのタイヤや反発の少ないタイヤ、ワイドなホイールは着地の反発を抑える。ローフリクションタイヤはジャンプ後の着地の安定がうたわれている。大径タイヤは最高速が伸びるが、重心が高く飛距離も伸びやすい。',
    sources: [SRC.lfTire31, SRC.getnavi2017, SRC.dengeki2020],
  }),
  k({
    id: 'k-cog-balance',
    title: '重心は低く、前後は水平に',
    sections: ['dragonBack', 'jump'],
    demands: ['landing'],
    body: '重心が上がりすぎるとコーナーで曲がりきれずにコースアウトする。前後の重さが偏るとジャンプ中に前や後ろが下がって着地が乱れるので、前が重ければ後ろ、後ろが重ければ前に重りを足して水平に近づける。',
    sources: [SRC.nlab2020, SRC.dengeki2020],
  }),
  k({
    id: 'k-gear',
    title: 'ギヤ比：コーナー・坂が多いなら加速寄り、直線が長いなら最高速寄り',
    sections: ['technical', 'slope', 'longStraight'],
    demands: ['accel', 'topSpeed'],
    body: 'ギヤ比の数字が大きいほど加速（トルク）寄り、小さいほど最高速寄り。登り・コーナー・ジャンプが多いコースは加速寄り、長い直線は最高速寄りが基本。重さ・タイヤ径・シャーシとの組み合わせで決まるので、アプリの「ギヤ比の最適値」で確かめる。',
    sources: [SRC.tamiyaGuide],
  }),
  k({
    id: 'k-battery-temp',
    title: '電池が温まると速くなりすぎることがある',
    sections: [],
    demands: ['brake'],
    body: '会場が暖かいと電池の電圧が上がり、普段より速くなってコースアウトすることがある。走る前に空回しして電圧を落ち着かせて調整した例がある。',
    sources: [SRC.getnavi2017],
  }),
  k({
    id: 'k-wave',
    title: 'ウェーブはローラーの抵抗で失速しやすい',
    sections: ['wave'],
    demands: ['corner'],
    body: '左右に波打つ直線では、ローラーが壁に当たり続けるため、摩擦の大きいローラーだと大きく減速する。立体セクションの直後にあると、姿勢が乱れたまま入って飛び出しやすい。',
    sources: [SRC.dengeki2020],
  }),
  k({
    id: 'k-jc2025',
    title: '参考：ジャパンカップ2025の優勝車の傾向',
    sections: ['wave', 'rolling', 'laneChange'],
    body: '2025年の公式コース（ウェーブ・ローリングライズ／フォール・レヴズチェンジャー）では、MSシャーシ・ハイパーダッシュPRO・ギヤ比4.0:1の組み合わせの優勝車が複数あった。チャンピオン決定戦の優勝車はローフリクションタイヤ・クリヤーボディだった。',
    sources: [SRC.jc2025Final, SRC.jc2025Tokyo3],
  }),
];
