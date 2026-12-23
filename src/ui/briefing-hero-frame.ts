// 出撃準備の一枚絵の置き方（v0.13.5。純粋な関数。Phaser・DOM なし＝tests/briefing-hero-frame）: Title の絵へ寄る行き先と、題の字の後ろに来る月。
// 幅 1560 からは手前の艇（この画面の主役）の全部が右の柱の左に入る。幅 1280 は空きが約 300 px なので、艦と艇の両方が見える所。
import { POSTER_H, POSTER_W } from '../assets/poster-scene';
import {
  BRF_H, BRF_HERO_BASE_Y, BRF_HERO_FOCUS, BRF_HERO_FOCUS_DEFAULT, BRF_HERO_FOCUS_NARROW, BRF_HERO_SPILL, BRF_HERO_SPILL_RAID, BRF_HERO_ZOOM, BRF_TITLE_PX, BRF_TITLE_Y, BRF_W0, BRF_W1, BRF_X,
} from '../config/briefing-layout-config';
import type { HeroFrame } from '../config/title-layout-config';
import type { BriefLayout } from './briefing-layout';

/** 絵の縁が見えない余白 px（揺れと息の分） */
const HERO_EDGE = 4;

/** 一枚絵の行き先: 見せたい所（艦と艇）を、左の列と右の柱の間の真ん中・計器の線の上へ */
export function briefHeroFrame(id: string, l: BriefLayout): HeroFrame {
  const z = BRF_HERO_ZOOM;
  const wide = BRF_HERO_FOCUS[id] ?? BRF_HERO_FOCUS_DEFAULT;
  const narrow = BRF_HERO_FOCUS_NARROW[id] ?? wide;
  const focus = narrow + (wide - narrow) * Math.max(0, Math.min(1, (l.W - BRF_W0) / (BRF_W1 - BRF_W0)));
  const target = (BRF_X + l.L + 20 + l.rail.cta.x) / 2;
  const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
  return {
    z,
    ox: clamp(target - focus * z, l.W - POSTER_W * z - (l.rail.raid ? BRF_HERO_SPILL_RAID : BRF_HERO_SPILL), -HERO_EDGE),
    oy: clamp(l.console.hairY - 14 - BRF_HERO_BASE_Y * z, BRF_H - POSTER_H * z + HERO_EDGE, -HERO_EDGE),
  };
}

/** 題の段の字（右端 textRight）の後ろか、すぐ脇に来る月（来なければ null。暗がりで沈める） */
export function briefMoonVeil(moon: { x: number; y: number; r: number } | undefined, f: HeroFrame, textRight: number): { x: number; y: number; r: number } | null {
  if (!moon) return null;
  const [x, y, r] = [f.ox + moon.x * f.z, f.oy + moon.y * f.z, moon.r * f.z];
  return x - r < textRight + 10 && y - r < BRF_TITLE_Y + BRF_TITLE_PX ? { x, y, r } : null;
}
