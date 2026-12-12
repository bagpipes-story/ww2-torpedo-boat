// 任務とキャンペーンの英語（v0.11.0 S1。data/missions_seed.json は 1 バイトも変えない＝英語は id ごとにここ）。S1 は Title の行の名・場所・短い場所、
// S2 で Briefing の目的・成功・史実メモを足す。無い id は日本語のまま出る（英語の画面の台本が漢字・かなで落とす）。
// 場所の短い形は Title の格子の行（日付 · 短い場所。列 597 px に状態「Briefing →」と並べて 18〜20 px で収める。沖は Off X・北岸は North X）。値の import は ./format だけ（R8）。
import { SEP, dateEn } from './format';

/** ハードの文（missions_seed の v0_1_prototype.hard の objective_ja・success_ja・note_ja がある任務だけ） */
export interface MissionTextEn {
  objective: string;
  success: string;
  note: string;
}

export interface MissionEn {
  title: string;
  place: string;
  placeShort: string;
  /** Briefing の目的・成功・史実メモ（S2。missions_seed の objective・success・briefing_note_ja の英語。Result の「達成の条件」も success） */
  objective?: string;
  success?: string;
  note?: string;
  /** 月の行の頭の言い換え（missions_seed の moon_label_ja がある任務だけ） */
  moonLabel?: string;
  hard?: MissionTextEn;
}

export const MISSIONS_EN: Readonly<Record<string, MissionEn>> = {
  us_01: { title: 'Escape from Corregidor', place: 'Corregidor → Mindanao (Philippines)', placeShort: 'Corregidor' },
  us_02: { title: 'Stop the Tokyo Express', place: 'Off Guadalcanal (Ironbottom Sound)', placeShort: 'Off Guadalcanal' },
  us_03: { title: 'Hunt the Barges', place: 'North coast of New Guinea (Huon Peninsula)', placeShort: 'North New Guinea' },
  us_04: { title: 'Night in Blackett Strait', place: 'Blackett Strait (off Kolombangara)', placeShort: 'Blackett Strait' },
  us_05: { title: 'Surigao: First Contact', place: 'Mindanao Sea (off Bohol)', placeShort: 'Mindanao Sea' },
  us_06: { title: 'Showdown at Ormoc Bay', place: 'Off Palompon (west coast of Leyte)', placeShort: 'Off Palompon' },
  us_07: { title: 'D-Day: Survivor Rescue', place: 'Off Normandy (Utah Beach)', placeShort: 'Off Normandy' },
  jp_01: { title: 'Night Convoy Escort', place: 'North coast of Guadalcanal (off Kamimbo)', placeShort: 'North Guadalcanal' },
  jp_02: { title: 'Lonely Island Patrol', place: 'Wake Island', placeShort: 'Wake Island' },
  jp_03: { title: 'Air Raid at Unten', place: 'Unten Harbor, Okinawa', placeShort: 'Unten, Okinawa' },
  jp_04: { title: 'Operation TA: To Ormoc', place: 'Off Palompon (west coast of Leyte)', placeShort: 'Off Palompon' },
  jp_05: { title: 'Captured Boat Patrol', place: "Off Rabaul (St. George's Channel)", placeShort: 'Off Rabaul' },
  jp_06: { title: 'Kerama: Last Sortie', place: 'Off the Kerama Islands, Okinawa', placeShort: 'Off Kerama' },
};

/** Title の任務の行の 2 行目（短い日付 · 短い場所。core/briefing の menuEntries が英語の時に作る。表に無い id は渡した場所のまま） */
export function missionRowSubEn(id: string, isoDate: string, place: string): string {
  return `${dateEn(isoDate, 'short')}${SEP}${MISSIONS_EN[id]?.placeShort ?? place}`;
}

export interface CampaignEn {
  name: string;
  short: string;
}

export const CAMPAIGNS_EN: Readonly<Record<string, CampaignEn>> = {
  us_pt: { name: 'US PT Campaign', short: 'US PT' },
  jp_hard: { name: 'Japan · Hard Mode', short: 'Japan' },
};
