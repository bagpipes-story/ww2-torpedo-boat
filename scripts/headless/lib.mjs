// ヘッドレスの道具の共通部分（v0.6.10 S5a で作り直した。v0.6.9 の scratchpad の道具はコンテナの作り直しで失われた）。ゲームは import しない（開発の道具だけ）。
// - serve(dir): ビルドした site（VITE_BASE=/ww2-torpedo-boat/ npm run build の出力）を http://127.0.0.1:<port>/ww2-torpedo-boat/ で配る。
// - openGame(browser, base, query, opts): ページを開き、requestAnimationFrame を止めて（Phaser の loop は回らない＝偽の時計）、window.__game が起動するまで待つ。
//   以後は page 側の __hl.frame(deltaMs) が game.headlessStep(time, delta) を 1 回呼ぶ（描画しない。描くのは __hl.render() の game.step(time, 0) だけ）。
//   ?debug は自動で付ける（window.__game の公開）。Service Worker は &nosw で入れない。
// - 起動の直後は delta 0 のフレームで Mission の world ができるまで進める（固定ステップを 1 つも回さない＝記録の前にステップが走らない）。
// 実行: 各道具の頭の注を見る（node scripts/headless/<tool>.mjs）。Playwright は入っている require('playwright') を使う。
// v0.7.1 S0: 音の 3 つの状態（どの道具にも効く環境変数）。既定＝今までどおり（context は suspended のまま）・AUDIO=1＝context が running・NOAUDIO=1＝AudioContext なし。
// v0.11.0 S0（screens-ab）: newContext の locale は opts.locale ?? 'ja-JP'（Node・Chromium の既定は en-US。英語版は端末の言語を読むので、今までの道具は日本語の端末として開く）。
//   objects(key, opt) は opt.paused で止まっている（PAUSED）シーンも写し、hl.nameDrop（名前の配列）にある .name の物を除く（除いた数は nameDropped。既定は空＝今までどおり）。
//   opt.shapes は四角（大きさ・塗り・枠＝ボタンの選んだ印）と Graphics（描いた命令の数と指紋）も写す（opt を渡さない今までの道具の写しは同じ。TileSprite の絵の鍵は Phaser が毎回 UUID で作るので写さない）。
//   v0.13.6: 組（Container。Result が使う）の中の物も、組の位置・倍率・α・見えるかを掛けて並べる（hl.flat。組の無いシーンの写しは同じ）。Result を読む口は result-page.mjs。
//   ページの Date.now は既定で偽の時計（fakeDate。REALDATE=1 で壁の時計）。
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { createRequire } from 'node:module';
import { resultInit } from './result-page.mjs';

const require = createRequire(import.meta.url);
const pw = require('playwright');
/** 音の状態（v0.7.1 S0。spec-v0710 §9.3・§14 L7）: AUDIO=1 は autoplay を許して起動する（Phaser の AudioContext が running になる＝音が鳴る状態で遊びが同じかを見る） */
const AUDIO_ARGS = process.env.AUDIO === '1' ? ['--autoplay-policy=no-user-gesture-required'] : null;
/** NOAUDIO=1 はページの script の前に AudioContext を消す（Phaser は WebAudio 無しの sound manager になる＝音のエンジンが無い状態） */
const NO_AUDIO = process.env.NOAUDIO === '1';
if (AUDIO_ARGS && NO_AUDIO) throw new Error('AUDIO=1 と NOAUDIO=1 は一緒に使えない');
/** どの道具も chromium.launch() だけを使う。AUDIO=1 の時だけ引数を足した launch に差し替える（どちらも無ければ playwright の物そのまま） */
export const chromium = AUDIO_ARGS ? { launch: (o = {}) => pw.chromium.launch({ ...o, args: [...(o.args ?? []), ...AUDIO_ARGS] }) } : pw.chromium;

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
export const BASE_PATH = '/ww2-torpedo-boat/';
/** 1 フレームの ms（固定ステップ 1/60 秒と同じ） */
export const FRAME_MS = 1000 / 60;
/** iPhone 15（論理幅 1560）・iPhone SE（1280）の横向きの CSS px */
export const VIEWPORTS = { 1560: { width: 852, height: 393 }, 1280: { width: 667, height: 375 } };

