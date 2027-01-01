// 起動の瞬間の寸法のずれを真似て、四方の黒い枠が残らないかを見る（v0.13.20 IP2。ユーザーの言葉 2027-01-01「四方の黒い枠は出たり出なかったりしますね」）。
// iPhone のホーム画面のアプリ（852 × 393 pt・ノッチの余白 68）のつもりで、innerWidth・innerHeight・safe-area・screen・navigator.standalone を差し替え、起動からの秒ごとに違う値を返す。
// 実機の iOS の値そのものではない（起きうる並びの想定）。出す物: 落ち着いた後（12 秒）の上下・左右の黒い枠（pt）と、ページを読んだ回数。
// 3 枚ずつ開く（もっと多いと機械が重く、落ち着く前に測ってしまう）。約 1 分。ONLY=<名前の一部> で絞る。
// 実行: node scripts/headless/launch-frame.mjs <site> [memo の JSON]
import { chromium, serve } from './lib.mjs';

const OK = { iw: 852, ih: 393, t: 0, l: 68, r: 68 };
const PORT = { iw: 852, ih: 393, t: 68, l: 0, r: 0 };
const PORT59 = { iw: 852, ih: 393, t: 59, l: 0, r: 0 };
const ZERO = { iw: 852, ih: 393, t: 0, l: 0, r: 0 };
const TALL = { iw: 393, ih: 852, t: 68, l: 0, r: 0 };
const LOW = { iw: 852, ih: 325, t: 0, l: 68, r: 68 };
const NARROW = { iw: 793, ih: 393, t: 0, l: 0, r: 0 };
const ONE = { iw: 852, ih: 393, t: 0, l: 68, r: 0 };
/** [いつから（ms。起動から）, 値] の並び。resize の知らせは幅か高さが替わる時だけ出す（余白だけの時は出さない＝実機で一番困る形） */
const CASES = {
  '横で正しく起動': [[0, OK]],
  '縦で起動して 3 秒後に横': [[0, TALL], [3000, OK]],
  '縦の余白が 0.5 秒残る': [[0, PORT], [500, OK]],
  '縦の余白が 4 秒残る': [[0, PORT], [4000, OK]],
  '縦の余白（59）が 4 秒残る': [[0, PORT59], [4000, OK]],
  '縦の余白がずっと残る': [[0, PORT]],
  '余白が 0 のまま 4 秒': [[0, ZERO], [4000, OK]],
  '片側だけが 4 秒': [[0, ONE], [4000, OK]],
  '高さが 68 短いまま 4 秒': [[0, LOW], [4000, OK]],
  '幅が 59 短いまま 4 秒': [[0, NARROW], [4000, OK]],
  '縦 → 横で縦の余白が 3 秒残る': [[0, TALL], [1500, PORT], [4500, OK]],
};
const site = process.argv[2];
const memo = process.argv[3] ?? null;
const { base, close } = await serve(site);
const browser = await chromium.launch();
const list = Object.entries(CASES).filter(([n]) => !process.env.ONLY || n.includes(process.env.ONLY));
const rows = [];
let next = 0;
const run = async ([name, steps], i) => {
  const ctx = await browser.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 1, locale: 'ja-JP', hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(({ steps: st, memo: m }) => {
    const key = 'sim.launch';
    if (!sessionStorage.getItem(key)) {
      sessionStorage.setItem(key, String(Date.now()));
      if (m) localStorage.setItem('night-hunters.screen', m);
    }
    sessionStorage.setItem('sim.loads', String(Number(sessionStorage.getItem('sim.loads') ?? 0) + 1));
    const t0 = Number(sessionStorage.getItem(key));
    const now = () => st.reduce((a, s) => (Date.now() - t0 >= s[0] ? s[1] : a), st[0][1]);
    const get = (o, k, f) => Object.defineProperty(o, k, { configurable: true, get: f });
    get(window, 'innerWidth', () => now().iw);
    get(window, 'innerHeight', () => now().ih);
    get(Screen.prototype, 'width', () => 393);
    get(Screen.prototype, 'height', () => 852);
    get(Navigator.prototype, 'standalone', () => true);
    const real = window.getComputedStyle.bind(window);
    window.getComputedStyle = (el, p) => {
      if (!(el instanceof HTMLElement) || !/visibility:\s*hidden/.test(el.style.cssText) || el.parentElement !== document.documentElement) return real(el, p);
      const n = now();
      return { paddingTop: `${n.t}px`, paddingLeft: `${n.l}px`, paddingRight: `${n.r}px`, paddingBottom: '21px' };
    };
    let last = now();
    setInterval(() => {
      const n = now();
      if (n.iw !== last.iw || n.ih !== last.ih) window.dispatchEvent(new Event('resize'));
      if ((n.iw > n.ih) !== (last.iw > last.ih)) window.dispatchEvent(new Event('orientationchange'));
      last = n;
    }, 20);
  }, { steps, memo });
  await page.goto(`${base}?nosw`);
  await page.waitForTimeout(12000);
  const r = await page.evaluate(() => {
    const c = document.querySelector('#game canvas')?.getBoundingClientRect();
    return c ? { top: c.top, bottom: 393 - c.bottom, left: c.left, right: 852 - c.right, loads: sessionStorage.getItem('sim.loads'), memo: localStorage.getItem('night-hunters.screen') } : null;
  });
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/${String(i).padStart(2, '0')}.png` });
  await ctx.close();
  rows[i] = { name, r, errors };
};
await Promise.all([0, 1, 2].map(async () => {
  while (next < list.length) {
    const i = next++;
    await run(list[i], i);
  }
}));
let bad = 0;
for (const { name, r, errors } of rows) {
  const f = (v) => v.toFixed(1);
  const ng = !r || errors.length > 0 || Math.max(r.top, r.bottom) > 7 || Math.max(r.left, r.right) > 14;
  if (ng) bad++;
  console.log(ng ? 'NG' : 'ok', name, r ? `上 ${f(r.top)} 下 ${f(r.bottom)} 左 ${f(r.left)} 右 ${f(r.right)} 読み ${r.loads} 回 ${r.memo ?? '覚えなし'}` : '絵なし', errors.join(' / '));
}
console.log('bad', bad);
await browser.close();
close();
