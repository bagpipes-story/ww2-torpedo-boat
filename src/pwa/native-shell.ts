// iOS アプリ（Capacitor）の中で動いているか（v0.12.0 S0）。Capacitor は capacitor://localhost からページを出す。
// アプリでは Service Worker を登録しない（WKWebView は capacitor:// の Service Worker を持たない・ファイルはみなアプリに入っている）。
// window に触らない純粋な関数（呼ぶ側が location.protocol を渡す）。@capacitor/core を読まない＝PWA の bundle に Capacitor を入れない。

/** Capacitor の iOS のページの scheme（capacitor.config.json の ios.scheme を変えていない時の既定） */
export const NATIVE_SHELL_PROTOCOL = 'capacitor:';

/** location.protocol から、Capacitor のアプリの中か */
export function isNativeShellProtocol(protocol: string): boolean {
  return protocol === NATIVE_SHELL_PROTOCOL;
}
