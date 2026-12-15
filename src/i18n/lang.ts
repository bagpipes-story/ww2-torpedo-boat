// 言語の口（v0.11.0 S1。CLAUDE.md §2「言語（英語版）」）: 今の言語を 1 つ持ち、文を使う所で日本語か英語かを選ぶ。何も import しない（core・ui・tests のどこからでも読める）。
// - 日本語の文と *_JA・*Ja() は 1 字も変えず、使う所で `isEn() ? 英語 : 日本語`（式）か `pick(日本語の定数, 英語の定数)`（参照と字だけ）で選ぶ（scripts/i18n/scan-ja の R2）。
// - 言語は Boot の create の最初に systems/lang-storage の initLang が決める（全部の import の後）＝import の時に走る所で isEn・pick を呼ばない（R5）。
//   構文では見えない呼び出し（頭の宣言から呼ぶ別の関数の中）は langCallCount で tests/i18n-ja-golden が見る（全部の module を読む間に 0 回）。
// - 既定は日本語（vitest・模擬・ヘッドレスは initLang を呼ばないので日本語のまま。英語の tests は setLang('en') と後で setLang('ja')）。
// 毎フレームの仕事は増やさない: isEn は変数を読んで数えるだけで、文を作るのは今も文が変わった時と create だけ。

export type Lang = 'ja' | 'en';

let current: Lang = 'ja';
/** isEn・pick を呼んだ数（import の間に呼んでいないかを tests が見る） */
let calls = 0;

/** 今の言語 */
export function lang(): Lang {
  return current;
}

/** 英語か（文を使う所で `isEn() ? 英語 : 日本語`） */
export function isEn(): boolean {
  calls++;
  return current === 'en';
}

/** 日本語と英語の定数から今の言語の方（両方とも作り済みの値だけを渡す。式は isEn() の三項で） */
export function pick<T>(ja: T, en: T): T {
  calls++;
  return current === 'en' ? en : ja;
}

/** 言語を替える（Boot の initLang・Title の言語のボタン・tests） */
export function setLang(l: Lang): void {
  current = l;
}

/** isEn・pick を呼んだ数（tests/i18n-ja-golden） */
export function langCallCount(): number {
  return calls;
}

/** 言語の文字列か（保存の値・URL の値の読み） */
export function isLang(v: unknown): v is Lang {
  return v === 'ja' || v === 'en';
}

/** 初めての起動の決め方（ユーザーの決め U-L1＝端末の言語） */
export type FirstLaunchPolicy = 'device' | 'ja';

/**
 * 起動の時の言語を決める（純粋。systems/lang-storage が読み出した値を渡す）:
 * 1 `?debug&lang=` の上書き（保存しない）→ 2 保存の値 → 3 ?debug で保存が無ければ日本語（道具が端末の言語に左右されない）→ 4 初めての起動の決め方
 * （device: 端末の言語の 1 つ目が ja で始まれば日本語・ほかは英語。言語の取れない端末は日本語）
 */
export function resolveLang(override: unknown, saved: unknown, deviceLangs: readonly string[], policy: FirstLaunchPolicy, debug: boolean): Lang {
  if (isLang(override)) return override;
  if (isLang(saved)) return saved;
  if (debug) return 'ja';
  if (policy === 'ja') return 'ja';
  const first = deviceLangs.find((s) => typeof s === 'string' && s.length > 0);
  if (first === undefined) return 'ja';
  return first.toLowerCase().startsWith('ja') ? 'ja' : 'en';
}
