# 使い方: python3 tools/gen_tamiya_catalog.py <取得したHTMLのフォルダ> src/storage/tamiyaCatalog.ts
# フォルダには一覧ページ p1.html〜p32.html（Shift_JIS）と motors/<品番>.html（モーターの製品ページ） を置く
"""タミヤ公式サイトの一覧・詳細ページ（取得済みHTML）から、アプリ用のパーツデータを生成する"""
import re, json, sys, os, html
D = sys.argv[1]; OUT = sys.argv[2]

items = {}
for i in range(1, 33):
    raw = open(f'{D}/p{i}.html', 'rb').read().decode('cp932', errors='replace')
    for m in re.finditer(r'data-article="(\d+)".*?<h3><span>ITEM\s*([0-9A-Za-z-]+)\s*</span>(.*?)</h3>\s*<p>([\d,]+)円', raw, re.S):
        art, item, name, price = m.groups()
        name = html.unescape(re.sub(r'\s+', ' ', name)).strip()
        items.setdefault(item, {'item': item, 'article': art, 'name': name, 'price': int(price.replace(',', ''))})

def category(n):
    n = n.replace('ミニ四駆ステーション', '').replace('ステーション', '')
    if re.search(r'ゴムリング|ベアリングローラー用|スペーサー|ローラーワイドマウント|ホイールブッシュ|ホイール用ブッシュ', n): return 'その他'
    if re.search(r'ローラー用.*ベアリング', n): return 'ベアリング'
    if re.search(r'ボディセット|ボディパーツセット|キャノピーボディ', n): return 'ボディ'
    if re.search(r'タイヤ|ホイール', n): return 'タイヤ'
    if re.search(r'マスダンパー|ウエイト|おもり', n): return 'マスダンパー'
    if re.search(r'モーター', n) and re.search(r'チューン|ダッシュ|ノーマル', n) and not re.search(r'シールド|クーリング|サポート|プーラー', n): return 'モーター'
    if re.search(r'ベアリング|ブッシュ|ハトメ', n) and not re.search(r'ローラー', n): return 'ベアリング'
    if re.search(r'ピニオン|ギヤ|ギア|カウンター|クラウン|スパー', n) and not re.search(r'プーラー|シャフト|カバー|ベアリング', n): return 'ギア'
    if re.search(r'電池|バッテリー|ネオチャンプ|パワーチャンプ', n) and not re.search(r'ケース|ホルダー|チェッカー', n): return '電池'
    if re.search(r'シャーシ', n) and (re.search(r'シャーシセット|強化シャーシ', n) or re.match(r'^[A-Z]+シャーシ[（(]', n)): return 'シャーシ'
    if re.search(r'ローラー', n) and not re.search(r'プレート|ステー|スペーサー|パイプ|シャフト|ベアリングセット', n): return 'ローラー'
    if re.search(r'ステー|プレート', n) and not re.search(r'スタビ|ボールスタビ', n): return 'ステー'
    if re.search(r'ブレーキ', n): return 'ブレーキ'
    return 'その他'

def material(n):
    for k, v in [('カーボン', 'カーボン'), ('FRP', 'FRP'), ('アルミ', 'アルミ'), ('ステンレス', 'ステンレス'), ('真ちゅう', 'その他'), ('ゴム', 'ゴム'), ('スポンジ', 'ゴム'), ('タイヤ', 'ゴム'), ('プラ', 'プラ')]:
        if k in n: return v
    return ''

def mm(n):
    m2 = re.search(r'(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\s*(?:mm|㎜)', n)
    if m2: return max(float(m2.group(1)), float(m2.group(2)))
    m = re.search(r'(\d+(?:\.\d+)?)\s*(?:mm|㎜)', n)
    return float(m.group(1)) if m else None

def motor_spec(article):
    f = f'{D}/motors/{article}.html'
    if not os.path.exists(f): return None
    t = re.sub(r'<[^>]+>', ' ', open(f, 'rb').read().decode('cp932', errors='replace'))
    t = t.replace('〜', '～').replace('~', '～').replace('－', '-')
    tq = re.search(r'推奨負荷トルク\s*[：:]\s*([\d.]+)\s*[～-]\s*([\d.]+)', t)
    rp = re.search(r'回転数\s*[：:]\s*([\d,]+)\s*[～-]\s*([\d,]+)', t)
    vo = re.search(r'適正電圧\s*[：:]\s*([\d.]+)\s*[～-]\s*([\d.]+)\s*V', t)
    if not (tq and rp): return None
    t1, t2 = float(tq.group(1)), float(tq.group(2))
    r1, r2 = int(rp.group(1).replace(',', '')), int(rp.group(2).replace(',', ''))
    return {'t': (t1, t2), 'r': (r1, r2), 'v': (vo.group(1), vo.group(2)) if vo else None}

