// 追加パック（課金）で開く物の口（v0.13.18。ユーザーの要望 2026-12-30「課金したら解放」＝3 倍速と全景）。課金の形はユーザーの決め U-B1（CLAUDE.md §2「ストア」）。
// 課金はまだ無い（v0.12.0 で作る）ので、今はどの端末でも開いている。課金を作る時は、ここが購入の記録を読むだけにする（呼ぶ側は変えない）。
// どのパックで開くか（設計の既定・ユーザー未確認）: どれか 1 つを持っていれば開く。?debug&nopack で、持っていない見え方を試せる。

const QUERY = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search);
const DEBUG_NO_PACK = QUERY !== null && QUERY.has('debug') && QUERY.has('nopack');

/** 3 倍速と全景を使えるか */
export function extraControlsOwned(): boolean {
  return !DEBUG_NO_PACK;
}
