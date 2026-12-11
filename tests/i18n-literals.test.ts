// v0.11.0 S0（英語版の網 L1）: src の日本語の字は、英語を足しても 1 字も変わらない（動かすのは良い）。走査は scripts/i18n/scan-ja.mjs（構文木・型検査器）。
// - 保存: src/i18n の外の日本語の字の多重集合が基準（tests/fixtures/i18n/ja-literals.json＝2a7ce73）と同じ。足してよいのは Title の言語のボタンの字だけ。
// - 規則: R2 pick() の引数は参照か字だけ・R5 isEn()・pick() を file の頭で呼ばない・R6 英語の側に日本語の字なし・R7 src/i18n の日本語の字は表の鍵だけ・
//   R8 src/i18n/en は src/i18n の外を値で import しない。
// - ratchet: file ごとの英語で選ばれていない画面の字の数が tests/fixtures/i18n/pending.json と同じ（英語を足したら node scripts/i18n/scan-ja.mjs --write-pending で減らす）。
// 後の版で日本語の文そのものを変える時は --write-baseline で基準を作り直し、CHANGELOG に書く（v0.11.0 の間は作り直さない）。
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { ALLOWED_ADDITIONS, BASELINE_COMMIT, BASELINE_PATH, CJK, PENDING_PATH, literalMultiset, multisetDiff, pendingByFile, scan, type JaRow } from '../scripts/i18n/scan-ja.mjs';

interface Baseline { base: string; total: number; literals: Record<string, number> }
interface Pending { total: number; files: Record<string, number> }

let rows: JaRow[] = [];
let rules: string[] = [];
beforeAll(() => {
  ({ rows, rules } = scan());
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
    expect(d.extra.filter((e) => !ALLOWED_ADDITIONS.includes(e.key)), '基準に無い字（足すのは言語のボタンの字だけ）').toEqual([]);
  });

  it('規則 R2・R5・R6・R7・R8 の違反なし', () => {
    expect(rules).toEqual([]);
  });

  it('ratchet: file ごとの英語で選ばれていない画面の字の数が pending.json と同じ', () => {
    const p = JSON.parse(readFileSync(PENDING_PATH, 'utf8')) as Pending;
    const now = pendingByFile(rows);
    expect(now, '英語を足したら node scripts/i18n/scan-ja.mjs --write-pending').toEqual(p.files);
    expect(Object.values(now).reduce((a, n) => a + n, 0)).toBe(p.total);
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

  it('画面の字の数は棚卸しの幅の内（1,100〜1,320）で、どれも日本語の字を含む', () => {
    const ui = rows.filter((r) => r.cls === 'ui');
    expect(ui.length).toBeGreaterThanOrEqual(1100);
    expect(ui.length).toBeLessThanOrEqual(1320);
    expect(rows.every((r) => CJK.test(r.key))).toBe(true);
  });

  it('同じ名前のほかの関数（音楽の pick・殴り込みの pick）は英語の選びに数えない', () => {
    // src/i18n/lang.ts が無い間は何も選ばれていない
    expect(rows.filter((r) => r.state === 'picked')).toEqual([]);
  });
});
