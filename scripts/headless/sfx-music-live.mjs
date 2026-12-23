// 曲が本当に鳴る所の確かめ（v0.7.2 S1。spec-v0720 §8.2「sfx-music-live」）。sfx-live と同じく requestAnimationFrame を止めず、実時間で回す（再生の context は実時間でしか進まない）。
// ゲームは import しない（開発の道具だけ）。?debug の時だけ systems/sfx-boot が公開する window.__sfx（エンジン）の stats().music と、master につないだ AnalyserNode の波形の頂を読む。
// ページの中で曲の音源（繰り返す・長い buffer＝効果音のループは 4 秒まで）の start・stop を数え、stop の予約がまだ先の物も「鳴っている」に数える（どの時点も ≤ 6 が門）。
// 流れ（FLOW）:
//   title（既定）: ?debug&title で Title → 曲の標本ができるのを待つ →（既定の状態は）本物のタップで context を起こす（何も無い所）→ 曲の音源 1・単発の無い窓の頂 > 0 →
//     「曲: オン」を押す（曲: オフ）→ 0 → もう一度（曲: オン）→ 1 → us_02 の行 → Briefing（作り直さない・始め直さない）→「出撃」→ Mission（S1 は曲なし＝0）→
//     一時停止（窓の頂 ≈ 0。一時停止の「曲」ボタンで題が変わる・曲は 0 のまま）→ 再開 → 帰投で Result（鐘の後 2.2 秒で 1。始まった時刻を測る）→「もう一度」→ Briefing →「出撃」→
//     帰投 → Result を 3 回 → Mission で一時停止 →「任務をやめる」→ Title で 1。
//   v0.7.2 S2: ゲームの列は既定のタイトルの曲と任務の家族 3 層（Title・Briefing の間に作り終える＝4 本を待ってから進む）。Mission は家族の 3 層（同じ when）・もう一度の任務も 3 層で
//     作り直さない・一時停止で頂 ≈ 0・Result の鐘の後に 1。
//   notap: 既定の状態でタップを 1 つもしない（context は suspended のまま）: 曲の標本はできるが、音源 0・書き込み 0・波形は無音（止まっている context に積まない）。
//   v0.7.2 S3（命中スロー）: 1 回目の帰投の直前と「任務をやめる」の直前に、世界の slowMoLeftS へ data の秒を入れて（命中の代わり）0.3 秒の後に終える＝スローの途中で任務が終わる。
//     Result・Title でエンジンの stats().slow が素通し（形 null・濾波器の Hz 20000・曲の rate 1）で、Result の曲の 2 kHz より上の強さ（鐘の後の 1.2 秒）が、スローの無い 2〜4 回目の
//     中央値の ±1.5 dB（こもっていない）。
// 音の状態（lib.mjs の環境変数）: 既定・AUDIO=1（autoplay を許す＝最初から running）・NOAUDIO=1（AudioContext なし＝エンジンが無い。同じ流れがページのエラー 0 で回ることだけ見る）。
// 門（✓/✗ を出し、✗ があれば終了コード 1）。数は回すたびに少し揺れる（実時間）。
// 実行: SITE=<site> [FLOW=title|notap] [W=1560] [ROW=<任務の行の題>] [AUDIO=1|NOAUDIO=1] [OUT=<json>] node scripts/headless/sfx-music-live.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { VIEWPORTS, chromium, envNum, serve } from './lib.mjs';

