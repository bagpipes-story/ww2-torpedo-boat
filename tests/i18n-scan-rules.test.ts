// v0.11.0 S0（英語版の網の見直し）: 走査 scripts/i18n/scan-ja.mjs の規則と分け方を、一時の小さな src の木で 1 つずつ確かめる。
// 見直し役が見つけた抜け（import の時に走る関数の中の isEn・別名の import・名前空間の import・pick の引数の呼び出しの鎖・src/i18n/en の export … from・
// 同じ名前のほかの pick・模擬の名の file でもゲームが読む物）を固める。木は os の一時の場所に書く（tsconfig.node の型検査に入れない）。
// 構文では見えない形（頭の宣言から呼ぶ別の関数の中の isEn）は S1 から lang.ts の数えで tests/i18n-ja-golden が見る。
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { keyOfBaseline, literalMultiset, multisetDiff, scan, type JaRow } from '../scripts/i18n/scan-ja.mjs';

const LANG = `export type Lang = 'ja' | 'en';
let cur: Lang = 'ja';
export function isEn(): boolean { return cur === 'en'; }
export function pick<T>(ja: T, en: T): T { return cur === 'en' ? en : ja; }
export function setLang(l: Lang): void { cur = l; }
`;
const IMP = `import { isEn, pick } from '../i18n/lang';\nimport { A_EN, A_JA } from './texts';\nvoid pick; void A_EN; void A_JA; void isEn;\n`;