/**
 * site を配る（戻りは base の URL と close）。opts.isolate は COOP・COEP の見出しを付ける（v0.6.11 S7 の evac-perf。crossOriginIsolated で performance.now が
 * 100 μs ではなく 5 μs 刻みになる。省けば今のまま）
 */
export async function serve(dir, opts = {}) {
  const iso = opts.isolate ? { 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp' } : {};
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://x');
      let p = decodeURIComponent(url.pathname);
      if (!p.startsWith(BASE_PATH)) { res.writeHead(404); res.end(); return; }
      p = p.slice(BASE_PATH.length) || 'index.html';
      const file = normalize(join(dir, p));
      if (!file.startsWith(normalize(dir))) { res.writeHead(403); res.end(); return; }
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store', ...iso });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  return { base: `http://127.0.0.1:${port}${BASE_PATH}`, close: () => new Promise((r) => server.close(r)) };
}

/**
 * v0.11.0 S0: ページの Date.now を偽の時計から作る（pageInit の後に入れる init script。起点は screens-ab の sxInit と同じ）。Phaser の TweenManager は Date.now で進む（自艇の沈む絵・
 * 帰投の輪の脈など）ので、壁の時計のままだと機の負荷で任務の終わりのフレームが A と B で ±1 ずれた（v0.11.0 S0 の門の ab-replay us04・us05・result。ビルドはバイトで同じ）。
 * seed の無い sortieSeed も両方の側で同じ値。REALDATE=1 で今までどおり壁の時計
 */
function fakeDate() {
  const T0 = 1767225600000;
  Date.now = () => T0 + Math.floor(window.__hl ? window.__hl.t : 0);
}
const REAL_DATE = process.env.REALDATE === '1';

/** ページの中の道具（addInitScript で入れる）: rAF を止め、__hl に 1 フレーム進める口・描く口・世界と入力の読み口を置く */
function pageInit() {
  window.requestAnimationFrame = () => 0;
  window.cancelAnimationFrame = () => {};
  const hl = {
    t: 0,
    game() { return window.__game; },
    mission() { const g = window.__game; return g ? g.scene.getScene('Mission') : null; },
    world() { const m = hl.mission(); return m ? m.world : null; },
    /** v0.10.1 S1a: 殴り込みの戦闘のシーン（?debug&raid=<面>）と、その世界の持ち主（systems/raid-battle の RaidBattle。世界は .w・入力は registry の inputState） */
    raid() { const g = window.__game; return g ? g.scene.getScene('Raid') : null; },
    battle() { const r = hl.raid(); return r ? r.battle : null; },
    active(key) { const g = window.__game; return g ? g.scene.isActive(key) : false; },
    frame(delta) { hl.t += delta; window.__game.headlessStep(hl.t, delta); },
    render() { window.__game.step(hl.t, 0); },
    /** 自艇の入力（スティックの代わり。stickActive でキーボードの上書きを止める） */
    steer(headingDeg, speed01) { const w = hl.world(); const i = w.input; i.stickActive = true; i.headingDeg = headingDeg; i.speed01 = speed01; },
    bearing(x0, y0, x1, y1) { return ((Math.atan2(x1 - x0, -(y1 - y0)) * 180) / Math.PI + 360) % 360; },
    /** シーンの物を組（Container）の中まで平らに: { o, x, y, sx, sy, a, v, d }（組の位置・倍率・α・見えるかを掛けた値。d は組の深さ。組に入っていない物はその物の値のまま） */
    flat(key) {
      const s = window.__game.scene.getScene(key);
      const out = [];
      const walk = (list, p) => {
        for (const o of list) {
          const x = p ? p.x + o.x * p.sx : o.x;
          const y = p ? p.y + o.y * p.sy : o.y;
          const a = p ? p.a * o.alpha : o.alpha;
          const v = p ? p.v && o.visible : o.visible;
          const d = p ? p.d : o.depth;
          if (o.type === 'Container') walk(o.list, { x, y, sx: (p ? p.sx : 1) * o.scaleX, sy: (p ? p.sy : 1) * o.scaleY, a, v, d });
          else out.push({ o, x, y, sx: p ? p.sx : 1, sy: p ? p.sy : 1, a, v, d });
        }
      };
      if (s) walk(s.children.list, null);
      return out;
    },
    /** HUD（と Result）の物: 文・大きさ・色・位置・原点・α・見えるか（type ごと） */
    objects(key, opt) {
      const g = window.__game;
      const s = g.scene.getScene(key);
      if (!s || !(g.scene.isActive(key) || (opt && opt.paused && g.scene.isPaused(key)))) return [];
      const out = [];
      for (const f of hl.flat(key)) {
        const o = f.o;
        if (hl.ctrlDrop && hl.isCtrl(o)) { hl.ctrlDropped++; continue; }
        if (hl.nameDrop.length > 0 && hl.nameDrop.includes(o.name)) { hl.nameDropped++; continue; }
        const r = { type: o.type, x: f.x, y: f.y, ox: o.originX, oy: o.originY, a: f.a, v: f.v, sx: o.scaleX * f.sx, sy: o.scaleY * f.sy, d: f.d };
        if (o.type === 'Text') { r.text = o.text; r.size = o.style.fontSize; r.color = o.style.color; r.w = o.width; r.h = o.height; }
        else if (o.type === 'Image' || o.type === 'Sprite') { r.tex = o.texture ? o.texture.key : ''; r.tint = o.tintTopLeft; r.ang = o.angle; }
        if (opt && opt.shapes) {
          if (o.type === 'Rectangle') { r.w = o.width; r.h = o.height; r.fc = o.fillColor; r.fa = o.fillAlpha; r.f = o.isFilled; r.sc = o.strokeColor; r.sa = o.strokeAlpha; r.lw = o.lineWidth; r.st = o.isStroked; }
          else if (o.type === 'Graphics') { r.cbn = o.commandBuffer.length; r.cbh = hl.fnv(o.commandBuffer.join(',')); }
        }
        out.push(r);
      }
      return out;
    },
    texts(key) { return hl.objects(key).filter((o) => o.type === 'Text').map((o) => o.text); },
    /**
     * v0.13.20: 任務の HUD が「言っている事」だけ（置き方・大きさ・絵に依らない）: 2 行目の元の文と色・［任務］の行の文と色・兵装の上の 1 行・夜明けの帯の字。前の HUD（〜v0.13.19。ui/boat-hud の Text）と
     * v0.13.20 からの HUD（ui/line-buffer。画面には「命令の板」と上の 1 行に分けて出す）の両方で読める＝画面を作り直した版の前後でも、文が 1 字も変わっていないことを比べられる（SAYS=1）
     */
    says() {
      const h = window.__game.scene.getScene('Hud');
      if (!h || !hl.active('Hud')) return null;
      const line = h.desk ? h.desk.buffer : h.boatHud ? h.boatHud.missionLine.missionText : null;
      const cue = h.cue ?? (h.panel ? h.panel.cue : null);
      const of = (t) => (t ? [t.text, t.style ? t.style.color : t.color] : null);
      return { line: of(line), task: h.objectiveLine ? of(h.objectiveLine.text) : null, cue: cue && cue.text.visible ? cue.text.text : '', banner: h.dawnBanner ? h.dawnBanner.texts.map((t) => t.text) : [] };
    },
    /**
     * v0.8.3: 「静音」「倍速」の丸と字（v0.8.2 までのビルドには無い）。IP1 からは一時停止の周りの弧で、名前 'ctrl-toggle'（systems/control-toggle-buttons）で見分ける（59a0e71 の x 156・252・y 270 も）。
     * ctrlDrop が真なら objects()（と texts()）が除き、除いた数を ctrlDropped に足す（ab-replay・hud-ab の CTRLUI。既定は除かない＝今までどおり）
     */
    ctrlDrop: false,
    ctrlDropped: 0,
    /** v0.11.0 S0: objects() が除く物の .name（screens-ab の NAME_DROP。例 'lang-toggle'＝B にだけある言語のボタン）と除いた数。既定は空＝今までどおり */
    nameDrop: [],
    nameDropped: 0,
    isCtrl(o) { return o.name === 'ctrl-toggle' || (o.y === 270 && (o.x === 156 || o.x === 252) && ((o.type === 'Image' && o.texture && o.texture.key === 'tex-round-button') || (o.type === 'Text' && /^(静音|倍速)/.test(o.text)))); },
    fnv(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0; return h; },
  };
  window.__hl = hl;
}

/**
 * ゲームを開く: query は ?debug の後ろ（例 'mission=jp_04&seed=3&hard'）。opts.width（論理幅 1560 か 1280）。戻りは { page, errors }。
 * v0.7.0 S0（tex-ab）: opts.viewport（CSS px の { width, height }。VIEWPORTS の代わり。例 1560×720 dpr 2＝RENDER_SCALE 2）・opts.init（pageInit の後に入れる init script の関数）
 * v0.10.1 S1a: opts.raid（true なら Mission ではなく殴り込みの Raid と RaidHud ができるまで待つ。query は raid=<面> を含める）
 * v0.10.1 S1b: opts.title（true なら Title ができるまで待つ。query は &title か &raidopen を含める）
 * v0.11.0 S0: opts.locale（ブラウザの言語。既定 'ja-JP'）。opts.init は関数か、script の文字列（addInitScript にそのまま渡す）
 */
export async function openGame(browser, base, query, opts = {}) {
  const vp = opts.viewport ?? VIEWPORTS[opts.width ?? 1560];
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: opts.dpr ?? 1, hasTouch: true, isMobile: false, locale: opts.locale ?? 'ja-JP' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e && e.message ? e.message : e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  if (NO_AUDIO) await page.addInitScript(() => { delete window.AudioContext; delete window.webkitAudioContext; });
  await page.addInitScript(pageInit);
  await page.addInitScript(resultInit);
  if (!REAL_DATE) await page.addInitScript(fakeDate);
  if (opts.init) await page.addInitScript(opts.init);
  await page.goto(`${base}?debug&nosw${query ? `&${query}` : ''}`);
  await page.waitForFunction(() => window.__game && window.__game.isBooted, null, { timeout: 60000, polling: 50 }); // v0.13.13 から main は後から読まれる（src/boot.ts）。rAF は止めてある＝時間で見る
  // delta 0 のフレームで Boot → Mission（と Hud）まで（固定ステップは回らない）。opts.raid（v0.10.1 S1a）は Raid（と RaidHud）まで
  await page.evaluate((o) => {
    const ready = () => (o.title ? window.__hl.active('Title') : o.raid ? window.__hl.battle() && window.__hl.active('RaidHud') : window.__hl.world() && window.__hl.active('Hud'));
    for (let i = 0; i < 50 && !ready(); i++) window.__hl.frame(0);
    if (!ready()) throw new Error(o.title ? 'Title ができない' : o.raid ? 'Raid の戦闘ができない' : 'Mission の world ができない');
  }, { raid: opts.raid === true, title: opts.title === true });
  return { page, ctx, errors };
}

/** FNV-1a 32 ビット（フレームの写しの文字列の指紋） */
export function fnv(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h;
}

/** 環境変数の数（無ければ既定） */
export function envNum(k, d) {
  const v = process.env[k];
  return v === undefined || v === '' ? d : Number(v);
}

/** 並べて回す（同時に k 本まで） */
export async function pool(items, k, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(k, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  }));
  return out;
}
