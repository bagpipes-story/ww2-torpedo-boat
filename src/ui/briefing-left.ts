// 出撃準備の左の列（v0.13.5）: 頭の行（日付・場所・難易度・史実モード）・題と金の杯・目的・成功・危険。置き場は ui/briefing-layout が決めた物を読むだけ。
import {
  BRF_AMBER, BRF_BACK_W, BRF_CUP_LABEL_DX, BRF_CUP_LABEL_PX, BRF_CUP_LABEL_Y, BRF_CUP_PX, BRF_CUP_Y, BRF_ENTRY, BRF_HEAD_GAP, BRF_HEAD_PX, BRF_HEAD_Y, BRF_HOME, BRF_ICON_W, BRF_LABEL_PX, BRF_M, BRF_MIN_PX, BRF_NAMES,
  BRF_SOFT, BRF_TAG_GAP, BRF_TAG_H, BRF_TAG_PAD, BRF_TAG_Y, BRF_TEXT, BRF_TITLE_MS, BRF_TITLE_PX, BRF_TITLE_Y, BRF_WARN, BRF_WHITE, BRF_X,
} from '../config/briefing-layout-config';
import { hazardGlyph, paintGlyph } from '../assets/briefing-glyphs';
import { addTrophyImage } from '../assets/trophy-art';
import { DEPTH } from '../config/game-config';
import { TITLE_INFO_TITLE_PX, TITLE_INFO_TITLE_Y, TITLE_INFO_W } from '../config/title-layout-config';
import { TROPHY_TEXT_COLOR } from '../config/trophy-config';
import { easeOutCubic } from './briefing-entry';
import { stageBlock, type BriefStage } from './briefing-stage';
import { briefFit, briefLines, briefText, cssColor, textRight } from './briefing-text';
import { titleEm } from './title-layout';

const RING_PX = 21;
const HAZARD_PX = 22;
const HINT_PX = 20;
const TEXT = cssColor(BRF_TEXT);
const SOFT = cssColor(BRF_SOFT);
const HOME = cssColor(BRF_HOME);
const WARN = cssColor(BRF_WARN);
const AMBER = cssColor(BRF_AMBER);
/** 題の始まり: 「出撃準備」を押した時の Title の題と同じ大きさと場所 */
const titleFrom = (title: string): number => Math.min(TITLE_INFO_TITLE_PX, TITLE_INFO_W / titleEm(title));

/** 左の列の印をシートに入れる */
export function leftGlyphs(s: BriefStage): void {
  const { sheet, data } = s;
  sheet.add('ring', RING_PX + 2, RING_PX + 2, (c, x, y) => paintGlyph(c, data.ringGlyph, x, y, RING_PX, BRF_HOME));
  for (const id of data.hazardIds) sheet.add(`hazard-${hazardGlyph(id)}`, HAZARD_PX + 2, HAZARD_PX + 2, (c, x, y) => paintGlyph(c, hazardGlyph(id), x, y, HAZARD_PX, BRF_WARN));
  if (data.view.hazardHint.length > 0) sheet.add('tip', HINT_PX + 2, HINT_PX + 2, (c, x, y) => paintGlyph(c, 'tip', x, y, HINT_PX, BRF_AMBER));
}

/** 日付（琥珀）・場所・札 */
export function addHeadLine(s: BriefStage): void {
  const { scene, data, layout } = s;
  stageBlock(s, BRF_ENTRY.head, () => {
    const name = BRF_NAMES.head;
    const tagW = (t: string): number => titleEm(t) * BRF_LABEL_PX + 2 * BRF_TAG_PAD;
    const tagsW = data.tags.reduce((a, t) => a + tagW(t.text) + BRF_TAG_GAP, 0);
    const room = layout.W - BRF_M - BRF_BACK_W - 20 - BRF_X - tagsW - BRF_HEAD_GAP;
    const px = Math.max(BRF_MIN_PX, Math.min(BRF_HEAD_PX, room / titleEm(data.date + data.place)));
    const date = briefText(scene, data.date, BRF_X, BRF_HEAD_Y, px, AMBER, { name });
    const place = briefText(scene, data.place, textRight(date), BRF_HEAD_Y, px, SOFT, { name });
    let x = textRight(place) + BRF_HEAD_GAP;
    for (const t of data.tags) {
      const w = tagW(t.text);
      scene.add.rectangle(x + w / 2, BRF_TAG_Y + BRF_TAG_H / 2, w, BRF_TAG_H, t.color, 0.14).setStrokeStyle(1.5, t.color, 0.8).setDepth(DEPTH.hud);
      briefText(scene, t.text, x + w / 2, BRF_TAG_Y + 3.5, BRF_LABEL_PX, cssColor(t.color), { align: 'center', name });
      x += w + BRF_TAG_GAP;
    }
  });
}