/** 一時の木（file の名 → 中身） */
const TREE: Record<string, string> = {
  'i18n/lang.ts': LANG,
  'ui/texts.ts': `export const A_JA = '甲';\nexport const A_EN = 'A';\nexport const B_JA = '乙';\nexport const C_JA = '丙';\nexport const D_JA = '丁';\nexport function fnJa(n: number): string { return \`\${n} 秒\`; }\nexport const OBJ = { a: ['戊'] };\n`,
  // R5: import の時に走る所
  'ui/r5-direct.ts': `${IMP}export const X = isEn() ? 'X' : '直';\n`,
  'ui/r5-map.ts': `${IMP}export const ROWS = ['a'].map((k) => (isEn() ? 'Row ' + k : '行 ' + k));\n`,
  'ui/r5-iife.ts': `${IMP}export const I = (() => (isEn() ? 'I' : '即'))();\n`,
  'ui/r5-static-block.ts': `${IMP}export class H { static t = ''; static { H.t = isEn() ? 'S' : '静塊'; } }\n`,
  'ui/r5-static-prop.ts': `${IMP}export class P { static t = isEn() ? 'P' : '静欄'; }\n`,
  'ui/r5-default.ts': `${IMP}export default (() => pick(A_JA, A_EN))();\n`,
  // R5 にしない所: 関数の宣言・method・instance の欄・関数の中の .map
  'ui/ok-method.ts': `${IMP}export class M { label(): string { return isEn() ? 'M' : '法'; } f = isEn() ? 'F' : '欄'; }\n`,
  'ui/ok-fn.ts': `${IMP}export function f(): string { return isEn() ? 'F' : '関'; }\nexport function g(xs: string[]): string[] { return xs.map((x) => (isEn() ? x : x + '字')); }\n`,
  // 別名の import（宣言の名前で見分ける）
  'ui/alias.ts': `import { isEn as en, pick as p } from '../i18n/lang';\nimport { A_EN, B_JA } from './texts';\nexport const T = en() ? 'T' : '別';\nexport function w(): string { return en() ? '英日' : 'ok'; }\nexport function q(): string { return p(B_JA, A_EN); }\n`,
  // R9: 名前空間と値の import()
  'ui/ns-lang.ts': `import * as L from '../i18n/lang';\nexport const N = L.isEn() ? 'N' : '名';\n`,
  'ui/ns-texts.ts': `import * as T from './texts';\nexport function s(): string { return T.C_JA; }\n`,
  'ui/dyn.ts': `export async function d(): Promise<string> { const m = await import('./texts'); return m.D_JA; }\n`,
  // R9 にしない所: ページの入口 boot.ts が main を読むだけ（戻りを捨てる）。ほかの file か、ほかの module なら違反
  'boot.ts': `const done = (): void => undefined;\nconst go = (): void => void import('./main');\nconst go2 = (): void => void import('./main').then(done, done);\ngo();\ngo2();\n`,
  'ui/boot.ts': `export const go = (): void => void import('./texts');\n`,
  // 同じ名前のほかの pick（言語の選びに数えない）
  'ui/foreign.ts': `function pick(a: string, b: string): string { return a + b; }\nexport function fp(): string { return pick('外字', 'x'); }\n`,
  // R2: pick の引数
  'ui/r2.ts': `import { pick } from '../i18n/lang';\nimport { A_EN, OBJ, fnJa } from './texts';\nexport function r2a(): string { return pick(fnJa(1), 'x'); }\nexport function r2b(): string { return pick(\`\${1}秒\`, 'x'); }\nexport function r2c(): number { return pick(fnJa(3).length, 1); }\nexport function r2d(): string { return pick(OBJ.a[0]!, A_EN); }\n`,
  // R8・R7: 英語の表
  'i18n/en/bad-import.ts': `import { A_JA } from '../../ui/texts';\nexport const X = A_JA.length;\n`,
  'i18n/en/bad-export.ts': `export { C_JA } from '../../ui/texts';\n`,
  'i18n/en/bad-star.ts': `export * from '../../ui/texts';\n`,
  'i18n/en/ok.ts': `import type { Lang } from '../lang';\nimport { isEn } from '../lang';\nexport const E: Record<string, string> = { 'キー': 'value' };\nexport function e(l: Lang): boolean { if (isEn()) { return l === 'en'; } return false; }\n`,
  'i18n/en/r7.ts': `export const V = '値';\n`,
  // 宣言の参照: 全部が選ばれている／一部だけ／参照なし
  'ui/owners.ts': `import { pick } from '../i18n/lang';\nimport { A_EN } from './texts';\nexport const OWN_JA = '持';\nexport function u1(): string { return pick(OWN_JA, A_EN); }\nexport const MIX_JA = '混';\nexport function u2(): string { return pick(MIX_JA, A_EN); }\nexport function u3(): string { return MIX_JA; }\nexport const NONE_JA = '無';\n`,
  // 模擬の名の file: main.ts から読まれる物は画面の側（'.js' の指定でも）
  'main.ts': `import { simText } from './core/x-sim-y';\nimport { qText } from './core/q-sim-r.js';\nexport const M = [simText, qText];\n`,
  'core/x-sim-y.ts': `export const simText = '模擬字';\n`,
  'core/q-sim-r.ts': `export const qText = '模擬字二';\n`,
  'core/z-sim-w.ts': `export const zt = '遠字';\n`,
  // 二度目の攻め（v0.11.0 S0）: 名前空間の export・import.meta・.ts でない file
  'ui/ns-export.ts': `export * as TXT from './texts';\n`,
  'ui/glob.ts': `const mods = (import.meta as unknown as { glob(p: string): unknown }).glob('./texts.ts');\nexport const G = mods;\n`,
  'ui/leak.js': `export const leak = 1;\n`,
  // R5: 名前の [ ] と .call（関数の本体の外・その場で呼ぶ）
  'ui/r5-computed.ts': `${IMP}export const KEYS = { [isEn() ? 'Hull' : '船体'](): number { return 1; } };\n`,
  'ui/r5-call.ts': `${IMP}export const A = (function (): string { return isEn() ? 'T' : '魚雷'; }).call(undefined);\n`,
  // R10: isEn・pick を呼び出しの外で使う
  'ui/r10.ts': `import { isEn, pick } from '../i18n/lang';\nconst en = isEn;\nexport function f(): string { return en() ? 'a' : 'b'; }\nexport const L = { pick };\n`,
  // R11: isEn() は三項か if の条件の全体だけ（if の then は英語・else は日本語）
  'ui/r11.ts': `import { isEn } from '../i18n/lang';\nexport function g(): string { return !isEn() ? '否定' : 'x'; }\nexport function h(): string { if (isEn()) { return 'E'; } else { return '場合'; } }\nexport function k(): string { if (isEn()) return 'E'; return '早戻'; }\nexport function m(n: number): string { if (isEn()) { if (n) return 'E'; } return '戻らず'; }\nexport function q(): string { if (isEn()) return inner(); return 'x'; function inner(): string { return '巻上'; } }\n`,
  // R6b: 英語の側に日本語の字を持つ宣言の参照（pick の取り違え）
  'ui/texts6.ts': `export const MIX6_JA = '取違';\nexport const MIX6_EN = 'Swap';\n`,
  'ui/r6b.ts': `import { pick } from '../i18n/lang';\nimport { MIX6_EN, MIX6_JA } from './texts6';\nexport function sw(): string { return pick(MIX6_EN, MIX6_JA); }\n`,
  // R7b: 表の鍵は知っている日本語だけ・R8: src/i18n のどこでも外を値で読まない
  'i18n/en/keys.ts': `export const K: Record<string, string> = { '既知': 'known', '未知の鍵': 'unknown' };\n`,
  'i18n/bridge.ts': `export { A_JA } from '../ui/texts';\n`,
  // F6: import の時に呼ぶ関数へ渡した字は、宣言の参照が選ばれていても選ばれていない
  'ui/f6.ts': `import { pick } from '../i18n/lang';\nfunction register(s: string): string { return s; }\nexport const ROW = register('静音');\nexport function u(): string { return pick(ROW, 'Quiet'); }\n`,
  // F6 の外（v0.11.0 S3b）: 関数の中で呼ぶ関数へ渡した字は import の時ではない＝宣言が選ばれていれば選ばれている
  'ui/f6b.ts': `import { isEn } from '../i18n/lang';\nfunction rows(): string[] { const out: string[] = []; out.push('関数の中'); return out; }\nexport function w(): string[] { return isEn() ? ['In a function'] : rows(); }\n`,
  // F6 の 1 段の間接（v0.11.0 S3b の見直し）: file の頭で呼ぶ名のある関数の中で関数へ渡した字は import の時（function の宣言と const の関数の式）
  'ui/f6c.ts': `import { pick } from '../i18n/lang';\nfunction keep(s: string): string { return s; }\nfunction build(): string { return keep('間接'); }\nconst build2 = (): string => keep('矢の間接');\nexport const ROW2 = build();\nexport const ROW3 = build2();\nexport function u2(): string { return pick(ROW2, 'Indirect'); }\nexport function u3(): string { return pick(ROW3, 'Arrow'); }\n`,
};

