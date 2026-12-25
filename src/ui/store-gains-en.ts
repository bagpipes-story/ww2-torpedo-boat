// ストアの「艇の装備」の品の効きの数の英語（v0.13.7。ui/store-gains と同じ数・名と単位だけ替わる）。
import type { GameData } from '../config/game-data';
import type { StoreItem } from '../core/store';
import { STORE_GAIN_EN } from '../i18n/en/store-stage';
import { storeGainParts, storeStatsWith, type StoreStat } from './store-gains';

export function storeGainsEn(data: GameData, item: StoreItem): StoreStat[] {
  return storeStatsWith(storeGainParts(data, item), STORE_GAIN_EN);
}
