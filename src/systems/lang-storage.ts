// 言語の保存と起動の時の決め（v0.11.0 S1。CLAUDE.md §2「言語（英語版）」・ユーザーの決め U-L1）。systems/sfx-settings と同じ作法: 読めない・書けない
// （プライベートブラウズ・容量・無効）時も例外を外へ出さない。update では触らない（§7）。言語はこのページの間は src/i18n/lang が持つ（保存が効かない端末でも効く）。
// 決めの順: ?debug&lang=ja|en（保存しない）→ 保存の値 → ?debug で保存が無ければ日本語 → 何も選んでいない時は端末の言語（config/lang-config の LANG_FIRST_LAUNCH）。
// initLang は Boot の create の最初に 1 回（全部の import の後）。?debug の時は、それより前に isEn・pick を呼んだ数を window.__langEarly に出す（ヘッドレスの台本が 0 を見る＝
// import の時に言語を選ぶと Boot が言語を決める前に文が固まる。Node で読めない Phaser の module もここで見る）。
import { DEBUG_ENABLED } from '../config/game-config';
import { LANG_FIRST_LAUNCH, LANG_STORAGE_KEY } from '../config/lang-config';
import { isLang, langCallCount, resolveLang, setLang, type Lang } from '../i18n/lang';

/** 保存の値（無い・読めなければ null） */
function storedLang(): string | null {
  try {
    return globalThis.localStorage?.getItem(LANG_STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}

/** 端末の言語（取れなければ空） */
function deviceLangs(): readonly string[] {
  try {
    const n = globalThis.navigator;
    if (!n) return [];
    if (Array.isArray(n.languages) && n.languages.length > 0) return n.languages;
    return typeof n.language === 'string' ? [n.language] : [];
  } catch {
    return [];
  }
}

/** Boot の create の最初に 1 回: 言語を決める */
export function initLang(): void {
  if (DEBUG_ENABLED && typeof window !== 'undefined') (window as unknown as { __langEarly?: number }).__langEarly = langCallCount();
  const override = DEBUG_ENABLED && typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('lang') : null;
  setLang(resolveLang(override, storedLang(), deviceLangs(), LANG_FIRST_LAUNCH, DEBUG_ENABLED));
}

/** Title の言語のボタン: 言語を替えて覚える（書けなければこのページの間だけ） */
export function chooseLang(l: Lang): void {
  setLang(l);
  try {
    globalThis.localStorage?.setItem(LANG_STORAGE_KEY, l);
  } catch {
    // 覚えないだけ
  }
}

/** 保存の値が言語として読めるか（tests） */
export function savedLangValid(): boolean {
  return isLang(storedLang());
}