let dir = '';
let rows: JaRow[] = [];
let rules: string[] = [];
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'i18n-scan-'));
  for (const [f, body] of Object.entries(TREE)) {
    mkdirSync(dirname(join(dir, f)), { recursive: true });
    writeFileSync(join(dir, f), body);
  }
  ({ rows, rules } = scan({ src: dir, knownJa: new Set(['キー', '既知']) }));
}, 120_000);
afterAll(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
});

const ruled = (code: string, file: string): boolean => rules.some((r) => r.startsWith(`${code} ${file}`));
const row = (key: string): JaRow | undefined => rows.find((r) => r.key === key);

describe('R5: import の時に走る所で isEn()・pick() を呼ばない', () => {
  it.each(['ui/r5-direct.ts', 'ui/r5-map.ts', 'ui/r5-iife.ts', 'ui/r5-static-block.ts', 'ui/r5-static-prop.ts', 'ui/r5-default.ts', 'ui/alias.ts', 'ui/ns-lang.ts', 'ui/r5-computed.ts', 'ui/r5-call.ts'])('%s は R5', (f) => {
    expect(ruled('R5', f), rules.join('\n')).toBe(true);
  });

  it.each(['ui/ok-method.ts', 'ui/ok-fn.ts', 'ui/owners.ts', 'ui/r2.ts'])('%s は R5 でない（関数の宣言・method・instance の欄・関数の中の .map）', (f) => {
    expect(ruled('R5', f), rules.join('\n')).toBe(false);
  });
});

describe('別名と名前空間の import・値の import()', () => {
  it('isEn as en の英語の側の日本語は R6・pick as p の 1 つ目は選ばれている', () => {
    expect(ruled('R6', 'ui/alias.ts')).toBe(true);
    expect(row('乙')?.state).toBe('picked');
  });

  it.each(['ui/ns-lang.ts', 'ui/ns-texts.ts', 'ui/dyn.ts', 'ui/boot.ts', 'ui/ns-export.ts', 'ui/glob.ts', 'ui/leak.js'])('%s は R9', (f) => {
    expect(ruled('R9', f), rules.join('\n')).toBe(true);
  });

  it('boot.ts の void import(./main) だけは良い（v0.13.13 の入口）', () => {
    expect(ruled('R9', 'boot.ts'), rules.join('\n')).toBe(false);
  });

  it('同じ名前のほかの pick は言語の選びでない（規則なし・選ばれていない）', () => {
    expect(rules.some((r) => r.includes('ui/foreign.ts'))).toBe(false);
    expect(row('外字')?.state).toBe('unpicked');
  });
});

