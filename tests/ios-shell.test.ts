// v0.12.0 S0: iOS アプリ（Capacitor）の器の設定を固める。
// Apple の登録が無い段なので、ビルドは .github/workflows/ios-build.yml（署名なし・シミュレータ）で確かめる。ここは文と設定のファイルを読むだけ。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isNativeShellProtocol, NATIVE_SHELL_PROTOCOL } from '../src/pwa/native-shell';

const read = (p: string): string => readFileSync(p, 'utf8');
const config = JSON.parse(read('capacitor.config.json')) as { appId: string; appName: string; webDir: string };
const plist = read('ios/App/App/Info.plist');
const pbx = read('ios/App/App.xcodeproj/project.pbxproj');

/** plist の <key>k</key> の次の値の塊（<array>…</array> か 1 つの要素） */
function plistValue(key: string): string {
  const i = plist.indexOf(`<key>${key}</key>`);
  expect(i, key).toBeGreaterThanOrEqual(0);
  const rest = plist.slice(i + key.length + 11).trimStart();
  if (rest.startsWith('<array>')) return rest.slice(0, rest.indexOf('</array>') + 8);
  const m = /^<(\w+)\/>|^<(\w+)>[^<]*<\/\2>/.exec(rest);
  expect(m, key).not.toBeNull();
  return m![0];
}

/** PNG の幅・高さ・色の型（2＝RGB の不透明。6 は透明あり） */
function pngHeader(p: string): { w: number; h: number; colorType: number } {
  const b = readFileSync(p);
  expect(b.subarray(1, 4).toString('ascii')).toBe('PNG');
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), colorType: b[25]! };
}

describe('iOS の器（v0.12.0 S0）', () => {
  it('アプリの中だけ Service Worker を登録しない（capacitor: の scheme）', () => {
    expect(NATIVE_SHELL_PROTOCOL).toBe('capacitor:');
    expect(isNativeShellProtocol('capacitor:')).toBe(true);
    for (const p of ['https:', 'http:', 'file:', '']) expect(isNativeShellProtocol(p)).toBe(false);
    const sw = read('src/pwa/register-sw.ts');
    const skip = sw.indexOf('if (isNativeShellProtocol(window.location.protocol)) return;');
    expect(skip).toBeGreaterThan(0);
    expect(skip).toBeGreaterThan(sw.indexOf("if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;"));
    expect(skip).toBeLessThan(sw.indexOf(".has('nosw')"));
  });

  it('PWA の bundle に Capacitor を入れない（src は @capacitor を import しない）', () => {
    const files = ['src/pwa/register-sw.ts', 'src/pwa/native-shell.ts', 'src/main.ts'];
    for (const f of files) expect(read(f), f).not.toMatch(/(from|import\()\s*['"]@capacitor\//);
  });

  it('Capacitor は 8 系（9 は Node 24 と Xcode 27 が要る。この環境は Node 22）', () => {
    const pkg = JSON.parse(read('package.json')) as { dependencies: Record<string, string>; devDependencies: Record<string, string> };
    expect(pkg.dependencies['@capacitor/core']).toMatch(/^\^8\./);
    expect(pkg.dependencies['@capacitor/ios']).toMatch(/^\^8\./);
    expect(pkg.devDependencies['@capacitor/cli']).toMatch(/^\^8\./);
  });

  it('capacitor.config.json: 名・ビルドの置き場・逆ドメインの ID', () => {
    expect(config.appName).toBe('Night Hunters');
    expect(config.webDir).toBe('dist');
    expect(config.appId).toMatch(/^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)+$/);
    expect(pbx.match(/PRODUCT_BUNDLE_IDENTIFIER = ([^;]+);/g)).toEqual([
      `PRODUCT_BUNDLE_IDENTIFIER = ${config.appId};`,
      `PRODUCT_BUNDLE_IDENTIFIER = ${config.appId};`,
    ]);
  });

  it('Info.plist: 横持ちだけ・状態バーなし・暗号の申告・arm64・表示名・英語と日本語', () => {
    for (const k of ['UISupportedInterfaceOrientations', 'UISupportedInterfaceOrientations~ipad']) {
      const v = plistValue(k);
      expect(v).toContain('UIInterfaceOrientationLandscapeRight');
      expect(v).toContain('UIInterfaceOrientationLandscapeLeft');
      expect(v).not.toContain('Portrait');
    }
    expect(plistValue('UIStatusBarHidden')).toBe('<true/>');
    expect(plistValue('UIViewControllerBasedStatusBarAppearance')).toBe('<false/>');
    expect(plistValue('ITSAppUsesNonExemptEncryption')).toBe('<false/>');
    expect(plistValue('UIRequiresFullScreen')).toBe('<true/>');
    expect(plistValue('UIRequiredDeviceCapabilities')).toContain('<string>arm64</string>');
    expect(plist).not.toContain('armv7');
    expect(plistValue('CFBundleDisplayName')).toBe('<string>Night Hunters</string>');
    const loc = plistValue('CFBundleLocalizations');
    expect(loc).toContain('<string>en</string>');
    expect(loc).toContain('<string>ja</string>');
  });

  it('iPhone だけ（TARGETED_DEVICE_FAMILY = 1）', () => {
    expect(pbx.match(/TARGETED_DEVICE_FAMILY = [^;]+;/g)).toEqual(['TARGETED_DEVICE_FAMILY = 1;', 'TARGETED_DEVICE_FAMILY = 1;']);
  });

  it('アイコン 1024 と起動画面 2732 は不透明の RGB（scripts/make-icons が書く）', () => {
    const icon = pngHeader('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png');
    expect(icon).toEqual({ w: 1024, h: 1024, colorType: 2 });
    for (const n of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) {
      expect(pngHeader(`ios/App/App/Assets.xcassets/Splash.imageset/${n}`)).toEqual({ w: 2732, h: 2732, colorType: 2 });
    }
  });

  it('ビルドの流れ: macOS 26・署名なし・秘密を使わない', () => {
    const wf = read('.github/workflows/ios-build.yml');
    expect(wf).toContain('runs-on: macos-26');
    expect(wf).toContain('CODE_SIGNING_ALLOWED=NO');
    expect(wf).toContain('VITE_BASE: /\n');
    expect(wf).toContain('npx cap sync ios');
    expect(wf).not.toMatch(/secrets\./);
    expect(wf).toContain('IOS_SHOT_BEGIN');
  });
});
