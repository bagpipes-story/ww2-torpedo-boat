// scripts/i18n/scan-ja.mjs の型（v0.11.0 S0。tests/i18n-literals が tsconfig.node の型検査の下で import する）
export interface JaRow {
  file: string;
  line: number;
  kind: 'str' | 'tpl' | 'regex';
  key: string;
  cls: 'ui' | 'dev' | 'sim' | 'lab' | 'i18n';
  state: 'picked' | 'unpicked' | 'unused' | 'carried' | 'en' | 'i18n';
  /** 運ぶ日本語（state が carried）の宣言の鍵（CARRIED_OWNERS の file:名） */
  owner?: string;
}
export const REPO: string;
export const SRC: string;
export const BASELINE_PATH: string;
export const PENDING_PATH: string;
export const BASELINE_COMMIT: string;
export const CJK: RegExp;
export const ALLOWED_ADDITIONS: readonly string[];
export const UNUSED_OWNERS: readonly string[];
export const CARRIED_OWNERS: Readonly<Record<string, string>>;
export function scan(opts?: { src?: string; knownJa?: Set<string> }): { rows: JaRow[]; rules: string[]; unusedRefs: string[] };
export function keyOfBaseline(k: string): string;
export function literalMultiset(rows: readonly JaRow[]): Record<string, number>;
export function pendingByFile(rows: readonly JaRow[]): Record<string, number>;
export function multisetDiff(base: Record<string, number>, now: Record<string, number>): { missing: { key: string; n: number }[]; extra: { key: string; n: number }[] };
