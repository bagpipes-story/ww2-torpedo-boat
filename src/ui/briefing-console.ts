// 出撃準備の計器（v0.13.5。画面の下）: 琥珀の線・月と 3 本の距離の棒（海図の輪と同じ色と数。入りで一緒に伸びる）・時計・燃料・魚雷・一言の行・史実。置き場は ui/briefing-layout-console。
import { briefImage } from '../assets/briefing-art';
import { paintGlyph, paintMoon, paintTorpedo, type BriefGlyph } from '../assets/briefing-glyphs';
import { paintBarFill, paintHairline } from '../assets/briefing-scrim';
import {
  BRF_AMBER, BRF_BAR_H, BRF_BAR_NUM_W, BRF_BAR_PX, BRF_BAR_STEP, BRF_BAR_TOP, BRF_DEPTH_SCRIM, BRF_ENTRY, BRF_FIG_LABEL_PX, BRF_FIG_NOTE_DY, BRF_FIG_NOTE_PX, BRF_FIG_NUM_PX, BRF_FIG_UNIT_PX, BRF_GROW_AT, BRF_GROW_MS, BRF_HOME,
  BRF_LABEL_PX, BRF_MIN_PX, BRF_NAMES, BRF_NOTE_ICON_W, BRF_RADAR, BRF_SOFT, BRF_TEXT, BRF_TORP_DY, BRF_TORP_STEP_X, BRF_TORP_STEP_Y, BRF_TORP_W, BRF_WARN, BRF_WHITE, BRF_X, type EntrySpec,
} from '../config/briefing-layout-config';
import { DEPTH } from '../config/game-config';
import { easeOutCubic } from './briefing-entry';
import { torpedoesPerRow } from './briefing-layout-console';
import { stageBlock, type BriefStage } from './briefing-stage';
import { briefFit, briefLines, briefText, cssColor, textRight } from './briefing-text';
import { bareGroup, noteKindOf, type BriefFigure, type BriefNoteKind, type RangeKind } from './briefing-typeset';
import { wrapLines } from './briefing-wrap';
import { titleEm, type TitleRect } from './title-layout';

const TEXT = cssColor(BRF_TEXT);
const SOFT = cssColor(BRF_SOFT);
const AMBER = cssColor(BRF_AMBER);
const WHITE = cssColor(BRF_WHITE);
const RANGE_COLOR: Readonly<Record<RangeKind, number>> = { see: BRF_HOME, quiet: BRF_AMBER, cruise: BRF_WARN };
const FIG_GLYPH_PX = 18;
const NOTE_GLYPH_PX = 17;
const MOON_R = 9;
/** 一言の行の印と色 */
const NOTE_GLYPH: Readonly<Record<BriefNoteKind, readonly [BriefGlyph, number]>> = {
  calm: ['plane', BRF_SOFT], radar: ['radar', BRF_RADAR], marker: ['marker', BRF_SOFT], ring: ['ring', BRF_HOME], unload: ['box', BRF_HOME], wake: ['wake', BRF_WARN], plane: ['plane', BRF_WARN], eye: ['eye', BRF_AMBER], mg: ['mg', BRF_SOFT],
};

/** 見える距離の端から下りる破線の長さ */
const dashH = (bars: number): number => BRF_BAR_STEP * bars - 16;

/** 計器の印をシートに入れる */
export function consoleGlyphs(s: BriefStage): void {
  const { sheet, data } = s;
  const v = data.view;
  const add = (name: string, g: BriefGlyph, px: number, color: number): void => sheet.add(name, px + 2, px + 2, (c, x, y) => paintGlyph(c, g, x, y, px, color));
  add('fig-clock', 'clock', FIG_GLYPH_PX, BRF_AMBER);
  add('fig-fuel', 'fuel', FIG_GLYPH_PX, BRF_SOFT);
  if (v.weapon) {
    add('fig-torp', 'torp', FIG_GLYPH_PX, BRF_SOFT);
    sheet.add('torpedo', BRF_TORP_W + 2, 12, (c, x, y) => paintTorpedo(c, x - BRF_TORP_W / 2, y, BRF_HOME));
  }
  sheet.add('moon', MOON_R * 2 + 8, MOON_R * 2 + 4, (c, x, y) => paintMoon(c, x, y, MOON_R, data.moon));
  if (v.bars.length > 0) {
    const h = dashH(v.bars.length);
    sheet.add('dash', 4, h, (c, x, y) => {
      c.strokeStyle = 'rgba(143,200,255,0.85)';
      c.lineWidth = 1.5;
      c.setLineDash([3, 3]);
      c.beginPath();
      c.moveTo(x, y - h / 2);
      c.lineTo(x, y + h / 2);
      c.stroke();
      c.setLineDash([]);
    });
  }
  for (const t of v.notes) {
    const kind = noteKindOf(t);
    const [g, color] = NOTE_GLYPH[kind];
    add(`note-${kind}`, g, NOTE_GLYPH_PX, color);
  }
}

