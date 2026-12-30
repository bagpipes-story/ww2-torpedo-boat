// v0.11.0 S0（英語版の網 L2）: 画面の日本語の字を持つ module が書き出す値（起動時に組む STATUS_LABEL・DONE/FAIL・CONVOY_TARGET_LABEL なども）の
// 日本語の字を集め、名前ごとの sha を基準（tests/fixtures/i18n/ja-exports.json＝2a7ce73）と比べる。字の保存（i18n-literals）は字の中身を、ここは組んだ後の値を見る。
// module は動的な import（パスは文字列）で読む＝tsconfig.node の型検査は window を触る module を読まない。Phaser を import する module は Node で読めないので
// 基準に「読めない」と書いておく（読めなくなった・読めるようになったも違い）。値は名前と sha の多重集合で比べる（同じ名前・同じ値の書き出しを別の file へ動かすのは良い）。
// 基準の作り直し（v0.11.0 の間はしない）: UPDATE_I18N=1 npx vitest run tests/i18n-ja-golden（わざと残した 2 つ＝scenes/result-scene の "unimportable" と ui/mission-line の {} が落ちるので、替わった所だけを手で直す）
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { BASELINE_COMMIT, CJK, SRC, scan } from '../scripts/i18n/scan-ja.mjs';

const GOLDEN_PATH = 'tests/fixtures/i18n/ja-exports.json';
interface Golden { base: string; modules: Record<string, Record<string, string> | 'unimportable'> }

/** 値の中の日本語の字を [道, 字] で集める（関数・class の実体は見ない。深さ 6 まで） */
function jaStrings(v: unknown, path: string, out: [string, string][], seen: Set<object>, depth: number): void {
  if (typeof v === 'string') { if (CJK.test(v)) out.push([path, v]); return; }
  if (v === null || typeof v !== 'object' || depth > 6 || seen.has(v)) return;
  seen.add(v);
  const proto = Object.getPrototypeOf(v);
  if (Array.isArray(v)) { v.forEach((x, i) => jaStrings(x, `${path}[${i}]`, out, seen, depth + 1)); return; }
  if (proto !== Object.prototype && proto !== null) return;
  for (const k of Object.keys(v).sort()) jaStrings((v as Record<string, unknown>)[k], `${path}.${k}`, out, seen, depth + 1);
}

const sha = (s: string): string => createHash('sha256').update(s).digest('hex').slice(0, 16);

let modules: Golden['modules'] = {};
/** 全部の module を読む間に isEn・pick を呼んだ数（v0.11.0 S1。import の時に言語を選ぶと Boot が言語を決める前に固まる＝R5 の構文で見えない形も） */
let importCalls = -1;
beforeAll(async () => {
  const files = [...new Set(scan().rows.filter((r) => r.cls === 'ui').map((r) => r.file))].sort();
  const lang = (await import(pathToFileURL(join(SRC, 'i18n/lang.ts')).href)) as { langCallCount(): number };
  const c0 = lang.langCallCount();
  const out: Golden['modules'] = {};
  for (const f of files) {
    let mod: Record<string, unknown>;
    try {
      mod = (await import(pathToFileURL(join(SRC, f)).href)) as Record<string, unknown>;
    } catch {
      out[f] = 'unimportable';
      continue;
    }
    const ex: Record<string, string> = {};
    for (const name of Object.keys(mod).sort()) {
      const got: [string, string][] = [];
      jaStrings(mod[name], name, got, new Set(), 0);
      if (got.length > 0) ex[name] = sha(JSON.stringify(got));
    }
    out[f] = ex;
  }
  modules = out;
  importCalls = lang.langCallCount() - c0;
  if (process.env.UPDATE_I18N === '1') writeFileSync(GOLDEN_PATH, JSON.stringify({ base: BASELINE_COMMIT, modules }, null, 1) + '\n');
}, 120_000);

describe('書き出した日本語の値（v0.11.0 S0・L2）', () => {
  it('基準は 2a7ce73（v0.10.4）', () => {
    const g = JSON.parse(readFileSync(GOLDEN_PATH, 'utf8')) as Golden;
    expect(g.base).toBe(BASELINE_COMMIT);
  });

  it('画面の日本語の字を持つ module の書き出す値の日本語は基準と同じ（名前と値の多重集合・読めない module の組）', () => {
    const g = JSON.parse(readFileSync(GOLDEN_PATH, 'utf8')) as Golden;
    const pairs = (m: Golden['modules']): string[] => Object.values(m).flatMap((v) => (v === 'unimportable' ? [] : Object.entries(v).map(([n, h]) => `${n} ${h}`))).sort();
    const unimportable = (m: Golden['modules']): string[] => Object.keys(m).filter((k) => m[k] === 'unimportable').sort();
    expect(pairs(modules), '書き出した日本語の値が変わった（名前 sha）').toEqual(pairs(g.modules));
    // 画面の日本語の字が無くなって走査から外れた module（v0.11.0 S3b の scenes/result-scene＝文を ui/result-lines へ移した）は比べない（字の中身は i18n-literals の多重集合が見る）
    expect(unimportable(modules).filter((k) => k in g.modules), '基準の module が読めなくなった・読めるようになった（新しい module は数えない）').toEqual(unimportable(g.modules).filter((k) => k in modules));
    // 文を移した module（v0.11.0 S3a の ui/mission-line＝normalLineJa を ui/hud-lines へ・S3b の scenes/result-scene＝ui/result-lines へ）
    expect(Object.keys(g.modules).filter((k) => !(k in modules)).sort(), '走査から外れた module は文を移した物だけ').toEqual(['scenes/result-scene.ts', 'ui/mission-line.ts']);
  });

  it('どの module も import の間に isEn()・pick() を呼ばない（Boot が言語を決める前に文が固まらない）', () => {
    expect(importCalls).toBe(0);
  });

  it('Node で読める module が大半で、起動時に組む値も見ている', () => {
    const vals = Object.values(modules);
    expect(vals.filter((v) => v !== 'unimportable').length).toBeGreaterThan(vals.length * 0.8);
    const hud = modules['ui/hud-lines.ts'];
    expect(hud !== 'unimportable' && hud !== undefined && Object.keys(hud).length > 0).toBe(true);
  });
});
