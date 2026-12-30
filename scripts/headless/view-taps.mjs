// 一時停止のまわりの丸（v0.13.18: 拡大・静音・倍速・全景）を本当の押しで確かめる: node scripts/headless/view-taps.mjs <dist> [画面写しの置き場]
// 押せば入り切り・拡大と全景はどちらか 1 つ・拡大と倍速は押せば 2 倍、長押しで 3 倍（離しても切れない・次の押しで切れる）・丸と丸の間は一番近い丸が 1 つだけ受ける・全景で一時停止して再開しても同じ・?nopack は錠と知らせ。
import { chromium, openGame, serve, FRAME_MS } from './lib.mjs';
const [,, dir, out] = process.argv;
const sv = await serve(dir);
const br = await chromium.launch();
const bad = [];
const SPOT = { zoom: [56, 225], silent: [118.4, 261], fast: [118.4, 333], pano: [56, 369], pause: [56, 297], edge: [140, 290], zoomEdge: [40, 192] };
async function run(q, raid, f) {
  const { page, errors } = await openGame(br, sv.base, q, { raid, viewport: { width: 852, height: 393 }, dpr: 1 });
  page.setDefaultTimeout(0);
  const W = await page.evaluate(() => { const c = document.querySelector('canvas').getBoundingClientRect(); return [c.left, c.top, c.width, c.height]; });
  const k = W[3] / 720;
  const frames = (n, every = 0) => page.evaluate(({ n, fm, every }) => { for (let i = 0; i < n; i++) { window.__hl.frame(fm); if (every && i % every === 0) window.__hl.render(); } window.__hl.render(); }, { n, fm: FRAME_MS, every });
  const on = (f, arg) => page.evaluate(({ raid, f, arg }) => { const hl = window.__hl; const m = raid ? hl.raid() : hl.mission(); return new Function('m', 'i', 'arg', `return ${f}`)(m, m.registry.get('inputState'), arg); }, { raid, f, arg });
  const cam = () => on('[m.cameras.main.midPoint.x, m.cameras.main.midPoint.y, m.view.zoom]');
  const view = () => on('m.view.view.mode');
  const resume = () => on("m.scene.manager.getScene('Pause').leave(false)");
  const pinch = async (z) => { await on('(i.zoomRequest = Math.min(m.view.zoomMax, Math.max(m.view.zoomMin, arg)), 0)', z); await frames(2); };
  const down = async (id) => { const [x, y] = SPOT[id]; await page.mouse.move(W[0] + x * k, W[1] + y * k); await page.mouse.down(); await frames(2); };
  const up = async () => { await page.mouse.up(); await frames(2); };
  const tap = async (id) => { await down(id); await frames(4); await up(); };
  const hold = async (id) => { await down(id); await frames(40); const s = await state(); await up(); return s; };
  const state = () => page.evaluate((raid) => {
    const hl = window.__hl; const m = raid ? hl.raid() : hl.mission(); const i = m.registry.get('inputState');
    return { zoom: i.zoomOn, zlong: i.zoomLong, silent: i.silentOn, fast: i.fastOn, long: i.fastLong, pano: i.panoOn, cam: +m.view.zoom.toFixed(3), active: m.scene.isActive() };
  }, raid);
  const is = async (name, want, got) => { const s = got ?? (await state()); for (const [key, v] of Object.entries(want)) if (s[key] !== v) bad.push(`${q} ${name}: ${key}=${s[key]}（期待 ${v}）`); };
  await frames(60);
  await f({ page, frames, down, up, tap, hold, state, is, cam, view, resume, pinch });
  if (errors.length) bad.push(`${q}: ${errors[0]}`);
  await page.close();
}
const shot = (page, n) => (out ? page.screenshot({ path: `${out}/${n}.png` }) : undefined);
const basics = async ({ frames, down, up, tap, hold, state, is, cam, resume, pinch, view }) => {
  await tap('zoom'); await is('拡大', { zoom: true, pano: false });
  await frames(120); await is('2 倍に寄る', { cam: 1.5, zlong: false });
  await is('長押しの間に 3 倍に', { zoom: true, zlong: true }, await hold('zoom')); await frames(120); await is('離しても 3 倍に寄ったまま', { zoom: true, zlong: true, cam: 2.25 });
  await tap('zoom'); await is('押すと拡大が切れる', { zoom: false, zlong: false }); await hold('zoom'); await is('切れた所から 3 倍', { zoom: true, zlong: true }); await tap('zoom');
  await tap('edge'); await is('丸の間は近い方だけ', { zoom: false, silent: true, fast: false, pano: false, active: true }); await tap('edge');
  await tap('zoomEdge'); await is('丸の外側も', { zoom: true, zlong: false });
  await tap('pano'); await is('全景は拡大を切る', { zoom: false, pano: true });
  await tap('zoom'); await is('拡大は全景を切る', { zoom: true, pano: false });
  await tap('zoom'); await is('拡大を切る', { zoom: false, pano: false });
  await tap('silent'); await is('静音', { silent: true }); await tap('silent');
  await tap('fast'); await is('2 倍', { fast: true, long: false });
  await is('長押しの間に 3 倍', { fast: true, long: true }, await hold('fast')); await is('離しても 3 倍', { fast: true, long: true });
  await tap('fast'); await is('押すと切れる', { fast: false, long: false });
  await hold('fast'); await is('切れた所からの長押し', { fast: true, long: true }); await tap('fast');
  await down('pano'); await frames(3); await up(); await frames(110, 1); await is('全景', { pano: true }); // 追いのカメラは描くたびに寄る＝毎コマ描いて落ち着くまで
  await tap('pause'); await frames(5); await is('全景のまま止まる', { pano: true, active: false });
  // 再開しても全景のまま（カメラも同じ所）・ピンチ: 全景は開けば、拡大は縮めれば抜ける・見張りは拡大の間も引く・切れば端の印はふだんの見方に戻る
  const before = await cam(); await resume(); await frames(30); await is('再開しても全景', { pano: true, active: true });
  const after = await cam(); if (Math.hypot(after[0] - before[0], after[1] - before[1]) > 60 || Math.abs(after[2] - before[2]) > 0.01) bad.push(`再開でカメラが動いた ${before} → ${after}`);
  await pinch(0); await is('全景で縮めても全景', { pano: true }); await pinch(0.9); await is('全景で開けば抜ける', { pano: false });
  await tap('zoom'); await pinch(9); await is('拡大で開いても拡大', { zoom: true }); await pinch(0.9); await is('拡大で縮めれば抜ける', { zoom: false });
  await frames(150, 1); const v = await view(); if (v !== 0) bad.push(`端の印の見方が戻らない ${v}`);
};
await Promise.all([
  run('mission=us_01&seed=2', false, basics),
  run('raid=1&seed=2', true, basics),
  run('mission=us_01&seed=2&nopack', false, async ({ page, frames, tap, hold, is }) => {
    await tap('pano'); await is('錠: 全景', { pano: false }); await frames(5); await shot(page, 'nopack');
    await is('錠: 3 倍', { fast: false, long: false }, await hold('fast')); await is('錠: 離しても', { fast: false }); await shot(page, 'nopack-fast');
    await tap('fast'); await is('錠でも 2 倍', { fast: true, long: false });
    await tap('zoom'); await is('錠でも拡大', { zoom: true }); await hold('zoom'); await is('錠でも 3 倍の拡大', { zoom: true, zlong: true });
  }),
]);
await br.close(); await sv.close();
console.log(bad.length ? `NG\n${bad.join('\n')}` : 'OK');
process.exit(bad.length ? 1 : 0);
