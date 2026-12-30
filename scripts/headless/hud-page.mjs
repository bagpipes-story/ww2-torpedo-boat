// 戦闘の画面（v0.13.20。ui/battle-hud。任務の Hud と殴り込みの RaidHud）を頁の中で読む口: 出ている字と「命令の板」と端の印の箱を論理 px で返し、置き方の決めに外れた物を並べる。
// hud-sweep.mjs（全部の任務と殴り込みを通しで回す網）・evac-hud.mjs・evac-haul.mjs（jp_03 の画面写し）が使う。寸法は src/config/hud-sea-config の KEEP・PIN・TOP_LINE と src/config/hud-card-config の写し
// （頁の中では読めない）＝tests/hud-page が照らし合わせる。
export const HUD_KEEP = { card: { x: 20, y: 12, h: 137 }, pause: { x: 56, y: 297, r: 100 }, dial: { x: 174, y: 546, r: 131 }, tubes: { dx: 88, y: 560, r: 84 }, gun: { dx: 232, y: 589, r: 54 }, column: { dx: 122, half: 50 }, lineRight: 146, minPx: 16 };

/** 頁の中で動く: 今の画面の読みと、外れた物 */
export function hudAudit(K) {
  const g = window.__game;
  const hl = window.__hl;
  const raid = hl.active('RaidHud');
  const s = g.scene.getScene(raid ? 'RaidHud' : 'Hud');
  if (!s || !s.hud || !hl.active(raid ? 'RaidHud' : 'Hud')) return null;
  const h = s.hud;
  const { plate, line } = h.sea;
  const W = plate.at.W;
  const bad = [];
  const r1 = (v) => Math.round(v * 10) / 10;
  const texts = s.children.list.filter((t) => t.type === 'Text' && t.visible && t.alpha > 0.05 && t.text !== '').map((t) => {
    const x0 = t.x - t.originX * t.displayWidth;
    const y0 = t.y - t.originY * t.displayHeight;
    return { text: t.text, px: r1(parseFloat(t.style.fontSize) * t.scaleX), x0: r1(x0), x1: r1(x0 + t.displayWidth), y0: r1(y0), y1: r1(y0 + t.displayHeight) };
  });
  for (const t of texts) {
    if (t.x0 < -4 || t.x1 > W + 4 || t.y0 < -8 || t.y1 > 724) bad.push(`画面の外の字「${t.text}」 ${t.x0}..${t.x1}`);
    if (t.px < K.minPx - 0.05) bad.push(`小さい字「${t.text}」 ${t.px} px`);
  }
  const cut = (a, b, m = 0) => a.x0 < b.x1 - m && a.x1 > b.x0 + m && a.y0 < b.y1 - m && a.y1 > b.y0 + m;
  const disc = (a, x, y, r) => Math.hypot(Math.max(0, a.x0 - x, x - a.x1), Math.max(0, a.y0 - y, y - a.y1)) < r;
  const top = h.pads.spots.length > 0 ? h.pads.spots[h.pads.spots.length - 1].y : 720;
  const card = { x0: K.card.x, x1: h.card.right, y0: K.card.y, y1: K.card.y + K.card.h };
  /** 押す物と札に掛かるか */
  const pads = (b) => (cut(b, card) ? '左上の札' : disc(b, K.pause.x, K.pause.y, K.pause.r) ? '一時停止のまわり' : disc(b, K.dial.x, K.dial.y, K.dial.r) ? '舵輪' : disc(b, W - K.tubes.dx, K.tubes.y, K.tubes.r) ? '魚雷' : disc(b, W - K.gun.dx, K.gun.y, K.gun.r) ? '機銃'
    : cut(b, { x0: W - K.column.dx, x1: W, y0: top - K.column.half, y1: 454 }) ? '技能' : '');
  const sea = g.registry.get('hudSeaView');
  let box = null;
  if (plate.shown && plate.act.visible) {
    box = { x0: r1(plate.midX - plate.halfW), x1: r1(plate.midX + plate.halfW), y0: r1(plate.midY - plate.halfH), y1: r1(plate.midY + plate.halfH), act: plate.act.text, why: plate.why.visible ? plate.why.text : '', red: plate.red };
    const p = pads(box);
    if (p) bad.push(`板「${box.act}」が${p}に掛かる`);
    if (sea && !sea.pano && Math.abs(sea.boatX - plate.midX) < plate.halfW && Math.abs(sea.boatY - plate.midY) < plate.halfH + 6) bad.push(`板「${box.act}」が自艇に掛かる`);
  }
  const say = line.shown ? { x0: r1(line.left), x1: r1(line.right), y0: line.text.y, y1: r1(line.bottom), text: line.full, px: line.px } : null;
  if (say && (say.x0 < h.card.right || say.x1 > W - K.lineRight + 1)) bad.push(`上の 1 行「${say.text}」が左右の限りの外 ${say.x0}..${say.x1}`);
  if (say && box && cut(say, box, 1)) bad.push(`上の 1 行と板が重なる「${say.text}」「${box.act}」`);
  // 端の印（置き場から 20 px より離れて滑っている間は数えない＝薄く描いている moveA）
  const marks = h.layer.under.filter((m) => m.isShown && m.moveA > 0.95 && m.a > 0.7).map((m) => {
    const k = m.size;
    const x = m.shownX;
    const y = m.shownY;
    const loud = m.isHome && h.host.goHome ? 1.28 : k;
    return { name: m.opts.labelPrefix, x0: r1(x - 25 * loud), x1: r1(x + 25 * loud), y0: r1(y - (m.over && m.showM ? 38 : 26) * loud), y1: r1(y + (!m.over && m.showM ? 38 : 25) * loud) };
  });
  marks.forEach((m, i) => {
    const p = pads(m);
    if (p) bad.push(`印「${m.name}」が${p}に掛かる`);
    if (box && cut(m, box, 2)) bad.push(`印「${m.name}」が板に掛かる`);
    if (say && cut(m, say, 2)) bad.push(`印「${m.name}」が上の 1 行に掛かる`);
    // 海の上の字（壕の名・4 名 …。core/sea-view の SEA_LABEL = 3）。全景の間と、画面いっぱいの広い字は除く（ui/marker-field と同じ）
    if (sea && !sea.pano) for (let n = 0; n < sea.n; n++) if (sea.kind[n] === 3 && sea.hw[n] < 180 && cut(m, { x0: sea.x[n] - sea.hw[n], x1: sea.x[n] + sea.hw[n], y0: sea.y[n] - sea.hh[n], y1: sea.y[n] + sea.hh[n] }, 4)) bad.push(`印「${m.name}」が海の上の字に掛かる`);
    for (let j = 0; j < i; j++) if (cut(m, marks[j], 1)) bad.push(`印「${marks[j].name}」と「${m.name}」が重なる`);
  });
  return { W, texts, plate: box, line: say, marks, bad };
}
