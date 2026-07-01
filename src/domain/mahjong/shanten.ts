/**
 * T019: シャンテン数判定(三麻対応)
 *
 * 対応する手牌種: 通常手 / 七対子 / 国士無双
 * 返却値: 和了形 -1 / テンパイ 0 / 1シャンテン 1 / ...
 *
 * 実装方針:
 * - 牌を34種インデックス配列に変換して計算する(後続の和了判定・役判定との接続を優先)。
 * - 三麻では萬子2〜8が存在しないため、該当インデックスは常に0。
 *   万一、萬子2〜8の牌が入力された場合はエラーを投げる(無効牌として握り潰さない方針)。
 * - 順子・ターツ判定は筒子・索子のみ(萬子は1萬・9萬しか存在せず構造的にも順子不可)。
 * - 赤5は通常の5として扱う(シャンテン数に赤ドラは無関係)。
 *
 * 副露の扱い:
 * - 通常手: ポン・大明槓・暗槓・加槓は完成メンツ1つとして数える。北抜きは数えない。
 * - 七対子・国士無双: ポン・カンがある場合は不可(IMPOSSIBLE_SHANTEN)。
 *   北抜きは公開副露ではないため妨げない。
 *
 * 北の扱い:
 * - 手牌に残っている北は通常の字牌として扱う(対子・刻子・七対子の対子・国士の么九牌に使える)。
 * - 北抜き済みの北は手牌に含まれないため計算対象外。
 *
 * 手牌枚数: 13枚(ツモ前)・14枚(ツモ後)の両方に対応する。
 */

import type { Meld } from "./meld";
import type { Tile } from "./tile";

export const TILE_KIND_COUNT = 34;

/** その手役が成立し得ない場合に返すシャンテン数(十分大きな値) */
export const IMPOSSIBLE_SHANTEN = 99;

const MAN_OFFSET = 0;
const PIN_OFFSET = 9;
const SOU_OFFSET = 18;
const HONOR_OFFSET = 27;

/** 么九牌(国士無双の構成牌)の34種インデックス。三麻でも13種すべて存在する。 */
const YAOCHUU_INDICES = [
  MAN_OFFSET, // 1萬
  MAN_OFFSET + 8, // 9萬
  PIN_OFFSET, // 1筒
  PIN_OFFSET + 8, // 9筒
  SOU_OFFSET, // 1索
  SOU_OFFSET + 8, // 9索
  HONOR_OFFSET, // 東
  HONOR_OFFSET + 1, // 南
  HONOR_OFFSET + 2, // 西
  HONOR_OFFSET + 3, // 北
  HONOR_OFFSET + 4, // 白
  HONOR_OFFSET + 5, // 發
  HONOR_OFFSET + 6, // 中
] as const;

/** 牌を34種インデックス(萬0-8 / 筒9-17 / 索18-26 / 字27-33)へ変換する。 */
export function tileToKindIndex(tile: Tile): number {
  switch (tile.suit) {
    case "man":
      if (tile.value !== 1 && tile.value !== 9) {
        throw new Error(`sanma has no man ${tile.value} tile: ${tile.id}`);
      }
      return MAN_OFFSET + tile.value - 1;
    case "pin":
      return PIN_OFFSET + tile.value - 1;
    case "sou":
      return SOU_OFFSET + tile.value - 1;
    case "honor":
      if (tile.value > 7) {
        throw new Error(`invalid honor tile value: ${tile.value}`);
      }
      return HONOR_OFFSET + tile.value - 1;
  }
}

function toKindCounts(tiles: readonly Tile[]): number[] {
  if (tiles.length > 14) {
    throw new Error(`hand must be 14 tiles or fewer: ${tiles.length}`);
  }
  const counts = new Array<number>(TILE_KIND_COUNT).fill(0);
  for (const tile of tiles) {
    const index = tileToKindIndex(tile);
    const next = (counts[index] ?? 0) + 1;
    if (next > 4) {
      throw new Error(`more than 4 tiles of the same kind: ${tile.suit} ${tile.value}`);
    }
    counts[index] = next;
  }
  return counts;
}

/** 完成メンツとして数える副露数(北抜きは含めない) */
function countMeldSets(melds: readonly Meld[]): number {
  return melds.filter((meld) => meld.type !== "kita").length;
}

/** 順子(i, i+1, i+2)を始められるインデックスか。三麻では筒子・索子の1〜7のみ。 */
function canStartSequence(index: number): boolean {
  return (
    (index >= PIN_OFFSET && index <= PIN_OFFSET + 6) ||
    (index >= SOU_OFFSET && index <= SOU_OFFSET + 6)
  );
}

/** 両面・辺張ターツ(i, i+1)を始められるインデックスか(筒子・索子の1〜8)。 */
function canStartRyanmen(index: number): boolean {
  return (
    (index >= PIN_OFFSET && index <= PIN_OFFSET + 7) ||
    (index >= SOU_OFFSET && index <= SOU_OFFSET + 7)
  );
}

/**
 * 通常手(4メンツ1雀頭)のシャンテン数。
 * 副露(北抜き以外)は完成メンツとして数える。
 */