/** 琥珀の線（左から伸びて来る） */
export function addHairline(s: BriefStage): void {
  const { scene, layout } = s;
  const w = layout.rail.cta.x - 18;
  stageBlock(s, BRF_ENTRY.hair, () => briefImage(scene, 'hair', 0, layout.console.hairY, w, 1.5, (c) => paintHairline(c, w, 1.5)).setDepth(BRF_DEPTH_SCRIM + 0.5));
}

/** 距離の棒 1 本: 溝・中身・端の白い線・字 */
function addBar(s: BriefStage, i: number, g: TitleRect, groupW: number, nx: number, full: number, longest: number): (e: number) => void {
  const { scene, data } = s;
  const bars = data.view.bars;
  const b = bars[i]!;
  const y = g.y + BRF_BAR_TOP + i * BRF_BAR_STEP;
  const color = RANGE_COLOR[b.kind];
  const name = BRF_NAMES.moon;
  if (b.group === '') briefText(scene, b.label, g.x, y, BRF_BAR_PX, cssColor(color), { name });
  else {
    if (bars.findIndex((r) => r.group === b.group) === i) briefText(scene, b.group, g.x, y, BRF_BAR_PX, SOFT, { name });
    briefText(scene, b.label, g.x + groupW + 8, y, BRF_BAR_PX, cssColor(color), { name });
  }
  const mid = y + 4 + BRF_BAR_H / 2;
  scene.add.rectangle(nx, mid, full, BRF_BAR_H, color, 0.13).setOrigin(0, 0.5).setDepth(DEPTH.hud);
  const fill = briefImage(scene, `bar-${b.kind}`, nx, y + 4, 128, 4, (c) => paintBarFill(c, 128, 4, color), 1).setDepth(DEPTH.hud);
  const tip = scene.add.rectangle(nx, mid, 2, BRF_BAR_H + 4, BRF_WHITE, 0.9).setDepth(DEPTH.hud);
  briefText(scene, `${b.m} m`, nx + full + 8, y, BRF_BAR_PX, TEXT, { name });
  const w = (full * b.m) / longest;
  return (e) => {
    const q = Math.max(2, w * e);
    fill.setDisplaySize(q, BRF_BAR_H);
    tip.setX(nx + q - 1);
  };
}

/** 月（時）と距離の棒 */
export function addGauge(s: BriefStage): void {
  const { scene, data, layout, sheet } = s;
  const v = data.view;
  const g = layout.console.gauge;
  const name = BRF_NAMES.moon;
  stageBlock(s, BRF_ENTRY.gauge, () => {
    const lx = textRight(briefText(scene, v.labels[2]!, g.x, g.y + 0.5, BRF_LABEL_PX, SOFT, { name: `${name}-label` })) + 10;
    sheet.put('moon', lx + 10, g.y + 10).setDepth(DEPTH.hud);
    const px = Math.max(BRF_MIN_PX, Math.min(BRF_FIG_LABEL_PX, (g.w - (lx - g.x) - 27) / titleEm(v.moon)));
    briefText(scene, v.moon, lx + 27, g.y + (BRF_FIG_LABEL_PX - px) / 2, px, TEXT, { name });
    if (v.bars.length === 0) {
      briefLines(scene, v.skyLines.flatMap((t) => wrapLines(t, BRF_FIG_LABEL_PX, g.w)), g.x, g.y + 26, BRF_FIG_LABEL_PX, 22, TEXT, { name });
      return;
    }
    const wide = (t: string): number => titleEm(t) * BRF_BAR_PX;
    const groupW = Math.max(...v.bars.map((b) => wide(b.group)), wide(v.bars[0]!.label));
    const labelW = Math.max(0, ...v.bars.slice(1).map((b) => wide(b.label)));
    const nx = g.x + groupW + 8 + labelW + 10;
    const full = g.w - (nx - g.x) - BRF_BAR_NUM_W;
    const longest = Math.max(...v.bars.map((b) => b.m));
    const grow = v.bars.map((_, i) => addBar(s, i, g, groupW, nx, full, longest));
    const see = v.bars.find((b) => b.kind === 'see');
    if (see) sheet.put('dash', nx + (full * see.m) / longest - 1, g.y + 40 + dashH(v.bars.length) / 2).setDepth(DEPTH.hud);
    s.entry.motion(BRF_GROW_AT, BRF_GROW_MS, (u) => {
      const e = easeOutCubic(u);
      for (const f of grow) f(e);
    });
  });
}