if (!process.env.SITE) throw new Error('SITE=<site> が要る');
const FLOW = process.env.FLOW ?? 'title';
const ROW = process.env.ROW ?? '東京急行を迎え撃て';
const NO_AUDIO = process.env.NOAUDIO === '1';
const AUDIO = process.env.AUDIO === '1';
const LIVE_MAX = 6;
/** v0.7.2 S2: ゲームの列の曲の数（既定のタイトルの曲 1 ＋ 任務の家族 3）と常駐の上限（config/sfx-music-config の MUSIC_MAX_RESIDENT_SAMPLES） */
const GAME_SONGS = 4;
const RESIDENT_MAX = 1_800_000;
/** v0.7.2 S3: 命中スローの秒（世界と同じ data）と、ベッドの濾波器の素通しの Hz（config/sfx-music-config の SFX_SLOW_SHAPE.idleHz の写し） */
const SLOW_S = JSON.parse(readFileSync(new URL('../../data/hit_rate_model.json', import.meta.url), 'utf8')).feel.hit_slowmo_seconds;
const IDLE_HZ = 20000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** ページの中（init script）: 曲の音源の start・stop を数える（stop の予約の時刻も覚えて「鳴っている」を数える） */
function countMusic() {
  const P = window.AudioBufferSourceNode && window.AudioBufferSourceNode.prototype;
  if (!P) return;
  const c = (window.__musicSrc = { started: 0, stopped: 0, maxAlive: 0, maxUnstopped: 0, starts: [] });
  const all = [];
  const isMusic = (s) => s.loop && s.buffer && s.buffer.length > 100000;
  c.alive = () => { const now = all.length ? all[0].context.currentTime : 0; return all.filter((s) => s.__stopAt === undefined || s.__stopAt > now).length; };
  const start = P.start, stop = P.stop;
  P.start = function (...a) {
    if (isMusic(this)) {
      c.started++;
      all.push(this);
      c.starts.push({ when: a[0] ?? 0, now: this.context.currentTime, len: this.buffer.length });
      c.maxUnstopped = Math.max(c.maxUnstopped, c.started - c.stopped);
      c.maxAlive = Math.max(c.maxAlive, c.alive());
    }
    return start.apply(this, a);
  };
  P.stop = function (...a) {
    if (isMusic(this)) { c.stopped++; this.__stopAt = a[0] ?? 0; }
    return stop.apply(this, a);
  };
}

/** ページの中: 波形の頂（master → AnalyserNode。50 ms ごとに 8192 標本の窓の頂。win は測り直せる窓の頂）。context が無ければ何もしない */
function startMeter() {
  const sfx = window.__sfx;
  const s = window.__game.sound;
  const m = { peak: 0, win: 0, polls: 0, hi: 0, hiN: 0 };
  window.__meter = m;
  if (!sfx || !('context' in s) || !s.context) return false;
  const an = s.context.createAnalyser();
  an.fftSize = 8192;
  an.smoothingTimeConstant = 0;
  sfx.master.connect(an);
  const buf = new Float32Array(an.fftSize);
  const fb = new Float32Array(an.frequencyBinCount);
  const k0 = Math.ceil(2000 / (s.context.sampleRate / an.fftSize)); // S3: 2 kHz より上の帯
  setInterval(() => {
    an.getFloatTimeDomainData(buf);
    let p = 0;
    for (let i = 0; i < buf.length; i++) { const v = Math.abs(buf[i]); if (v > p) p = v; }
    if (p > m.peak) m.peak = p;
    if (p > m.win) m.win = p;
    an.getFloatFrequencyData(fb);
    for (let i = k0; i < fb.length; i++) m.hi += 10 ** (fb[i] / 10);
    m.hiN++;
    m.polls++;
    const c = window.__musicSrc;
    if (c) c.maxAlive = Math.max(c.maxAlive, c.alive());
  }, 50);
  return true;
}

/** ページの中: 今の状態（context・曲の数・ページの数え・シーン） */
function readState() {
  const g = window.__game;
  const s = g.sound;
  const sfx = window.__sfx;
  const c = window.__musicSrc ?? null;
  return {
    ctx: 'context' in s && s.context ? { state: s.context.state, t: s.context.currentTime } : null,
    music: sfx ? sfx.stats().music : null,
    slow: sfx ? sfx.stats().slow : null,
    page: c ? { started: c.started, stopped: c.stopped, unstopped: c.started - c.stopped, alive: c.alive(), maxAlive: c.maxAlive, maxUnstopped: c.maxUnstopped, lastStart: c.starts[c.starts.length - 1] ?? null } : null,
    scenes: ['Title', 'Briefing', 'Mission', 'Hud', 'Result', 'Pause', 'MusicLab'].filter((k) => g.scene.isActive(k)),
  };
}

