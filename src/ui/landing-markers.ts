// 揚陸の任務（v0.6.9 S6b。jp_04。spec-v069 §5.4・D9・R1・R8/F12）の画面の端の 2 本の印と海の上の ▼ の決まり（Phaser 非依存・確保なし。ui/hud-markers・systems/world-landing が使う）:
// 「輸送 N m」（味方の青。輸送船が画面の外で揚陸の決着の前。距離は輸送船の中心まで）・「雷撃 N m」（赤。輸送船を狙う戦う PT か見張りの報告の PT が画面の外。自艇からその PT へ）・
// ▼「雷撃」（報告の PT が画面の内で視程の外＝PT の絵が出ていない間。海の上に置く＝systems/world-landing の entities/landing-caret）。
// F12: 報告の PT が脅威の PT（「PT N m」の印・敵影が追う PT）で視程の内なら「雷撃」の印は出さない（同じ PT に 2 本の赤い印が重なる）。
// 重なり: 縁の印の置き場は ui/marker-field（v0.13.20）。
// HUD との重なり（S6b。S6a-fix の報告）: ▼ は画面の内で、▼ と字の箱が上の HUD の帯・右端の技能のボタン・右下の兵装（landingCaretRects。どれも端の印の縁の矩形の外）に重ならない点だけ
// （重なれば端の印が drawn false で縁から PT を指す。▼ と印は同時に出ない）。輸送船の字は HUD の矩形（landingHudRects）に重なれば船体の下へ、下も重なれば出さない（ui/ally-ship-view の allyShipTextPlace）。
import { PAD_SKILL } from '../config/hud-dial-config';
import { skillSpots } from '../config/hud-pad-config';
import { KEEP, SEA_H, TOP_LINE } from '../config/hud-sea-config';
import type { LandingTelemetry } from '../core/landing';

/** 「輸送 N m」を出すか（画面の内かどうかは ui/edge-marker が決める）: 揚陸の任務で、決着（揚陸完了か沈没）の前 */
export function landingShipMarkerShown(l: LandingTelemetry): boolean {
  return l.enabled && !l.resolved && !Number.isNaN(l.shipDx);
}

/**
 * 「雷撃 N m」を出すか（画面の内かどうかは ui/edge-marker が決める）: 印の PT（輸送船を狙う戦う PT＝モード 37 の PT があればそれ（S8 のレビュー game-1）、無ければ見張りの報告の PT。
 * systems/landing-telemetry の reportDx 〜 reportIsThreat）があり、それが視程の内の脅威の PT でなく（F12）、報告の PT なら海の上の ▼ が出ていない（▼ が出ていれば ▼ が受け持つ）。
 * 視程の外の PT（絵が無い）は ui/hud-markers が drawn false で渡す＝画面の内でも ▼ の立てない所（上の HUD の帯・右端の技能のボタン・兵装の下）か射線の PT（▼ は報告の PT だけ）なら縁から指す
 */
export function landingRunnerMarkerShown(l: LandingTelemetry): boolean {
  const fire = !l.resolved && l.fireLineI >= 0;
  return l.enabled && (fire || l.reportI >= 0) && !Number.isNaN(l.reportDx) && !(l.reportIsThreat && l.reportSighted) && !(l.caretShown && !fire);
}

/** 海の上の ▼「雷撃」を出すか: 報告の PT（i ≥ 0）が自艇の視程の外（d2 は自艇からの距離の二乗。PT の絵は視程の内だけ出る＝systems/pt-squadron）。どこに立てるかは landingCaretFits */
export function landingCaretShown(reportI: number, d2: number, visRange2: number): boolean {
  return reportI >= 0 && d2 > visRange2;
}

/**
 * ▼ を立てる点か（PT の論理画面の点 sx, sy。画面は W × H）: 画面の内で、▼ と「雷撃」の箱（PT の点から左右 halfW・上 topDy〜上 bottomDy。下は負なら点の下）が rects（landingCaretRects）に重ならない。
 * 外（画面の外・上の帯・右端の技能のボタン・兵装）なら ▼ は出さず、端の印が縁から指す（その矩形はどれも端の印の縁の矩形の外なので、矢印は PT へ向く）
 */
export function landingCaretFits(sx: number, sy: number, W: number, H: number, halfW: number, topDy: number, bottomDy: number, rects: readonly ScreenRect[]): boolean {
  return sx >= 0 && sx <= W && sy >= 0 && sy <= H && !boxHitsRects(sx - halfW, sy - topDy, sx + halfW, sy - bottomDy, rects, 0);
}

/** 論理画面の矩形（左上 x0, y0・右下 x1, y1） */
export interface ScreenRect {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/** 箱 [x0, x1] × [y0, y1] が rects のどれかに重なるか（各矩形を pad px 広げて見る。確保なし） */
export function boxHitsRects(x0: number, y0: number, x1: number, y1: number, rects: readonly ScreenRect[], pad: number): boolean {
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i]!;
    if (x0 < r.x1 + pad && r.x0 - pad < x1 && y0 < r.y1 + pad && r.y0 - pad < y1) return true;
  }
  return false;
}

/** 今夜の技能の列にある盤（ui/pad-panel と同じ） */
export interface HudRectSkills { readonly smoke: boolean; readonly identify: boolean }

/**
 * ▼「雷撃」が重なってはいけない HUD の矩形（出撃の組み立てで 1 回。v0.13.20 の置き方）: 上の［任務］と知らせの 2 行（画面の上の外まで）・左上の札・右下の魚雷と機銃・右端の技能の列（ある段の上から下まで）。
 * そこで ▼ を出さず縁の印に替えても、印は自艇から PT の方を指す
 */
export function landingCaretRects(W: number, has: HudRectSkills): ScreenRect[] {
  const spots = skillSpots(W, { smoke: has.smoke, identify: has.identify, lookout: true, douse: true });
  const top = spots[spots.length - 1]!.y - PAD_SKILL.pitch / 2;
  return [
    { x0: -W, y0: -SEA_H, x1: 2 * W, y1: TOP_LINE.y2 + TOP_LINE.rowPx + 4 },
    { x0: -W, y0: 0, x1: KEEP.card.x1, y1: KEEP.card.y1 },
    { x0: W - KEEP.gun.dx - KEEP.gun.r, y0: KEEP.tubes.y - KEEP.tubes.r, x1: W, y1: SEA_H },
    { x0: W - KEEP.column.dx, y0: top, x1: W, y1: SEA_H },
  ];
}

/** 海の上の輸送船と卯月の字が重なってはいけない HUD の矩形: ▼ の矩形 ＋ 舵輪とその下（ビルド番号）。一時停止のまわりの丸は呼ぶ側が足す（ui/pause-cluster） */
export function landingHudRects(W: number, has: HudRectSkills): ScreenRect[] {
  const { dial } = KEEP;
  return [...landingCaretRects(W, has), { x0: 0, y0: dial.y - dial.r, x1: dial.x + dial.r, y1: SEA_H }];
}
