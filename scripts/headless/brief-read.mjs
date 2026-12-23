// 出撃準備の画面（v0.13.5）を塊の名で読む口（brief-result ほか・en-sweep が使う）。前の画面は値の行が 1 つの列（x = 160）にあり折り返しも Phaser がしたので x で探したが、
// 今は字が左の列・右の柱・計器に分かれ、塊ごとに名（config/briefing-layout-config の BRF_NAMES。見出しは後ろに -label）が付いている。
// - briefBlocks（ページの中で走る＝外の物を使わない）: 字の本当の大きさ（Phaser の getTextMetrics と width。見積もりでない）から、墨の四角・塊ごとの文・違反を返す。
//   違反 = 塊が無い・まだ見えない（入りの動きの途中）・16 px 未満・画面の左右 20 px の内と下端 706 の外・字と字の重なり・左の列と計器の字が右の柱へ入る・ボタンの四角の外。
// - BRIEF_FRAMES: 開いてから入りの動きが終わるまでのフレームの数（1/60 秒ずつ。0 ms のフレームでは進まない）。
export const BRIEF_FRAMES = 100;

/** 塊の名（tests/briefing-view が config と同じかを見る）。notes（一言の行）と raid（空襲の夜）は無い夜がある */
export const BRIEF_BLOCKS = ['brief-head', 'brief-title', 'brief-goal', 'brief-success', 'brief-moon', 'brief-enemy', 'brief-hazards', 'brief-terms', 'brief-history'];
export const BRIEF_BLOCKS_SOME = ['brief-notes', 'brief-raid'];

/** ページの中: 今開いている Briefing を読む（o.need = なければ違反の塊・o.names = 読む塊の全部） */
export function briefBlocks(o) {
  const g = window.__game;
  const s = g.scene.getScene('Briefing');
  if (!s || !g.scene.isActive('Briefing')) return { active: false, bad: ['Briefing が開いていない'], blocks: {}, texts: [] };
  const W = g.scale.gameSize.width;
  const bad = [];
  const tag = (t) => JSON.stringify(t.text.slice(0, 40));
  const all = [];
  for (const t of s.children.list) {
    if (t.type !== 'Text' || !t.visible || t.text === '') continue;
    const m = t.style.getTextMetrics();
    const px = parseFloat(t.style.fontSize);
    const k = t.scaleX;
    const x0 = t.x - t.originX * t.width * k;
    const y0 = t.y - t.originY * t.height * t.scaleY;
    const p = t.padding;
    // 墨の四角: 左右は字の幅、上下は 1 行目の基線の 0.86 em 上から最後の行の基線の 0.1 em 下まで
    const r = {
      name: t.name, text: t.text, px: px * k, n: t.text.split('\n').length, alpha: t.alpha,
      left: x0 + p.left * k, right: x0 + (t.width - p.right) * k,
      top: y0 + (p.top + m.ascent - 0.86 * px) * t.scaleY, bottom: y0 + (t.height - p.bottom - m.descent + 0.1 * px) * t.scaleY,
    };
    all.push(r);
    if (r.alpha < 0.2) bad.push(`見えない（α ${r.alpha.toFixed(2)}）${tag(t)}`);
    if (r.px < 16 - 1e-6 && t.name !== '') bad.push(`16 px 未満 ${tag(t)}（${r.px.toFixed(1)}）`);
    if (r.left < 20 - 0.5 || r.right > W - 20 + 0.5 || r.bottom > 706.5 || r.top < 0) bad.push(`画面の端に近い ${tag(t)}（${r.left.toFixed(0)}〜${r.right.toFixed(0)}・下 ${r.bottom.toFixed(0)}）`);
    if (typeof t.style.wordWrapWidth === 'number' && t.style.wordWrapWidth > 0) bad.push(`Phaser の折り返し ${tag(t)}`);
  }
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i];
      const b = all[j];
      const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (w > 1 && h > 1) bad.push(`字が重なる ${tag(a)} × ${tag(b)}（${w.toFixed(1)} × ${h.toFixed(1)}）`);
    }
  }
  const buttons = s.children.list.filter((x) => x.type === 'Rectangle' && x.visible && x.input).map((b) => ({ x: b.x - b.originX * b.width, y: b.y - b.originY * b.height, w: b.width, h: b.height }));
  const inside = (r, b, e) => r.left >= b.x - e && r.right <= b.x + b.w + e && r.top >= b.y - e && r.bottom <= b.y + b.h + e;
  const touch = (r, b) => Math.min(r.right, b.x + b.w) - Math.max(r.left, b.x) > 1 && Math.min(r.bottom, b.y + b.h) - Math.max(r.top, b.y) > 1;
  for (const r of all) for (const b of buttons) if (touch(r, b) && !inside(r, b, 0.5)) bad.push(`ボタンの縁にかかる ${JSON.stringify(r.text.slice(0, 40))}`);
  // 右の柱（海図の上端から下）より左の字は、柱の 6 px 手前まで
  const go = s.go && s.go.rect;
  const railX = go ? go.x - go.originX * go.width : W;
  const chart = s.children.list.find((x) => x.type === 'Image' && x.texture.key === 'tex-brief-chart');
  const raid = s.options && s.options.length > 0; // 港内空襲の 2 択の夜は海図の所に警報の札
  const railTop = chart ? chart.y : 104;
  if (!go || !chart !== !!raid) bad.push('「出撃」か海図（2 択の夜は警報の札）が無い');
  if (raid && !all.some((r) => r.name === 'brief-raid')) bad.push('警報の見出しが無い');
  for (const r of all) if ((r.left + r.right) / 2 < railX && r.bottom > railTop && r.right > railX - 6) bad.push(`右の柱へ入る ${JSON.stringify(r.text.slice(0, 40))}（右端 ${r.right.toFixed(0)}・柱 ${railX.toFixed(0)}）`);
  const blocks = {};
  for (const n of o.names) {
    const mine = all.filter((r) => r.name === n);
    if (mine.length === 0) {
      if (o.need.includes(n)) bad.push(`塊が無い ${n}`);
      continue;
    }
    blocks[n] = {
      text: mine.map((r) => r.text).join('\n'), lines: mine.reduce((a, r) => a + r.n, 0), px: Math.min(...mine.map((r) => r.px)),
      top: Math.min(...mine.map((r) => r.top)), bottom: Math.max(...mine.map((r) => r.bottom)), right: Math.max(...mine.map((r) => r.right)),
    };
  }
  return { active: true, W, bad, blocks, texts: all };
}
/** briefBlocks に渡す物 */
export const BRIEF_READ = { need: BRIEF_BLOCKS, names: [...BRIEF_BLOCKS, ...BRIEF_BLOCKS_SOME] };

