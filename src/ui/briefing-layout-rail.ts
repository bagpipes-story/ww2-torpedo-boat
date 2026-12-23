// 出撃準備の右の柱の置き方（v0.13.5）: 上から 海図 → 敵の識別表 →（装備）→「出撃」。どれも同じ幅で、下の端は「出撃」（か装備）の 12 px 上。
// 出撃前の港内空襲の 2 択の夜だけ、敵の識別表が上へ動き、海図の代わりに警報の札（見出し・2 つのボタン）が柱の下に入る。Phaser・DOM なし。
import {
  BRF_BOTTOM, BRF_CHART_MAX, BRF_CHART_MIN, BRF_CTA_H, BRF_ENEMY_COUNT_PX, BRF_ENEMY_EXTRA_STEPS, BRF_ENEMY_HEAD_STEPS, BRF_ENEMY_NAME_BIG, BRF_ENEMY_NAME_PX, BRF_ENEMY_PITCHES, BRF_ENEMY_SHIP_MIN, BRF_LABEL_PX, BRF_LOADOUT_H, BRF_M, BRF_MIN_PX, BRF_RAID_BTN_H,
  BRF_RAID_BTN_H2, BRF_RAID_BTN_PAD, BRF_RAID_HEAD_STEPS, BRF_RAID_SUB_PX, BRF_RAID_TITLE_PX, BRF_RAIL_ADD, BRF_RAIL_GAP, BRF_RAIL_MIN, BRF_RAIL_PAD, BRF_RAIL_TOP, BRF_W0, BRF_W1,
} from '../config/briefing-layout-config';
import type { BriefLayoutInput, RaidTexts } from './briefing-layout';
import { bareGroup } from './briefing-typeset';
import { NO_FIT, fitLines, wrapLines, type Fit } from './briefing-wrap';
import { titleEm, type TitleRect } from './title-layout';

/** 敵の識別表: 見出し（敵 ＋ 方角）・行（艦影・名・×N）・後ろの句 */
export interface EnemyBox {
  box: TitleRect;
  head: Fit;
  headIndent: number;
  rowY: number;
  pitch: number;
  /** 艦影の倍率と列の幅 */
  shipScale: number;
  shipW: number;
  namePx: number;
  extra: Fit;
  extraY: number;
}
/** 警報の札（港内空襲の 2 択）: 見出しの所は選んだ後の答えも同じ高さで入る */
export interface RaidCard {
  box: TitleRect;
  headPx: number;
  headLh: number;
  headY: number;
  headH: number;
  a: TitleRect;
  b: TitleRect;
  titlePx: number;
  subs: readonly [string, string];
}
export interface RailLayout {
  cta: TitleRect;
  loadout: TitleRect;
  /** 地の板（海図と敵の識別表。2 択の夜は敵の識別表だけ） */
  panel: TitleRect;
  chart: TitleRect | null;
  enemy: EnemyBox;
  raid: RaidCard | null;
}

/** 「HP −20」を割らない（core/sortie と i18n の文は変えない。折る時だけ） */
export const keepHp = (t: string): string => t.replace(/HP \u2212/g, 'HP\u00a0\u2212');

function raidCard(q: RaidTexts, x: number, w: number, bottom: number): RaidCard {
  const inner = w - 2 * BRF_RAIL_PAD;
  const btnW = w - 2 * BRF_RAID_BTN_PAD;
  const titlePx = Math.floor(Math.max(BRF_MIN_PX, Math.min(BRF_RAID_TITLE_PX, ...q.titles.map((t) => (btnW - 16) / titleEm(t)))));
  const subs = q.subs.map((t) => wrapLines(keepHp(t), BRF_RAID_SUB_PX, btnW - 16));
  const btnH = Math.max(...subs.map((t) => t.length)) > 1 ? BRF_RAID_BTN_H2 : BRF_RAID_BTN_H;
  const headPx = Math.min(...q.heads.map((t) => fitLines(keepHp(t), inner, BRF_RAID_HEAD_STEPS).px));
  const headLh = BRF_RAID_HEAD_STEPS.find((s) => s[0] === headPx)![1];
  const headH = Math.max(...q.heads.map((t) => wrapLines(keepHp(t), headPx, inner).length)) * headLh;
  const h = 14 + headH + 10 + btnH + 8 + btnH + 10;
  const box = { x, y: bottom - h, w, h };
  const ay = box.y + 14 + headH + 10;
  const btn = (y: number): TitleRect => ({ x: x + BRF_RAID_BTN_PAD, y, w: btnW, h: btnH });
  return { box, headPx, headLh, headY: box.y + 14, headH, a: btn(ay), b: btn(ay + btnH + 8), titlePx, subs: [subs[0]!.join('\n'), subs[1]!.join('\n')] };
}

