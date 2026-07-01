import { createTile, type Tile, type TileSuit, type TileValue } from "../../src/domain/mahjong/tile";

const SUIT_BY_CHAR: Record<string, TileSuit> = {
  m: "man",
  p: "pin",
  s: "sou",
  z: "honor",
};

/**
 * 手牌をスペース区切りの記法から生成する。
 * 例: hand("p1 p2 p3 s5r z4") → 1筒, 2筒, 3筒, 赤5索, 北
 * - m/p/s: 萬子・筒子・索子(数字は1〜9)
 * - z: 字牌 (z1=東 z2=南 z3=西 z4=北 z5=白 z6=發 z7=中)
 * - 末尾に "r" を付けると赤ドラ
 * 同種牌のcopyIndexは出現順に自動採番する(5枚以上はcreateTileがエラーにする)。
 */
export function hand(notation: string): Tile[] {
  const counters = new Map<string, number>();
  return notation
    .trim()
    .split(/\s+/)
    .map((token) => {
      const isRed = token.endsWith("r");
      const core = isRed ? token.slice(0, -1) : token;
      const suitChar = core.charAt(0);
      const suit = SUIT_BY_CHAR[suitChar];
      const value = Number(core.slice(1));
      if (suit === undefined || !Number.isInteger(value) || value < 1 || value > 9) {
        throw new Error(`invalid tile notation: ${token}`);
      }
      const key = `${suit}-${value}`;
      const copyIndex = counters.get(key) ?? 0;
      counters.set(key, copyIndex + 1);
      return createTile({ suit, value: value as TileValue, copyIndex, isRed });
    });
}