/** 数字 1 つ: 仕切り・（条件の見出し）・印と名・大きい数字と単位・一言 */
function addFigure(s: BriefStage, spec: EntrySpec, r: TitleRect, f: BriefFigure, glyph: string, o: { head?: string; noteW?: number; ruleH?: number }, after?: () => void): void {
  const { scene, layout, sheet } = s;
  const name = BRF_NAMES.terms;
  stageBlock(s, spec, () => {
    const { head = '', noteW = r.w, ruleH = 82 } = o;
    scene.add.rectangle(r.x - layout.console.gap / 2 - 0.25, r.y + 2 + ruleH / 2, 1.5, ruleH, BRF_HOME, 0.18).setDepth(DEPTH.hud);
    const hx = head === '' ? r.x : textRight(briefText(scene, head, r.x, r.y + 0.5, BRF_LABEL_PX, SOFT, { name: `${name}-label` })) + 10;
    if (f.label !== '') {
      sheet.put(glyph, hx + 9, r.y + 9).setDepth(DEPTH.hud);
      briefText(scene, f.label, hx + 25, r.y, BRF_FIG_LABEL_PX, head === '' ? SOFT : TEXT, { name });
    }
    const num = briefText(scene, f.num, r.x - 2, r.y + 18, BRF_FIG_NUM_PX, WHITE, { bold: true, name });
    briefText(scene, f.unit, textRight(num) + 7, r.y + 40, BRF_FIG_UNIT_PX, SOFT, { name });
    if (f.note !== '') briefLines(scene, wrapLines(bareGroup(f.note), BRF_FIG_NOTE_PX, noteW + 2), r.x, r.y + BRF_FIG_NOTE_DY, BRF_FIG_NOTE_PX, 19, SOFT, { name });
    after?.();
  });
}

/** 時計・燃料・魚雷（読めない句は一言の行に出ている） */
export function addFigures(s: BriefStage): void {
  const { data, layout, sheet } = s;
  const v = data.view;
  const c = layout.console;
  if (v.clock) addFigure(s, BRF_ENTRY.clock, c.clock, v.clock, 'fig-clock', { head: v.labels[5]!, noteW: c.clockNoteW });
  if (v.fuel) addFigure(s, BRF_ENTRY.fuel, c.fuel, v.fuel, 'fig-fuel', c.clockSpans ? { ruleH: 60 } : {}); // 時計の一言が下を通る夜は、間の仕切りを短く
  if (!v.weapon) return;
  const n = Number(v.weapon.num);
  const per = torpedoesPerRow(n);
  addFigure(s, BRF_ENTRY.weapon, c.weapon, v.weapon, 'fig-torp', {}, () => {
    for (let i = 0; i < n; i++) sheet.put('torpedo', c.weapon.x + (i % per) * BRF_TORP_STEP_X + BRF_TORP_W / 2, c.weapon.y + BRF_TORP_DY + Math.floor(i / per) * BRF_TORP_STEP_Y).setDepth(DEPTH.hud);
  });
}

/** 一言の行（レーダー・兵装・見越し点・揚陸など）と史実 */
export function addNotes(s: BriefStage): void {
  const { scene, data, layout, sheet } = s;
  const c = layout.console;
  stageBlock(s, BRF_ENTRY.notes, () => {
    for (const n of c.notes) {
      if (!n.cont) sheet.put(`note-${noteKindOf(data.view.notes[n.i]!)}`, n.x - BRF_NOTE_ICON_W + 8, n.y + 11).setDepth(DEPTH.hud);
      briefText(scene, n.text, n.x, n.y + 1, c.notePx, TEXT, { alpha: 0.95, name: BRF_NAMES.notes });
    }
  });
  stageBlock(s, BRF_ENTRY.history, () => {
    briefLines(scene, [data.historyLabel], BRF_X, c.historyY, c.history.px, c.history.lh, AMBER, { alpha: 0.85, name: `${BRF_NAMES.history}-label` });
    briefFit(scene, c.history, BRF_X, c.historyY, c.historyIndent, SOFT, { alpha: 0.95, name: BRF_NAMES.history });
  });
}