/** 題: Title の題の場所から上へ動く */
export function addTitle(s: BriefStage): void {
  const { scene, data, layout } = s;
  const px = Math.floor(layout.titlePx * 4) / 4;
  const t = briefText(scene, data.title, BRF_X, BRF_TITLE_Y + (BRF_TITLE_PX - px) / 2, px, cssColor(BRF_WHITE), { bold: true, name: BRF_NAMES.title });
  const y1 = t.y;
  const px0 = titleFrom(data.title);
  const y0 = TITLE_INFO_TITLE_Y + px0 * 0.94;
  s.entry.motion(0, BRF_TITLE_MS, (u) => {
    const e = easeOutCubic(u);
    t.setY(y0 + (y1 - y0) * e).setScale(1 + (px0 / px - 1) * (1 - e));
  });
}

/** 頑張った証（ハード × 史実 × デフォルトで達成した任務だけ。v0.9.0 IP3 の杯と語のまま） */
export function addTrophy(s: BriefStage): void {
  const { scene, data, layout } = s;
  if (data.trophy === '') return;
  stageBlock(s, BRF_ENTRY.trophy, () => {
    addTrophyImage(scene, layout.cupX, BRF_CUP_Y, BRF_CUP_PX, DEPTH.hud);
    briefText(scene, data.trophy, layout.cupX + BRF_CUP_LABEL_DX, BRF_CUP_LABEL_Y + (BRF_CUP_LABEL_PX - layout.cupPx) / 2, layout.cupPx, TROPHY_TEXT_COLOR, { name: BRF_NAMES.head });
  });
}

/** 目的（画面の左の縁に琥珀の棒） */
export function addGoal(s: BriefStage): void {
  const { scene, data, layout } = s;
  const l = layout.left;
  stageBlock(s, BRF_ENTRY.goal, () => {
    const h = l.density.label + l.goal.h - 6;
    scene.add.rectangle(2.5, l.goalY + 2 + h / 2, 5, h, BRF_AMBER, 1).setDepth(DEPTH.hud);
    briefText(scene, data.view.labels[0]!, BRF_X, l.goalY, BRF_LABEL_PX, AMBER, { name: `${BRF_NAMES.goal}-label` });
    briefLines(scene, l.goal.lines, BRF_X, l.goalY + l.density.label, l.goal.px, l.goal.lh, cssColor(BRF_WHITE), { name: BRF_NAMES.goal });
  });
}

/** 成功（最後の括弧は印つきの青い行）と危険（印つきの項目・今夜いない危険は灰・手がかりは琥珀） */
export function addSuccessAndHazards(s: BriefStage): void {
  const { scene, data, layout, sheet } = s;
  const l = layout.left;
  const v = data.view;
  // 見出しを 1 行目の頭に置く段では、本文の字の中央にそろえる
  const labelDy = l.density.runin ? (l.density.lineH - BRF_LABEL_PX * 1.17) / 2 + 1 : 0;
  stageBlock(s, BRF_ENTRY.success, () => {
    const name = BRF_NAMES.success;
    briefText(scene, v.labels[1]!, BRF_X, l.successLabelY + labelDy, BRF_LABEL_PX, HOME, { name: `${name}-label` });
    briefFit(scene, l.success, BRF_X, l.successY, l.successIndent, TEXT, { name });
    if (l.ring.lines.length === 0) return;
    sheet.put('ring', BRF_X + 10, l.ringY + l.ring.lh / 2).setDepth(DEPTH.hud);
    briefFit(scene, l.ring, BRF_X + BRF_ICON_W - 1, l.ringY, 0, HOME, { name });
  });
  stageBlock(s, BRF_ENTRY.hazards, () => {
    const name = BRF_NAMES.hazards;
    briefText(scene, v.labels[4]!, BRF_X, l.hazardLabelY + labelDy, BRF_LABEL_PX, WARN, { name: `${name}-label` });
    for (const c of l.chips) {
      const id = data.hazardIds[c.i];
      if (id !== undefined && !c.cont) sheet.put(`hazard-${hazardGlyph(id)}`, c.x - BRF_ICON_W + 11, c.y + l.density.lineH / 2).setDepth(DEPTH.hud);
      briefLines(scene, [c.text], c.x, c.y, l.density.body, l.density.lineH, c.i < 0 ? SOFT : TEXT, { name });
    }
    if (l.hint.lines.length === 0) return;
    sheet.put('tip', BRF_X + 11, l.hintY + l.hint.lh / 2).setDepth(DEPTH.hud);
    briefFit(scene, l.hint, BRF_X + BRF_ICON_W - 1, l.hintY, 0, AMBER, { name });
  });
}