/** ページの中: scene のボタン（題の文で探す）の中心の CSS px（sfx-live と同じ） */
function buttonCenter(o) {
  const g = window.__game;
  const sc = g.scene.getScene(o.scene);
  const t = sc.children.list.find((x) => x.type === 'Text' && x.text.startsWith(o.text));
  if (!t) return null;
  const b = t.getBounds();
  const r = g.canvas.getBoundingClientRect();
  const k = r.width / (g.scale.gameSize.width / sc.cameras.main.zoom);
  return { x: r.left + b.centerX * k, y: r.top + b.centerY * k };
}

const sv = await serve(process.env.SITE);
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: VIEWPORTS[envNum('W', 1560)], deviceScaleFactor: 1, hasTouch: true, isMobile: false });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e && e.message ? e.message : e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
if (NO_AUDIO) await page.addInitScript(() => { delete window.AudioContext; delete window.webkitAudioContext; });
else await page.addInitScript(countMusic);
const rows = [];
const note = async (name) => { const st = await page.evaluate(readState); rows.push({ name, ...st }); return st; };
const tap = async (scene, text) => {
  const c = await page.evaluate(buttonCenter, { scene, text });
  if (!c) throw new Error(`${scene} に「${text}」のボタンが無い`);
  await page.touchscreen.tap(c.x, c.y);
};
const windowPeak = async (ms) => { await page.evaluate(() => { if (window.__meter) window.__meter.win = 0; }); await sleep(ms); return page.evaluate(() => (window.__meter ? window.__meter.win : 0)); };
/** S3: ms の間の 2 kHz より上の強さの平均（dB） */
const windowHi = async (ms) => { await page.evaluate(() => { if (window.__meter) { window.__meter.hi = 0; window.__meter.hiN = 0; } }); await sleep(ms); return page.evaluate(() => (window.__meter && window.__meter.hiN ? 10 * Math.log10(window.__meter.hi / window.__meter.hiN + 1e-30) : NaN)); };
/** S3: 命中の代わりに世界の残り秒を入れ、0.3 秒の後のエンジンの命中スローの数（エンジンが無ければ null） */
const slowNow = async () => { await page.evaluate((v) => { window.__game.scene.getScene('Mission').world.slowMoLeftS = v; }, SLOW_S); await sleep(300); return page.evaluate(() => (window.__sfx ? window.__sfx.stats().slow : null)); };
/** 出撃準備の「出撃」が押せるようになるまで（作りの重いコマの間は 300 ms の時計が遅れる） */
const armedGo = () => page.waitForFunction(() => window.__game.scene.getScene('Briefing').go?.armed === true, null, { timeout: 30000 });
const waitScene = (k) => page.waitForFunction((key) => window.__game.scene.isActive(key), k, { timeout: 15000 });
/** 曲の標本ができるまで（エンジンが無ければすぐ。S2: ゲームの列の 4 本ができて作業用の配列を捨てた＝列が空になった次のフレーム） */
const waitBuilt = () => page.waitForFunction((n) => { const s = window.__sfx; if (!s) return true; const m = s.stats().music; return m.buffers >= n && !m.work; }, GAME_SONGS, { timeout: 60000 });
const res = {};

