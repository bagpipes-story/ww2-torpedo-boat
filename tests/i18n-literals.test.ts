// v0.11.0 S0（英語版の網 L1）: src の日本語の字は、英語を足しても 1 字も変わらない（動かすのは良い）。走査は scripts/i18n/scan-ja.mjs（構文木・型検査器）。
// - 保存: src/i18n の外の日本語の字の多重集合（分け方 ui・dev・sim・lab ごと）が基準（tests/fixtures/i18n/ja-literals.json＝2a7ce73）と同じ。足してよいのは Title の言語のボタンの字だけ。
// - 規則: R2 pick() の引数は参照か字だけ・R5 isEn()・pick() を import の時に走る所で呼ばない・R6 英語の側に日本語の字なし・R7 src/i18n の日本語の字は表の鍵だけ・
//   R8 src/i18n/en は src/i18n の外を値で import・export … from しない・R9 src の module を import * as と値の import() で読まない（規則ごとの形は tests/i18n-scan-rules）。
// - ratchet: file ごとの英語で選ばれていない画面の字の数は増えない（増えたら英語の選びが外れたか dev の字が ui になった）・減ったら pending.json を
//   node scripts/i18n/scan-ja.mjs --write-pending で書き直す。tests だけが使う宣言（UNUSED_OWNERS）は数えず、src の参照が 0 のままかを見る。
// - この網が見ない物: 関数の中の字の位置の入れ替え・`${}` の式の変更・data/*.json の字＝画面の A/B（scripts/headless/screens-ab ほか）と単体の試験が見る。
// 後の版で日本語の文そのものを変える時は --write-baseline で基準を作り直し、CHANGELOG に書く（v0.11.0 の間は作り直さない）。
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { ALLOWED_ADDITIONS, BASELINE_COMMIT, BASELINE_PATH, CARRIED_OWNERS, CJK, PENDING_PATH, UNUSED_OWNERS, keyOfBaseline, literalMultiset, multisetDiff, pendingByFile, scan, type JaRow } from '../scripts/i18n/scan-ja.mjs';

interface Baseline { base: string; total: number; literals: Record<string, number> }
interface Pending { total: number; files: Record<string, number> }

let rows: JaRow[] = [];
let rules: string[] = [];
let unusedRefs: string[] = [];
beforeAll(() => {
  ({ rows, rules, unusedRefs } = scan());
}, 120_000);

describe('日本語の字の保存（v0.11.0 S0・L1）', () => {
  it('基準は 2a7ce73（v0.10.4）の src から取った', () => {
    const b = JSON.parse(readFileSync(BASELINE_PATH, 'utf8')) as Baseline;
    expect(b.base).toBe(BASELINE_COMMIT);
    expect(Object.values(b.literals).reduce((a, n) => a + n, 0)).toBe(b.total);
  });

  it('src/i18n の外の日本語の字は基準と同じ（消えた字・書き換えた字なし・足したのは言語のボタンの字だけ）', () => {
    const b = JSON.parse(readFileSync(BASELINE_PATH, 'utf8')) as Baseline;
    const d = multisetDiff(b.literals, literalMultiset(rows));
    expect(d.missing, '基準にあって今は無い字（書き換えか消し）').toEqual([]);
    expect(d.extra.filter((e) => !ALLOWED_ADDITIONS.includes(keyOfBaseline(e.key))), '基準に無い字（足すのは言語のボタンの字だけ）').toEqual([]);
  });

  it('規則 R2・R5・R6・R7・R8・R9・R10・R11 の違反なし', () => {
    expect(rules).toEqual([]);
  });

  it('ratchet: file ごとの英語で選ばれていない画面の字の数は増えない', () => {
    const p = JSON.parse(readFileSync(PENDING_PATH, 'utf8')) as Pending;
    const now = pendingByFile(rows);
    const up = Object.entries(now).filter(([f, n]) => n > (p.files[f] ?? 0)).map(([f, n]) => `${f} ${p.files[f] ?? 0}→${n}`);
    expect(up, 'pending が増えた（英語の選びが外れたか、dev の字が ui になった）。直す。書き直すのはわけを CHANGELOG に書いて --write-pending --allow-increase').toEqual([]);
  });

  it('ratchet: 減ったら pending.json を書き直してある（同じ）', () => {
    const p = JSON.parse(readFileSync(PENDING_PATH, 'utf8')) as Pending;
    const now = pendingByFile(rows);
    expect(now, '英語を足したら node scripts/i18n/scan-ja.mjs --write-pending').toEqual(p.files);
    expect(Object.values(now).reduce((a, n) => a + n, 0)).toBe(p.total);
  });

  it('運ぶ日本語の宣言（CARRIED_OWNERS）はどれもまだ運ぶ日本語の字を持ち、わけが書いてある（古い鍵を残さない。v0.11.0 S7）', () => {
    for (const [k, why] of Object.entries(CARRIED_OWNERS)) {
      expect(why.length, k).toBeGreaterThan(1);
      expect(rows.some((r) => r.state === 'carried' && r.owner === k), k).toBe(true); // 宣言ごと（file だけでなく名も）
    }
  });
  it('tests だけが使う画面の字の宣言（UNUSED_OWNERS）は src の参照が 0 のまま', () => {
    expect(unusedRefs, 'src から使うようになったら UNUSED_OWNERS から外す（英語を選ぶ）').toEqual([]);
    for (const k of UNUSED_OWNERS) expect(rows.some((r) => `${r.file}:` === k.slice(0, k.indexOf(':') + 1) && r.state === 'unused'), k).toBe(true);
  });
});

