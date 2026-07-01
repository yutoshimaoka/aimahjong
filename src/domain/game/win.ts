/**
 * T020 Part 1: 和了判定
 * (和了形・ツモ/ロン可否・フリテン・北ロン制限・ダブロン候補・WinResult土台)
 *
 * 役判定(T021)・ドラ計算(T022)・点数計算(T023)はまだ行わないため、
 * canTsumo / canRon は「和了形であること」のみを判定する(役なしでもtrue)。
 * 役なし和了の禁止はT021で canTsumo / canRon に組み込む。
 *
 * 三麻ルール:
 * - 北でロンできるのは国士無双のみ(北は抜きドラのため)
 * - ダブロンあり(getRonCandidates が最大2人を返す。点数移動はT023)
 */

import type { Meld } from "../mahjong/meld";
import { isClaimedDiscard } from "../mahjong/discard";
import { isKokushiWinningHand, isWinningHand } from "../mahjong/shanten";
import { isNorthTile, isSameTileKind, type Tile } from "../mahjong/tile";
import {
  getPlayerById,
  type GameState,
  type WinMethod,
  type WinResult,
} from "./state";

/** 副露メンツ数(北抜きを除く)。手牌の期待枚数の算出に使う */
function countMeldSets(melds: readonly Meld[]): number {
  return melds.filter((meld) => meld.type !== "kita").length;
}

/**
 * ツモ和了可能か。
 * 自分のツモ直後(phase "discard"・手番・lastDrawnTileあり)で、
 * 14枚相当の手牌が和了形ならtrue。役の有無は判定しない(T021)。
 */
export function canTsumo(state: GameState, playerId: string): boolean {
  if (
    state.phase !== "discard" ||
    state.currentPlayerId !== playerId ||
    state.lastDrawnTile === undefined
  ) {
    return false;
  }
  const player = getPlayerById(state, playerId);
  if (player.hand.length !== 14 - 3 * countMeldSets(player.melds)) {
    return false;
  }
  return isWinningHand(player.hand, player.melds);
}

/**
 * フリテン判定(MVP: 現物フリテンのみ)。
 * 自分の河にロン対象牌と同種の牌があればフリテン。
 * 鳴かれた牌(claimedByPlayerId付き)も自分が切った牌として対象に含める。
 *
 * TODO(T021以降): 厳密な現物フリテンは「待ち牌のいずれか」が河にある場合だが、
 *                 MVPではロン対象牌そのものとの河照合のみ行う
 * TODO(T021以降): 同巡内フリテン(他家の和了牌見逃し後、自分の次のツモまでロン不可)
 * TODO(T021以降): リーチ後の見逃しフリテン(リーチ後に見逃すと以降ロン不可)
 */
export function isFuriten(state: GameState, playerId: string, winningTile: Tile): boolean {
  const player = getPlayerById(state, playerId);
  return player.discards.some((discard) => isSameTileKind(discard.tile, winningTile));
}

/**
 * ロン和了可能か。
 * 直前打牌(lastDiscard)を手牌13枚相当に加えて和了形になり、
 * フリテンでなく、北ロン制限(国士のみ)を満たす場合にtrue。
 * 役の有無は判定しない(T021)。
 */
export function canRon(state: GameState, playerId: string): boolean {
  if (state.phase !== "draw" && state.phase !== "call_selection") {
    return false;
  }
  const last = state.lastDiscard;
  if (last === undefined || last.playerId === playerId) {
    return false;
  }
  // 鳴かれた牌はロン不可(鳴き成立時はlastDiscard自体が消えるが、河の記録でも防ぐ)
  const discarder = getPlayerById(state, last.playerId);
  const record = discarder.discards.find((discard) => discard.tile.id === last.tile.id);
  if (record !== undefined && isClaimedDiscard(record)) {
    return false;
  }
  const player = getPlayerById(state, playerId);
  if (player.hand.length !== 13 - 3 * countMeldSets(player.melds)) {
    return false;
  }
  const handWithWinningTile = [...player.hand, last.tile];
  if (isNorthTile(last.tile)) {
    // 北ロンは国士無双のみ(三麻ルール)
    if (!isKokushiWinningHand(handWithWinningTile, player.melds)) {
      return false;
    }
  } else if (!isWinningHand(handWithWinningTile, player.melds)) {
    return false;
  }
  return !isFuriten(state, playerId, last.tile);
}

/**
 * 直前打牌にロン可能なプレイヤーIDを座席順ですべて返す(ダブロン対応)。
 * 三麻では最大2人。実際のダブロン点数移動はT023で扱う。
 */
export function getRonCandidates(state: GameState): string[] {
  return state.players.filter((player) => canRon(state, player.id)).map((player) => player.id);
}

export type CreateWinResultParams = {
  readonly method: WinMethod;
  readonly winnerPlayerIds: readonly string[];
  readonly winningTile: Tile;
  /** ロンの放銃者。ツモでは指定しない */
  readonly loserPlayerId?: string;
};

/**
 * 和了結果(WinResult)の土台を作る。
 * 役・翻数・点数移動はT021〜T023で追加するため、scoreChangesは空配列。
 * 親が和了者に含まれる場合は連荘(dealerContinues = true)とする。
 */
export function createWinResult(state: GameState, params: CreateWinResultParams): WinResult {
  const { method, winnerPlayerIds, winningTile, loserPlayerId } = params;

  if (winnerPlayerIds.length === 0) {
    throw new Error("win result requires at least one winner");
  }
  if (new Set(winnerPlayerIds).size !== winnerPlayerIds.length) {
    throw new Error("winner player ids must be unique");
  }
  for (const winnerId of winnerPlayerIds) {
    getPlayerById(state, winnerId);
  }
  if (method === "tsumo") {
    if (winnerPlayerIds.length !== 1) {
      throw new Error("tsumo win must have exactly one winner");
    }
    if (loserPlayerId !== undefined) {
      throw new Error("tsumo win must not have a loser");
    }
  } else {
    if (loserPlayerId === undefined) {
      throw new Error("ron win requires loserPlayerId");
    }
    getPlayerById(state, loserPlayerId);
    if (winnerPlayerIds.includes(loserPlayerId)) {
      throw new Error("loser must not be a winner");
    }
    if (winnerPlayerIds.length > 2) {
      throw new Error("sanma allows at most two ron winners");
    }
  }

  return {
    type: "win",
    method,
    winnerPlayerIds,
    ...(loserPlayerId !== undefined ? { loserPlayerId } : {}),
    winningTile,
    roundWind: state.roundWind,
    roundNumber: state.roundNumber,
    honba: state.honba,
    // 点数計算(T023)まで空配列
    scoreChanges: [],
    dealerContinues: winnerPlayerIds.includes(state.dealerPlayerId),
  };
}
