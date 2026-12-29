// 陸の上の名の字（v0.13.17）: 森や畑の模様の上でも読めるように、明るい砂色の字に暗い縁と、その外へぼけて消える暗がりを付ける。字・大きさ・位置は前と同じ。
import type Phaser from 'phaser';
import { hudTextStyle } from './ui-config';

type Style = Phaser.Types.GameObjects.Text.TextStyle;
export const LAND_LABEL_COLOR = '#ecdcab';
export const LAND_LABEL_STROKE = '#0c120c';
/** ぼけた暗がりの広さ px と、そのための余白（字は原点が真ん中＝位置は動かない） */
const GLOW_PX = 14;
/** 島と岬の名（原点は真ん中で置く） */
export const landLabelStyle = (px: number): Style => ({
  ...hudTextStyle(px, LAND_LABEL_COLOR), stroke: LAND_LABEL_STROKE, strokeThickness: Math.round(px / 6), padding: { x: GLOW_PX, y: GLOW_PX },
  shadow: { offsetX: 0, offsetY: 0, color: 'rgba(8,13,9,0.95)', blur: GLOW_PX, stroke: true, fill: false },
});
/** 上陸地点・揚陸地点の字（色は今のまま。縁の太さの分だけ余白を引く＝字の位置・幅・高さは縁の無い字と同じ） */
export const landingLabelStyle = (px: number, color: string): Style => {
  const w = Math.round(px / 6);
  return { ...hudTextStyle(px, color), stroke: LAND_LABEL_STROKE, strokeThickness: w, padding: { x: -w / 2, y: -w / 2 } };
};
