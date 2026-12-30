// 右の盤と左の丸の語（v0.13.20。1 枚の絵に焼く。ui/pad-faces・skill-faces・ring-faces）の英語。字の大きさと幅の限りは config/hud-atlas-config の HUD_WORDS。
import type { HudWordKey } from '../../config/hud-atlas-config';

export const HUD_WORDS_EN: Readonly<Record<HudWordKey, string>> = {
  fire: 'Fire!', bTorp: 'Torpedo', bGun: 'Gun', bSmoke: 'Smoke', bDouse: 'Douse', bLook: 'Lookout', bId: 'ID', bSwitch: 'Switch', bAuto: 'To auto',
  bZoom: 'Zoom', bSilent: 'Quiet', bFast: 'Fast', bPano: 'Map', noShot: 'No shot', shots: '',
};
