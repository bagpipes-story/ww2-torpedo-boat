// 出撃準備の右の柱（v0.13.5）: 敵の識別表（見出しの方角・艦影と名と ×N・後ろの句）・「出撃」の灯り・出撃前の港内空襲の警報の札（見出しは選んだ後の答えに替わる）。置き場は ui/briefing-layout-rail。
import type Phaser from 'phaser';
import { GlyphSheet, briefImage } from '../assets/briefing-art';
import { paintRecog, recogLength } from '../assets/briefing-recog';
import { paintGoldGlow, paintPanel } from '../assets/briefing-scrim';
import {
  BRF_ALARM_STROKE_A, BRF_DEPTH_GLOW, BRF_DEPTH_PANEL, BRF_ENEMY_COUNT_PX, BRF_ENTRY, BRF_LABEL_PX, BRF_NAMES, BRF_RAIL_PAD, BRF_TEXT, BRF_WARN, BRF_WHITE,
} from '../config/briefing-layout-config';
import { DEPTH } from '../config/game-config';
import { HUD_COLOR_WARN } from '../config/ui-config';
import { keepHp, type RaidCard } from './briefing-layout-rail';
import { stageBlock, type BriefStage } from './briefing-stage';
import { briefFit, briefLines, briefText, cssColor } from './briefing-text';
import { wrapLines } from './briefing-wrap';

const TEXT = cssColor(BRF_TEXT);
const WHITE = cssColor(BRF_WHITE);
const WARN = cssColor(BRF_WARN);

/** 敵の識別表 */
export function addEnemyList(s: BriefStage): void {
  const { scene, data, layout } = s;
  const e = layout.rail.enemy;
  const v = data.view;
  const x0 = e.box.x + BRF_RAIL_PAD;
  const x1 = e.box.x + e.box.w - BRF_RAIL_PAD;
  // 艦影は 1 枚のシート（行ごとに喫水線をそろえる）
  const sheet = new GlyphSheet(scene, 'recog');
  const w = e.shipW * 1.24 + 4;
  const h = e.pitch + 8;
  const drawn = data.enemyIds.filter((id) => recogLength(id) > 0);
  for (const id of drawn) sheet.add(id, w, h, (c, x, y) => paintRecog(c, id, x, y + 9, e.shipScale));
  sheet.build();
  stageBlock(s, BRF_ENTRY.enemy, () => {
    const name = BRF_NAMES.enemy;
    briefText(scene, v.labels[3]!, x0, e.box.y + 6 + (e.head.lh - 19) / 2, BRF_LABEL_PX, WARN, { name: `${name}-label` });
    briefFit(scene, e.head, x0, e.box.y + 6, e.headIndent, WARN, { bold: true, name });
    v.enemy.forEach((q, i) => {
      const y = e.rowY + i * e.pitch;
      const base = y + e.pitch / 2 + 9;
      const id = data.enemyIds[i];
      if (id !== undefined && drawn.includes(id)) sheet.put(id, x0 + e.shipW / 2, y + e.pitch / 2).setDepth(DEPTH.hud);
      briefText(scene, q.name, x0 + e.shipW + 12, base - e.namePx * 0.94 + 1, e.namePx, TEXT, { name });
      if (q.count !== '') briefText(scene, q.count, x1, base - BRF_ENEMY_COUNT_PX * 0.94 + 1, BRF_ENEMY_COUNT_PX, WHITE, { bold: true, align: 'right', name });
    });
    briefFit(scene, e.extra, x0, e.extraY, 0, TEXT, { alpha: 0.95, name });
  });
}

/** 「出撃」の金の灯り（柱の下・足し算） */
export function addCtaGlow(s: BriefStage): Phaser.GameObjects.Image {
  const { scene, layout } = s;
  const r = layout.rail.cta;
  const d = r.w * 1.44;
  return stageBlock(s, BRF_ENTRY.cta, () =>
    briefImage(scene, 'glow', r.x + r.w / 2 - d / 2, r.y + r.h / 2 - d / 4, 128, 128, (c) => paintGoldGlow(c, 128), 1).setDisplaySize(d, d / 2).setBlendMode('ADD').setDepth(BRF_DEPTH_GLOW));
}

/** 警報の札の地（2 つのボタンはシーンが作る） */
export function addRaidCard(s: BriefStage, r: RaidCard): void {
  const { scene } = s;
  const b = r.box;
  briefImage(scene, 'alarm', b.x, b.y, 4, 64, (c) => paintPanel(c, 4, 64, true), 1).setDisplaySize(b.w, b.h).setDepth(BRF_DEPTH_PANEL);
  scene.add.rectangle(b.x + b.w / 2, b.y + b.h / 2, b.w, b.h).setStrokeStyle(2, BRF_WARN, BRF_ALARM_STROKE_A).setDepth(BRF_DEPTH_PANEL + 0.1);
}

/** 警報の札の見出し（字を替える時は前の字を捨てて作り直す＝選んだ時の 1 回だけ） */
export function addRaidHead(scene: Phaser.Scene, r: RaidCard, text: string, color: string = HUD_COLOR_WARN): Phaser.GameObjects.Text {
  const lines = wrapLines(keepHp(text), r.headPx, r.box.w - 2 * BRF_RAIL_PAD);
  return briefLines(scene, lines, r.box.x + BRF_RAIL_PAD, r.headY + (r.headH - lines.length * r.headLh) / 2, r.headPx, r.headLh, color, { bold: true, name: BRF_NAMES.raid });
}