export function calculateStandardShanten(
  tiles: readonly Tile[],
  melds: readonly Meld[] = [],
): number {
  const counts = toKindCounts(tiles);
  const meldSets = countMeldSets(melds);
  if (meldSets > 4) {
    throw new Error(`too many melds: ${meldSets}`);
  }
  const maxBlocks = 4 - meldSets;
  let best = 8;

  const adjust = (index: number, delta: number): void => {
    counts[index] = (counts[index] ?? 0) + delta;
  };

  const evaluate = (sets: number, partials: number, hasPair: boolean): void => {
    const shanten = 8 - 2 * (meldSets + sets) - partials - (hasPair ? 1 : 0);
    if (shanten < best) {
      best = shanten;
    }
  };

  const search = (start: number, sets: number, partials: number, hasPair: boolean): void => {
    evaluate(sets, partials, hasPair);
    let index = start;
    while (index < TILE_KIND_COUNT && (counts[index] ?? 0) === 0) {
      index++;
    }
    if (index >= TILE_KIND_COUNT) {
      return;
    }
    const count = counts[index] ?? 0;

    // この牌種をこれ以上ブロックに使わない(浮き牌として残す)
    search(index + 1, sets, partials, hasPair);

    if (sets < maxBlocks) {
      // 刻子
      if (count >= 3) {
        adjust(index, -3);
        search(index, sets + 1, partials, hasPair);
        adjust(index, 3);
      }
      // 順子(筒子・索子のみ)
      if (
        canStartSequence(index) &&
        (counts[index + 1] ?? 0) > 0 &&
        (counts[index + 2] ?? 0) > 0
      ) {
        adjust(index, -1);
        adjust(index + 1, -1);
        adjust(index + 2, -1);
        search(index, sets + 1, partials, hasPair);
        adjust(index, 1);
        adjust(index + 1, 1);
        adjust(index + 2, 1);
      }
    }

    // 雀頭
    if (count >= 2 && !hasPair) {
      adjust(index, -2);
      search(index, sets, partials, true);
      adjust(index, 2);
    }

    if (sets + partials < maxBlocks) {
      // 対子ターツ(刻子の種)
      if (count >= 2) {
        adjust(index, -2);
        search(index, sets, partials + 1, hasPair);
        adjust(index, 2);
      }
      // 両面・辺張ターツ
      if (canStartRyanmen(index) && (counts[index + 1] ?? 0) > 0) {
        adjust(index, -1);
        adjust(index + 1, -1);
        search(index, sets, partials + 1, hasPair);
        adjust(index, 1);
        adjust(index + 1, 1);
      }
      // 嵌張ターツ
      if (canStartSequence(index) && (counts[index + 2] ?? 0) > 0) {
        adjust(index, -1);
        adjust(index + 2, -1);
        search(index, sets, partials + 1, hasPair);
        adjust(index, 1);
        adjust(index + 2, 1);
      }
    }
  };

  search(0, 0, 0, false);
  return best;
}

/**
 * 七対子のシャンテン数。
 * ポン・カンがある場合は成立しない(北抜きのみなら可)。
 * 同種4枚は1対子としてしか数えない(七対子は7種の対子が必要)。
 */
export function calculateChiitoitsuShanten(
  tiles: readonly Tile[],
  melds: readonly Meld[] = [],
): number {
  if (countMeldSets(melds) > 0) {
    return IMPOSSIBLE_SHANTEN;
  }
  const counts = toKindCounts(tiles);
  let pairs = 0;
  let kinds = 0;
  for (const count of counts) {
    if (count > 0) {
      kinds++;
    }
    if (count >= 2) {
      pairs++;
    }
  }
  return 6 - pairs + Math.max(0, 7 - kinds);
}

/**
 * 国士無双のシャンテン数。
 * ポン・カンがある場合は成立しない(北抜きのみなら可)。
 * 北は么九牌として数える(三麻でも么九牌は13種存在する)。
 */
export function calculateKokushiShanten(
  tiles: readonly Tile[],
  melds: readonly Meld[] = [],
): number {
  if (countMeldSets(melds) > 0) {
    return IMPOSSIBLE_SHANTEN;
  }
  const counts = toKindCounts(tiles);
  let kinds = 0;
  let hasPair = false;
  for (const index of YAOCHUU_INDICES) {
    const count = counts[index] ?? 0;
    if (count > 0) {
      kinds++;
    }
    if (count >= 2) {
      hasPair = true;
    }
  }
  return 13 - kinds - (hasPair ? 1 : 0);
}

/** 通常手・七対子・国士無双の最小シャンテン数を返す。 */
export function calculateShanten(tiles: readonly Tile[], melds: readonly Meld[] = []): number {
  return Math.min(
    calculateStandardShanten(tiles, melds),
    calculateChiitoitsuShanten(tiles, melds),
    calculateKokushiShanten(tiles, melds),
  );
}

/** テンパイ判定(13枚相当の手牌で使う)。シャンテン数0でtrue。 */
export function isTenpai(tiles: readonly Tile[], melds: readonly Meld[] = []): boolean {
  return calculateShanten(tiles, melds) === 0;
}

/**
 * 和了形判定(14枚相当の手牌で使う)。
 * 通常手・七対子・国士無双のいずれかでシャンテン数-1ならtrue。
 * 七対子・国士は北抜きのみなら可能(他の副露があると不可)。
 */
export function isWinningHand(tiles: readonly Tile[], melds: readonly Meld[] = []): boolean {
  return calculateShanten(tiles, melds) === -1;
}

/** 国士無双の和了形か。北ロン制限(北ロンは国士のみ)の判定に使う。 */
export function isKokushiWinningHand(
  tiles: readonly Tile[],
  melds: readonly Meld[] = [],
): boolean {
  return calculateKokushiShanten(tiles, melds) === -1;
}
