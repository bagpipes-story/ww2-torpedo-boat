// ストアの「殴り込み」のタブの説明の列の英語（v0.13.8）: ui/store-raid-info と同じ組み立てに英語の語を渡す（分かれと数は同じ）。札は storeEntriesOfEn の物を渡す。
import { DOCK_EN } from '../i18n/en/store';
import { SEP } from '../i18n/en/format';
import { STORE_RAID_EN } from '../i18n/en/store-raid';
import { PORT_EN } from '../i18n/en/store-stage';
import { raidInfoWith, type RaidInfo, type RaidInfoInput } from './store-raid-info';

export function raidInfoOfEn(o: RaidInfoInput): RaidInfo {
  return raidInfoWith(o, {
    dock: DOCK_EN.name, empty: DOCK_EN.empty, cls: { ...DOCK_EN.cls, av: STORE_RAID_EN.cls.av }, ship: STORE_RAID_EN.ship, role: DOCK_EN.role, where: DOCK_EN.where, fork: PORT_EN.fork, sep: SEP, squadMeta: PORT_EN.squadMeta, stat: PORT_EN.stat, repairNote: PORT_EN.repairNote,
    trackMeta: STORE_RAID_EN.header, track: STORE_RAID_EN.words, second: STORE_RAID_EN.second, repairSink: STORE_RAID_EN.repairSink,
  });
}