await page.goto(`${sv.base}?debug&title&nosw&noraid&seed=1`);
await waitScene('Title');
await page.evaluate(startMeter);
// 遅らせの頼み（Result の鐘の後）の再生の時計を覚える（鐘を鳴らしたのと同じフレーム＝遅らせの数え始め）
await page.evaluate(() => {
  const sfx = window.__sfx;
  if (!sfx) return;
  const m = sfx.music, orig = m.request.bind(m);
  m.request = (c, d = 0) => { if (d > 0) window.__delayedAt = window.__game.sound.context.currentTime; return orig(c, d); };
});
await waitBuilt();
res.built = await note('Title（曲の標本ができた）');
if (FLOW === 'notap') {
  await sleep(3000);
  res.notap = await note('Title（タップなし 3 秒）');
  res.notapPeak = await windowPeak(1000);
} else {
  if (!AUDIO && !NO_AUDIO) {
    const c = await page.evaluate(() => { const r = window.__game.canvas.getBoundingClientRect(); return { x: r.left + r.width * 0.25, y: r.top + r.height * 0.08 }; });
    await page.touchscreen.tap(c.x, c.y); // 何も無い所（ロゴの左上）: context を起こすだけ
  }
  await sleep(2600); // 10 Hz の決め＋最初の音の 2 秒
  res.title = await note('Title（曲）');
  res.titlePeak = await windowPeak(1000);
  await tap('Title', '曲: オン');
  await sleep(700);
  res.off = await note('Title（曲: オフ）');
  res.offPeak = await windowPeak(600);
  await tap('Title', '曲: オフ');
  await sleep(600);
  res.on = await note('Title（曲: オン）');
  await tap('Title', ROW); // v0.13.3: 1 回目は選ぶ・選んでいる札をもう一度で出撃準備
  await new Promise((r) => setTimeout(r, 400));
  if (await page.evaluate(() => window.__game.scene.isActive('Title'))) await tap('Title', '出撃準備');
  await waitScene('Briefing');
  await sleep(1200);
  res.brief = await note('Briefing');
  await armedGo(); // 押せるまで（v0.13.5）
  await tap('Briefing', '出撃');
  await page.waitForFunction(() => { const g = window.__game; const m = g.scene.getScene('Mission'); return g.scene.isActive('Mission') && m.world && g.scene.isActive('Hud'); }, null, { timeout: 15000 });
  await sleep(2500); // メニューは 1.2 秒で消える
  res.mission = await note('Mission（任務の家族 3 層）');
  await page.evaluate(() => window.__game.scene.getScene('Hud').pause.open());
  await waitScene('Pause');
  await sleep(900);
  res.pausePeak = await windowPeak(600);
  await tap('Pause', '曲: オン');
  await sleep(300);
  res.pauseTitle = await page.evaluate(() => window.__game.scene.getScene('Pause').children.list.some((x) => x.type === 'Text' && x.text === '曲: オフ'));
  await tap('Pause', '曲: オフ');
  await sleep(300);
  res.pause = await note('一時停止（「曲」を 1 往復）');
  await tap('Pause', '再開');
  await page.waitForFunction(() => !window.__game.scene.isActive('Pause'), null, { timeout: 5000 });
  res.results = [];
  for (let i = 0; i < 4; i++) {
    if (i > 0) {
      await tap('Result', 'もう一度');
      await waitScene('Briefing');
      await sleep(900);
      await armedGo(); // 押せるまで（v0.13.5）
      await tap('Briefing', '出撃');
      await page.waitForFunction(() => { const g = window.__game; const m = g.scene.getScene('Mission'); return g.scene.isActive('Mission') && m.world; }, null, { timeout: 15000 });
      await sleep(2000);
      res.again = [...(res.again ?? []), await note(`もう一度 ${i} の Mission`)];
    }
    const slow = i === 0 ? await slowNow() : null; // S3: 1 回目はスローの途中で終える
    await page.evaluate(() => window.__game.scene.getScene('Mission').endMission('returned'));
    await waitScene('Result');
    await sleep(1500);
    const early = await page.evaluate(readState);
    await sleep(1600);
    const st = await note(`Result ${i + 1}（鐘の後）`);
    const ls = st.page && st.page.lastStart;
    const t0 = await page.evaluate(() => window.__delayedAt ?? null);
    const hi = await windowHi(1200);
    res.results.push({ early: early.music ? early.music.sources : null, sources: st.music ? st.music.sources : null, delay: ls && t0 !== null ? ls.when - t0 : null, slow, after: st.slow, hi });
  }
  await tap('Result', 'もう一度');
  await waitScene('Briefing');
  await sleep(900);
  await armedGo(); // 押せるまで（v0.13.5）
  await tap('Briefing', '出撃');
  await page.waitForFunction(() => { const g = window.__game; const m = g.scene.getScene('Mission'); return g.scene.isActive('Mission') && m.world && g.scene.isActive('Hud'); }, null, { timeout: 15000 });
  await sleep(1500);
  res.quitSlow = await slowNow(); // S3: スローの途中で一時停止 → 任務をやめる
  await page.evaluate(() => window.__game.scene.getScene('Hud').pause.open());
  await waitScene('Pause');
  await sleep(400);
  await page.evaluate(() => window.__game.scene.getScene('Pause').leave(true)); // 「任務をやめる」の長押しの後と同じ口
  await waitScene('Title');
  await sleep(2800);
  res.quit = await note('任務をやめる → Title');
}
const last = await note('終わり');
await ctx.close();
await browser.close();
await sv.close();