describe('R2・R7・R8', () => {
  it('pick の引数の呼び出し・`${}` の字・呼び出しを含む . の鎖は R2、参照の鎖は良い', () => {
    const r2 = rules.filter((r) => r.startsWith('R2 ui/r2.ts'));
    expect(r2.length, r2.join('\n')).toBe(3);
    expect(row('戊')?.state).toBe('picked');
  });

  it('src/i18n/en の値の import・export … from・export * from は R8、import type と src/i18n の中は良い', () => {
    expect(ruled('R8', 'i18n/en/bad-import.ts')).toBe(true);
    expect(ruled('R8', 'i18n/en/bad-export.ts')).toBe(true);
    expect(ruled('R8', 'i18n/en/bad-star.ts')).toBe(true);
    expect(rules.some((r) => r.includes('i18n/en/ok.ts')), rules.join('\n')).toBe(false);
  });

  it('src/i18n の日本語の字は表の鍵だけ（値は R7）', () => {
    expect(ruled('R7', 'i18n/en/r7.ts')).toBe(true);
    expect(row('キー')?.state).toBe('i18n');
  });
});

describe('二度目の攻めの形（R10・R11・R6b・R7b・R8 の範囲・F6）', () => {
  it('isEn を値の別名に・pick を object の欄に入れると R10（2 つ）', () => {
    expect(rules.filter((r) => r.startsWith('R10 ui/r10.ts')).length, rules.join('\n')).toBe(2);
  });

  it('!isEn() は R11・if (isEn()) の else は選ばれている', () => {
    expect(ruled('R11', 'ui/r11.ts')).toBe(true);
    expect(rules.filter((r) => r.startsWith('R11 ui/r11.ts')).length).toBe(1);
    expect(row('場合')?.state).toBe('picked');
  });
  it('else の無い if (isEn()) がいつも戻れば、後ろの文の日本語は選ばれている（v0.11.0 S7）・戻らない道があれば選ばれていない', () => {
    expect(row('早戻')?.state).toBe('picked');
    expect(row('戻らず')?.state).toBe('unpicked');
    expect(row('巻上')?.state).not.toBe('picked'); // 巻き上げられる function の宣言は英語の側から呼べる
  });

  it('pick(EN, JA) の取り違えは R6（英語の側に日本語の字を持つ宣言）', () => {
    expect(ruled('R6', 'ui/r6b.ts'), rules.join('\n')).toBe(true);
  });

  it('表の鍵の知らない日本語は R7b・知っている日本語は良い', () => {
    expect(rules.filter((r) => r.startsWith('R7b i18n/en/keys.ts')).length, rules.join('\n')).toBe(1);
    expect(rules.some((r) => r.startsWith('R7b i18n/en/ok.ts'))).toBe(false);
  });

  it('src/i18n のどこでも src/i18n の外を値で export … from すると R8', () => {
    expect(ruled('R8', 'i18n/bridge.ts')).toBe(true);
  });

  it('import の時に関数へ渡した字は選ばれていない（F6）', () => {
    expect(row('静音')?.state).toBe('unpicked');
  });

  it('関数の中で呼ぶ関数へ渡した字は import の時ではない（v0.11.0 S3b。宣言が選ばれていれば選ばれている）', () => {
    expect(row('関数の中')?.state).toBe('picked');
  });

  it('file の頭で呼ぶ名のある関数の中で関数へ渡した字は import の時（F6 の 1 段の間接。function の宣言と const の関数の式）', () => {
    expect(row('間接')?.state).toBe('unpicked');
    expect(row('矢の間接')?.state).toBe('unpicked');
  });
});

describe('宣言の参照と分け方', () => {
  it('どの参照も選ばれている宣言は picked・一部だけなら unpicked・参照なしは unpicked', () => {
    expect(row('持')?.state).toBe('picked');
    expect(row('混')?.state).toBe('unpicked');
    expect(row('無')?.state).toBe('unpicked');
  });

  it('import の時に走る所の日本語の側も R5 で止まる（選ばれていても規則で落ちる）', () => {
    expect(row('行 ')?.state).toBe('picked');
    expect(ruled('R5', 'ui/r5-map.ts')).toBe(true);
  });

  it('模擬の名の file でも main.ts から読まれる物は ui（.js の指定でも）・読まれない物は sim', () => {
    expect(row('模擬字')?.cls).toBe('ui');
    expect(row('模擬字二')?.cls).toBe('ui');
    expect(row('遠字')?.cls).toBe('sim');
  });

  it('基準の多重集合は分け方ごと（ui の字を dev の file へ動かすと消えた＋増えた）', () => {
    const a = literalMultiset([{ file: 'ui/a.ts', line: 1, kind: 'str', key: '字', cls: 'ui', state: 'unpicked' }]);
    const b = literalMultiset([{ file: 'config/a-data.ts', line: 1, kind: 'str', key: '字', cls: 'dev', state: 'unpicked' }]);
    const d = multisetDiff(a, b);
    expect(d.missing.length).toBe(1);
    expect(d.extra.length).toBe(1);
    expect(keyOfBaseline(d.missing[0]!.key)).toBe('字');
  });
});
