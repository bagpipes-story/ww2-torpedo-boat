// Briefing の「装備: デフォルト／カスタム」（v0.9.0 S1。ユーザーの決め U1 の語）: v0.13.5 から右の柱の「出撃」のすぐ上（置き場は ui/briefing-layout-rail）。出すかどうかは systems/sortie-loadout の briefingLoadout
// （ストアが開いていて・空襲の 2 択が無く・その任務に効く装着中の品がある時だけ。v0.9.0 IP1 から史実モードでも出す）。押すと選びを保存して Briefing を作り直す（数値の行をカスタムの値で組み直す）。
// 作るのは Briefing の create の 1 回だけ（§7）。
import type Phaser from 'phaser';
import { BRF_LOADOUT_GUARD_MS, BRF_LOADOUT_PX, BRF_LOADOUT_SUB_PX, BRF_MIN_PX } from '../config/briefing-layout-config';
import type { GameData } from '../config/game-data';
import { MENU_INPUT_DELAY_MS } from '../config/menu-config';
import { getStoreCatalogue, storeItemById } from '../config/store-data';
import { BRIEF_LOADOUT_CUSTOM_JA, BRIEF_LOADOUT_DEFAULT_JA, BRIEF_LOADOUT_DEFAULT_SUB_JA } from '../config/store-layout-config';
import { TITLE_SKIN_GLASS } from '../config/title-layout-config';
import type { BriefingLoadout } from '../systems/sortie-loadout';
import { MenuButton } from './menu-ui';
import { loadoutSubEn, loadoutSubJa } from './store-texts';
import type { TitleRect } from './title-layout';
import { isEn } from '../i18n/lang';
import { LOADOUT_EN, STORE_SHORT_EN } from '../i18n/en/store';

/** ボタンの左右の余白 */
const PAD_X = 8;

/** 切り替えのボタン（出さない時は undefined）。カスタムの時は枠を強く（琥珀）、2 行目に効く品の短い名。still = 切り替えの作り直し（押下を待たせない） */
export function addLoadoutToggle(scene: Phaser.Scene, base: GameData, l: BriefingLoadout, rect: TitleRect, still: boolean, onToggle: (custom: boolean) => void): MenuButton | undefined {
  if (!l.show) return undefined;
  const room = rect.w - 2 * PAD_X;
  const cat = getStoreCatalogue(base);
  const shorts = l.items.map((id) => storeItemById(cat, id)?.shortJa ?? id);
  // 英語（v0.11.0 S2）: 品の短い名は id ごとの英語（無ければ日本語の短い名）
  const text = isEn()
    ? { title: l.custom ? LOADOUT_EN.customTitle : LOADOUT_EN.defaultTitle, sub: l.custom ? loadoutSubEn(l.items.map((id, i) => STORE_SHORT_EN[id] ?? shorts[i]!), room, BRF_LOADOUT_SUB_PX) : LOADOUT_EN.defaultSub }
    : { title: l.custom ? BRIEF_LOADOUT_CUSTOM_JA : BRIEF_LOADOUT_DEFAULT_JA, sub: l.custom ? loadoutSubJa(shorts, room, BRF_LOADOUT_SUB_PX) : BRIEF_LOADOUT_DEFAULT_SUB_JA };
  const spec = {
    ...rect,
    title: text.title,
    titlePx: BRF_LOADOUT_PX,
    sub: text.sub,
    subPx: BRF_LOADOUT_SUB_PX,
    padX: PAD_X,
    fitPx: BRF_MIN_PX,
    align: 'center' as const,
    skin: TITLE_SKIN_GLASS,
    stack: true,
  };
  const b = new MenuButton(scene, spec, () => onToggle(!l.custom), still ? MENU_INPUT_DELAY_MS : BRF_LOADOUT_GUARD_MS);
  b.setSelected(l.custom);
  return b;
}