let bad = 0;
const check = (ok, text) => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${text}`); };
const label = `${AUDIO ? 'AUDIO=1' : NO_AUDIO ? 'NOAUDIO=1' : '既定'} FLOW=${FLOW}`;
for (const r of rows) {
  const m = r.music;
  console.log(`  ${r.name}: ${r.scenes.join('+')} ・ context ${r.ctx ? `${r.ctx.state} t ${r.ctx.t.toFixed(2)}` : 'なし'}${m ? ` ・ 曲 場面 ${m.want}/${m.ctx} 鍵 ${m.key ?? '-'} 音源 ${m.sources} 作った ${m.starts} 止めた ${m.stops} 書いた ${m.writes} 標本 ${m.buffers}（常駐 ${m.resident}）作った曲 ${m.builds} 作る ${m.buildCalls} 回（中央値 ${m.buildMsMedian.toFixed(2)}・95% ${m.buildMsP95.toFixed(2)}・最大 ${m.buildMsMax.toFixed(2)} ms）作業用 ${m.work}` : ' ・ エンジンなし'}${r.page ? ` ・ ページの数え ${r.page.started}−${r.page.stopped}（鳴っている ${r.page.alive}・最大 ${r.page.maxAlive}）` : ''}`);
}
check(errors.length === 0, `${label}: ページのエラー 0${errors.length ? `（${errors.length} 件: ${errors[0]}）` : ''}`);
if (NO_AUDIO) {
  check(last.music === null && last.ctx === null, `${label}: エンジンなし（同じ流れが回る）`);
} else {
  const p = last.page;
  check(p.maxAlive <= LIVE_MAX && p.maxUnstopped <= LIVE_MAX, `${label}: 曲の音源はどの時点も ≤ ${LIVE_MAX}（鳴っている最大 ${p.maxAlive}・stop 前の最大 ${p.maxUnstopped}）`);
  check(res.built.music.buffers === GAME_SONGS && res.built.music.builds === GAME_SONGS && res.built.music.resident <= RESIDENT_MAX && !res.built.music.work, `${label}: ゲームの列は既定のタイトルの曲と任務の家族の ${GAME_SONGS} 本を Title で作り終える（標本 ${res.built.music.buffers}・常駐 ${res.built.music.resident} ≤ ${RESIDENT_MAX}・作業用の配列 ${res.built.music.work}）`);
  if (FLOW === 'notap') {
    const m = res.notap.music;
    check(res.notap.ctx.state === 'suspended', `${label}: context は止まったまま（${res.notap.ctx.state}）`);
    check(m.sources === 0 && m.starts === 0 && m.writes === 0 && p.started === 0, `${label}: 音源 0・書き込み 0（${m.starts}・${m.writes}・ページ ${p.started}）＝止まっている context に積まない`);
    check(res.notapPeak === 0, `${label}: 波形は無音（頂 ${res.notapPeak}）`);
  } else {
    check(res.title.ctx.state === 'running' && res.title.music.sources === 1 && res.title.page.unstopped === 1, `${label}: Title で曲の音源 1（${res.title.music.key}・context ${res.title.ctx.state}・ページ ${res.title.page.unstopped}）`);
    check(res.titlePeak > 0.005 && res.titlePeak < 1, `${label}: 単発の無い窓の頂 > 0（${res.titlePeak.toFixed(4)}）`);
    check(res.off.music.sources === 0 && res.off.page.unstopped === 0 && !res.off.music.enabled, `${label}: 「曲: オフ」で 0（${res.off.music.sources}・窓の頂 ${res.offPeak.toFixed(4)}）`);
    check(res.on.music.sources === 1 && res.on.music.enabled, `${label}: 「曲: オン」で 1（頭から: 作った ${res.on.music.starts}）`);
    check(res.brief.music.sources === 1 && res.brief.music.starts === res.on.music.starts && res.brief.music.builds === GAME_SONGS, `${label}: Briefing は作り直さない・始め直さない（作った ${res.brief.music.starts}・曲 ${res.brief.music.builds}）`);
    check(res.mission.music.sources === 3 && res.mission.music.key === 'mission_l0' && res.mission.page.alive === 3 && res.mission.page.lastStart && res.mission.page.unstopped === 3, `${label}: Mission は任務の家族の 3 層（${res.mission.music.key}・鳴っている ${res.mission.page.alive}・段 ${res.mission.music.mood}）`);
    check((res.again ?? []).every((r) => r.music.sources === 3 && r.page.unstopped === 3), `${label}: もう一度の任務も 3 層（${(res.again ?? []).map((r) => r.music.sources).join('・')}）`);
    check(res.pausePeak < 0.002 && res.pauseTitle && res.pause.music.sources === 3 && res.pause.music.paused, `${label}: 一時停止で頂 ≈ 0（${res.pausePeak.toFixed(5)}）・「曲」ボタンで題が変わる（${res.pauseTitle}）・任務の曲は束が 0 のまま 3 層（${res.pause.music.sources}・一時停止 ${res.pause.music.paused}）`);
    res.results.forEach((r, i) => check(r.early === 0 && r.sources === 1 && r.delay !== null && r.delay >= 2.2 && r.delay < 2.5, `${label}: Result ${i + 1} 回目: 1.5 秒は 0・鐘の後 ${r.delay === null ? '-' : r.delay.toFixed(2)} 秒で 1（帰投 2.2 秒＋始めの 0.05 秒＋10 Hz）`));
    check(res.quit.music.sources === 1 && res.quit.scenes.includes('Title') && !res.quit.music.paused, `${label}: 一時停止 → 任務をやめる → Title で 1（一時停止は解けている）`);
    check(last.music.builds === GAME_SONGS && !last.music.work && last.music.resident === res.built.music.resident, `${label}: 最後まで曲は作り直さない（作った曲 ${last.music.builds}・作業用の配列 ${last.music.work}・常駐 ${last.music.resident}）`);
    // S3: スローの途中で終えた任務の後の Result・Title の曲はこもらない
    const idle = (x) => x && !x.on && x.shown === null && x.filterHz === IDLE_HZ && x.musicRate === 1;
    const r0 = res.results[0], his = res.results.slice(1).map((r) => r.hi).sort((a, b) => a - b), hiMed = his[his.length >> 1];
    check(r0.slow && r0.slow.on && r0.slow.shown !== null && idle(r0.after) && Math.abs(r0.hi - hiMed) <= 1.5, `${label}: スローの途中（形 ${r0.slow ? r0.slow.shown : '-'}・${r0.slow ? r0.slow.filterHz : '-'} Hz）で終えた Result の曲はこもらない（素通し ${idle(r0.after)}・2 kHz より上 ${r0.hi.toFixed(1)} dB／スローの無い回の中央値 ${hiMed.toFixed(1)} dB・門 ±1.5）`);
    check(res.quitSlow && res.quitSlow.on && idle(res.quit.slow), `${label}: スローの途中に一時停止 → 任務をやめる → Title の曲もこもらない（素通し ${idle(res.quit.slow)}）`);
  }
}
if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify({ label, errors, rows, res }, null, 1));
console.log(`sfx-music-live ${label} ${bad === 0 ? 'OK' : `NG ${bad}`}`);
process.exitCode = bad === 0 ? 0 : 1;