/** 敵の見出しの方角（「敵」の後ろから）: 1 行に入る大きさ、だめなら 16 px で折る */
function enemyHead(text: string, inner: number, indent: number): Fit {
  let r = NO_FIT;
  for (const [px, lh] of BRF_ENEMY_HEAD_STEPS) {
    const lines = wrapLines(text, px, inner, indent);
    r = { px, lines, lh, h: lines.length * lh };
    if (lines.length <= 1) break;
  }
  return r;
}

export function railLayout(W: number, q: BriefLayoutInput): RailLayout {
  const v = q.view;
  const k = Math.max(0, Math.min(1, (W - BRF_W0) / (BRF_W1 - BRF_W0)));
  const w = Math.round(BRF_RAIL_MIN + BRF_RAIL_ADD * k);
  const x = W - BRF_M - w;
  const cta = { x, y: BRF_BOTTOM - BRF_CTA_H, w, h: BRF_CTA_H };
  const loadout = { x, y: cta.y - BRF_RAIL_GAP - BRF_LOADOUT_H, w, h: BRF_LOADOUT_H };
  const bottom = (q.loadout ? loadout.y : cta.y) - BRF_RAIL_GAP;
  const free = bottom - BRF_RAIL_TOP;
  const inner = w - 2 * BRF_RAIL_PAD;
  const headIndent = titleEm(v.labels[3]!) * BRF_LABEL_PX + 12;
  const head = enemyHead(bareGroup(v.from), inner, headIndent);
  const extra = fitLines(v.enemyExtra.join(' '), inner, BRF_ENEMY_EXTRA_STEPS);
  const n = v.enemy.length;
  const top = 10 + head.h;
  const boxH = (pitch: number): number => top + n * pitch + (extra.h > 0 ? extra.h + 6 : 0) + 8;
  const raid = q.raid ? raidCard(q.raid, x, w, bottom) : null;
  const keep = raid ? raid.box.h + 10 : w * BRF_CHART_MIN;
  const pitch = BRF_ENEMY_PITCHES.find((p) => free - boxH(p) >= keep) ?? BRF_ENEMY_PITCHES[BRF_ENEMY_PITCHES.length - 1]!;
  const h = boxH(pitch);
  const chartH = Math.min(free - h, Math.round(w * BRF_CHART_MAX));
  const y = raid ? BRF_RAIL_TOP : bottom - h;
  const chart = raid ? null : { x, y: y - chartH, w, h: chartH };
  // 艦影の列: 名と ×N の残りに収まる倍率（行の高さにも）
  const longest = Math.max(1, ...q.shipLengths);
  const rowW = (px: number, i: number): number => titleEm(v.enemy[i]!.name) * px + titleEm(v.enemy[i]!.count) * BRF_ENEMY_COUNT_PX;
  const fits = (px: number, scale: number): boolean => v.enemy.every((_, i) => (q.shipLengths[i] ?? 0) * scale + 26 + rowW(px, i) <= inner);
  const namePx = BRF_ENEMY_NAME_BIG.find((px) => fits(px, BRF_ENEMY_SHIP_MIN)) ?? (fits(BRF_ENEMY_NAME_PX, 1) ? BRF_ENEMY_NAME_PX : BRF_MIN_PX);
  const shipScale = Math.min(1.5, (pitch - 4) / (longest * 0.29), (inner - 26 - Math.max(...v.enemy.map((_, i) => rowW(namePx, i)))) / longest);
  return {
    cta,
    loadout,
    panel: { x, y: chart ? chart.y : y, w, h: (chart ? chart.h : 0) + h },
    chart,
    enemy: { box: { x, y, w, h }, head, headIndent, rowY: y + top, pitch, shipScale, shipW: Math.max(0, ...q.shipLengths) * shipScale, namePx, extra, extraY: y + top + n * pitch + 4 },
    raid,
  };
}