/** ページの中: 任務（または今の画面）を閉じて Briefing を開き、入りの動きが終わるまで進める（o = mission・seed・hard・historical・frames） */
export function openBriefing(o) {
  const g = window.__game;
  for (const k of ['Hud', 'Mission', 'Title', 'Result']) if (g.scene.isActive(k)) g.scene.stop(k);
  g.scene.start('Briefing', { missionId: o.mission, seed: o.seed, hard: o.hard, historical: o.historical === true });
  for (let i = 0; i < o.frames; i++) window.__hl.frame(1000 / 60);
}

/** Node の側: 開いて読む（openGame の page。c = mission・seed・hard・historical） */
export async function readBrief(page, c) {
  await page.evaluate(openBriefing, { ...c, frames: BRIEF_FRAMES });
  return page.evaluate(briefBlocks, BRIEF_READ);
}

/** 1 件の 1 行: 塊ごとの行の数と字の大きさ・史実の下端・違反（bad は呼ぶ側が足した物も込み） */
export function briefLine(tag, r, bad, errors) {
  const of = (n, ja) => (r.blocks[n] ? `${ja} ${r.blocks[n].lines} 行 ${r.blocks[n].px} px` : `${ja} なし`);
  const h = r.blocks['brief-history'];
  return `Briefing ${tag} ${of('brief-goal', '目的')}・${of('brief-success', '成功')}・${of('brief-enemy', '敵')}・${of('brief-notes', '一言')}・${of('brief-history', '史実')}（下端 ${h ? h.bottom.toFixed(1) : '-'}）${bad.length > 0 ? ` 違反 ${bad.join(' / ')}` : ''} | page errors ${errors}`;
}

/** 塊ごとの文を出す（TEXTS=1） */
export function briefTexts(r) {
  return Object.entries(r.blocks).map(([n, b]) => `    [${n.slice(6)} ${b.lines}] ${b.text.replace(/\n/g, '⏎')}`).join('\n');
}
