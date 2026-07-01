/**
 * T016: リーチ
 *
 * リーチ可能条件:
 * - 門前である(ポン・大明槓・加槓なし。暗槓・北抜きは可)
 * - 現在手番で phase が "discard"(ツモ直後)
 * - まだリーチしていない
 * - 点数が1000点以上ある
 * - 手牌がツモ後の14枚相当である(暗槓等がある場合は 14 - 3×副露メンツ数)
 * - いずれかの打牌後に13枚相当でテンパイになる
 *
 * 宣言時の処理:
 * - 宣言牌を打牌し、河の捨て牌に isRiichiDeclarationTile を付ける
 * - 点数から1000点を引き、riichiSticks(供託)を1増やす
 * - isRiichi = true、riichiTurn を記録、isIppatsuActive = true
 *
 * 一発の消滅はリーチ者自身の次の打牌(turn.ts)と
 * 鳴き発生時の clearIppatsuForAll(calls.ts)で処理する。
 */

import type { Meld } from "../mahjong/meld";
import { isMenzen, type Player } from "../mahjong/player";
import { isTenpai } from "../mahjong/shanten";
import { tileKindKey, type Tile } from "../mahjong/tile";
import { getPlayerById, updatePlayer, type GameState } from "./state";
import { discardTile } from "./turn";

/** リーチ供託の点数 */
export const RIICHI_STICK_COST = 1000;

/** ツモ後の手牌枚数(副露メンツ1つにつき3枚減る。北抜きは減らない) */
function expectedPostDrawHandSize(melds: readonly Meld[]): number {
  const meldSets = melds.filter((meld) => meld.type !== "kita").length;
  return 14 - 3 * meldSets;
}

/**
 * リーチ宣言牌の候補を列挙する。
 * 14枚相当の手牌から1枚切った13枚相当がテンパイになる牌を返す。
 * 門前でない、または手牌枚数がツモ後相当でない場合は空配列。
 */
export function findRiichiDiscardCandidates(player: Player): Tile[] {
  if (!isMenzen(player)) {
    return [];
  }
  if (player.hand.length !== expectedPostDrawHandSize(player.melds)) {
    return [];
  }
  // 同種牌は結果が同じなので牌種単位でキャッシュする
  const cache = new Map<string, boolean>();
  return player.hand.filter((tile) => {
    const key = tileKindKey(tile);
    const cached = cache.get(key);
    if (cached !== undefined) {
      return cached;
    }
    const rest = player.hand.filter((candidate) => candidate.id !== tile.id);
    const result = isTenpai(rest, player.melds);
    cache.set(key, result);
    return result;
  });
}

/** リーチ宣言が可能か */
export function canDeclareRiichi(state: GameState, playerId: string): boolean {
  if (
    state.phase !== "discard" ||
    state.currentPlayerId !== playerId ||
    state.lastDrawnTile === undefined
  ) {
    return false;
  }
  // 残りツモがない場合はリーチ不可(T017で追加)。
  // MVPでは wall.length > 0 を最低条件とし、厳密な
  // 「自分のツモ番が残っているか」の判定は後続タスクで検討する。
  if (state.wall.length === 0) {
    return false;
  }
  const player = getPlayerById(state, playerId);
  if (player.isRiichi) {
    return false;
  }
  if (player.score < RIICHI_STICK_COST) {
    return false;
  }
  return findRiichiDiscardCandidates(player).length > 0;
}

/**
 * リーチを宣言し、指定牌を宣言牌として打牌する。
 * 宣言牌はテンパイを維持できる候補牌でなければならない。
 */
export function declareRiichi(
  state: GameState,
  playerId: string,
  discardTileId: string,
): GameState {
  if (!canDeclareRiichi(state, playerId)) {
    throw new Error(`cannot declare riichi: ${playerId}`);
  }
  const player = getPlayerById(state, playerId);
  const candidates = findRiichiDiscardCandidates(player);
  if (!candidates.some((tile) => tile.id === discardTileId)) {
    throw new Error(`not a riichi discard candidate: ${discardTileId}`);
  }

  const turnAtDeclaration = state.turn;
  const discarded = discardTile(state, discardTileId, { isRiichiDeclaration: true });
  const withRiichi = updatePlayer(discarded, playerId, (current) => ({
    ...current,
    score: current.score - RIICHI_STICK_COST,
    isRiichi: true,
    riichiTurn: turnAtDeclaration,
    isIppatsuActive: true,
  }));
  return { ...withRiichi, riichiSticks: withRiichi.riichiSticks + 1 };
}