STALL_FACTOR = 4.0  # 最大トルク ≒ 推奨負荷トルク × 4（推定）
out = []
stats = {}
for x in items.values():
    n = x['name']; c = category(n)
    spec = {'kind': 'none'}; memo = []
    if c == 'モーター':
        ms = motor_spec(x['article'])
        borrowed = None
        if not ms:
            base = re.sub(r'\s*J-CUP\s*\d+|レーサーミニ四駆40周年記念\s*|\s+', '', n)
            for y in items.values():
                if y is not x and re.sub(r'\s+', '', y['name']) == base:
                    ms = motor_spec(y['article']); borrowed = y['item']; break
        if ms:
            tl = sum(ms['t']) / 2; nl = sum(ms['r']) / 2
            ts = tl * STALL_FACTOR
            n0 = nl / (1 - tl / ts)
            spec = {'kind': 'motor', 'rpm': int(round(n0, -2)), 'stallTorqueMNm': round(ts, 1)}
            v = f"適正電圧 {ms['v'][0]}〜{ms['v'][1]}V / " if ms['v'] else ''
            if borrowed: memo.append(f"公式ページにスペック記載がないため、通常版（ITEM {borrowed}）のスペックを使っています。")
            memo.append(f"公式スペック：{v}推奨負荷トルク {ms['t'][0]}〜{ms['t'][1]}mN·m / 回転数 {ms['r'][0]:,}〜{ms['r'][1]:,}r/min（推奨負荷時）")
            memo.append('回転数（無負荷）と最大トルクは公式スペックからの推定値です（最大トルク＝推奨負荷トルク×4と仮定）。回転数タブで実測すると正確になります。')
        else:
            spec = {'kind': 'motor', 'rpm': None, 'stallTorqueMNm': None}
            # 公式記載なし（FA-130 ノーマル）。キット付属ノーマルモーター相当の目安値を入れる
            spec = {'kind': 'motor', 'rpm': 15000, 'stallTorqueMNm': 3.6}
            memo.append('公式ページに回転数・トルクの記載がないため、ノーマルモーター相当の目安値を入れています。回転数タブで実測して入力してください。')
    elif c == 'ギア':
        m = re.search(r'(\d(?:\.\d)?)\s*[:：]\s*1', n)
        ratio = float(m.group(1)) if m else (3.5 if '超速' in n else (3.7 if 'ハイスピード' in n else None))
        spec = {'kind': 'gear', 'ratio': ratio}
        if ratio and not m: memo.append('ギア比は製品名（超速＝3.5:1、ハイスピード＝3.7:1）からの推定です。')
        if ratio is None: memo.append('単品ギヤのためギア比は未設定です。組み合わせに合わせて入力してください。')
    elif c == 'タイヤ':
        wheel_only = ('タイヤ' not in n.replace('タイヤ用', '')) or ('ホイール用' in n)
        d = None if wheel_only else mm(n)
        if wheel_only: pass
        elif d is None and '大径' in n: d = 31.0
        elif d is None and '小径' in n and 'ナロー' in n: d = 24.0
        elif d is None and 'ローハイト' in n: d = 26.0
        spec = {'kind': 'tire', 'diameterMm': d}
        if d is not None and mm(n) is None: memo.append('直径は製品名（大径/ローハイト/小径ナロー）からの推定です。')
    elif c == 'ローラー':
        spec = {'kind': 'roller', 'diameterMm': mm(n)}
    elif c == 'ステー':
        spec = {'kind': 'stay', 'mountWidthMm': None}
    elif c == 'シャーシ':
        spec = {'kind': 'chassis', 'lengthMm': None, 'heightMm': None, 'groundClearanceMm': None}
    elif c == '電池':
        spec = {'kind': 'battery', 'voltage': None}
    stats[c] = stats.get(c, 0) + 1
    weight = 17.0 if c == 'モーター' else None
    if weight: memo.append('重量はFA-130サイズモーターの一般的な目安（17g）です。')
    out.append({'itemNo': x['item'], 'weightG': weight, 'name': n, 'price': x['price'], 'category': c,
                'material': material(n), 'spec': spec, 'memo': '\n'.join(memo)})

header = '''/**
 * タミヤ公式サイト「ミニ四駆パーツ」一覧（https://www.tamiya.com/japan/products/list.html?genre_item=3030）
 * から取得した製品データ（品番・製品名・税込価格）。モーターのスペックは各製品ページの「基本スペック」から。
 * カテゴリ・素材・径・ギア比は製品名からの推定。重量は公式に記載がないため、モーターの目安（17g）以外は含まない。
 * 生成日: %s / 件数: %d
 * このファイルは自動生成です。直接編集しないでください。
 */
import type { PartCategory, PartMaterial, PartSpec } from '../types';

export interface CatalogEntry {
  itemNo: string;
  weightG: number | null;
  name: string;
  price: number;
  category: PartCategory;
  material: PartMaterial;
  spec: PartSpec;
  memo: string;
}

export const TAMIYA_CATALOG_DATE = '%s';

export const TAMIYA_CATALOG: CatalogEntry[] = ''' 
import datetime
today = datetime.date.today().isoformat()
with open(OUT, 'w') as f:
    f.write(header % (today, len(out), today))
    f.write('[\n' + ',\n'.join('  ' + json.dumps(o, ensure_ascii=False) for o in out) + ',\n];\n')
print(len(out), stats)
motors = [o for o in out if o['category'] == 'モーター']
print('motors with spec:', sum(1 for o in motors if o['spec'].get('rpm')), '/', len(motors))
for o in motors: print(o['itemNo'], o['name'], o['spec'])
