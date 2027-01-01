// ゲームの本体を読めなかった時の一言（v0.13.20）: 前は真っ黒なままで、何が起きたか分からなかった。ページの字 1 行だけ（Phaser がまだ無い所なので DOM で出す）。
// 言語の決め方は systems/lang-storage と同じ（保存の値 → 端末の言語）。あちらは画面の大きさの設定まで読むので、入口の側では鍵と決め方だけを借りる。
import { LANG_FIRST_LAUNCH, LANG_STORAGE_KEY } from '../config/lang-config';
import { LOAD_FAILED_EN } from '../i18n/en/boot';
import { pick, resolveLang, setLang } from '../i18n/lang';

export const LOAD_FAILED_JA = '読み込みに失敗しました。アプリを閉じて開き直してください。';

function saved(): string | null {
  try {
    return window.localStorage.getItem(LANG_STORAGE_KEY);
  } catch {
    return null;
  }
}

/** 真ん中に 1 行（何度呼んでも 1 つ）。戻りは出した文 */
export function showLoadFailure(doc: Document = document): string {
  setLang(resolveLang(null, saved(), window.navigator.languages ?? [], LANG_FIRST_LAUNCH, false));
  const text = pick(LOAD_FAILED_JA, LOAD_FAILED_EN);
  const id = 'load-failed';
  const p = doc.getElementById(id) ?? doc.body.appendChild(doc.createElement('p'));
  p.id = id;
  p.textContent = text;
  p.style.cssText = 'position:fixed;left:0;right:0;top:50%;margin:0;padding:0 24px;transform:translateY(-50%);text-align:center;color:#dfe7e2;font:16px/1.7 -apple-system,"Hiragino Sans",sans-serif';
  return text;
}