describe('走査の分け方（v0.11.0 S0）', () => {
  const find = (file: string, key: string): JaRow | undefined => rows.find((r) => r.file === file && r.key === key);

  it('画面の字・検査の字・模擬・試聴の場を分ける', () => {
    expect(find('config/store-layout-config.ts', 'ストア')?.cls).toBe('ui');
    expect(find('ui/raid-lines.ts', '${} 面 ${}')?.cls).toBe('ui');
    // 戻りが never の検査の関数の引数（config/raid-data の bad）と throw の文
    expect(rows.filter((r) => r.file === 'config/raid-data.ts').every((r) => r.cls === 'dev')).toBe(true);
    expect(rows.filter((r) => r.file === 'scenes/boot-scene.ts').every((r) => r.cls === 'dev')).toBe(true);
    // data の検査の file でも画面の字（joinDirsJa の「と」）
    expect(find('core/landing-data.ts', 'と')?.cls).toBe('ui');
    expect(rows.filter((r) => /calibration/.test(r.file)).every((r) => r.cls === 'sim')).toBe(true);
    expect(rows.filter((r) => r.file === 'config/music-lab-config.ts').every((r) => r.cls === 'lab')).toBe(true);
  });

  it('画面の字の数は棚卸しの幅の内（1,100〜1,750）で、どれも日本語の字を含む', () => {
    const ui = rows.filter((r) => r.cls === 'ui');
    expect(ui.length).toBeGreaterThanOrEqual(1100);
    expect(ui.length).toBeLessThanOrEqual(1750); // v0.14.0: 魚雷艇の補強 5 本の札と数の語・時代の止め方を足して約 1,704（前は 1,700 まで）。v0.13.20: 知らせの文を板・札・数に分ける形（画面に出さない正規表現）を足して約 1,660（前は 1,650 まで）。v0.13.9: 友軍艦の追加装備 15 品（札と説明の列の数の升の語・編成の「ほか N」・夜の知らせと夜の終わりの板）を足して約 1,570（前は 1,500 まで）。 v0.13.5・v0.13.6: 出撃準備の文を分ける形（GRAMMAR。画面に出さない正規表現）と海図の語・結果の画面の字と切り分けの式。v0.13.1 S2: 改装の語（艦の級・ドックの説明・知らせ・板）を足して約 1,340（前は 1,320 まで）
    expect(rows.every((r) => CJK.test(r.key))).toBe(true);
  });

  it('模擬の名の file でも main.ts から読まれる物は画面の側（今の 3 つは日本語の字なし）', () => {
    for (const f of ['core/convoy-sim-gunboat.ts', 'core/evac-sim-aa.ts', 'core/pt-sim-policy.ts']) expect(rows.filter((r) => r.file === f && r.cls === 'sim'), f).toEqual([]);
  });
});
