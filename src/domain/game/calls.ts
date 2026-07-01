/**
 * T012: 北抜き / T013: ポン / T014: カン(暗槓・大明槓・加槓) / T015: チー不可
 *
 * 三麻の鳴き処理。ロン判定・嶺上開花・槍槓は未実装(T020以降)。
 *
 * 北について:
 * - 北は抜きドラとして扱う(ドラ加算はT022で実装)。
 * - 北ロンは国士無双のみ可能。ロン判定自体がT020のため、ここでは実装せず
 *   コメントとテスト方針のみ残す(tests/domain/game/calls.test.ts 参照)。
 *
 * 鳴き受付ウィンドウ:
 * - discardTile が state.lastDiscard を設定し、次の drawTile で閉じる。
 * - ポン・大明槓はこのウィンドウ内(phase "draw" かつ lastDiscard あり)でのみ可能。
 * - 北抜き・暗槓・加槓は自分のツモ後(phase "discard" かつ lastDrawnTile あり)にのみ可能。
 */

import { claimDiscard } from "../mahjong/discard";
import {
  createAnkan,
  createDaiminkan,
  createKakan,
  createKita,
  createPon,
  type Meld,
} from "../mahjong/meld";
import type { Player } from "../mahjong/player";
import { isNorthTile, isSameTileKind, type Tile } from "../mahjong/tile";
import { getPlayerById, updatePlayer, type GameState } from "./state";

function findSameKindTiles(hand: readonly Tile[], kind: Tile): Tile[] {
  return hand.filter((tile) => isSameTileKind(tile, kind));
}

/** 自分のツモ後のアクション(北抜き・暗槓・加槓)が可能な状態か */
function isOwnTurnActionWindow(state: GameState, playerId: string): boolean {
  return (
    state.phase === "discard" &&
    state.currentPlayerId === playerId &&
    state.lastDrawnTile !== undefined
  );
}

function assertOwnTurnActionWindow(state: GameState, playerId: string, action: string): void {
  if (!isOwnTurnActionWindow(state, playerId)) {
    throw new Error(
      `cannot ${action}: not ${playerId}'s post-draw action window (phase=${state.phase})`,
    );
  }
}

/** 他家の打牌への鳴き(ポン・大明槓)が可能な状態か */
function isClaimWindow(state: GameState, playerId: string): boolean {
  return (
    state.phase === "draw" &&
    state.lastDiscard !== undefined &&
    state.lastDiscard.playerId !== playerId
  );
}

// ---------------------------------------------------------------------------
// 共通基盤: 一発消去・嶺上補充・カンドラ
// ---------------------------------------------------------------------------

/**
 * 嶺上補充が可能か。山が空のときは王牌へ補充できない(海底をずらせない)ため、
 * カン・北抜きはできない(T017で追加した制限)。
 */
export function canDrawRinshan(state: GameState): boolean {
  return state.deadWall.length > 0 && state.wall.length > 0;
}

function assertCanDrawRinshan(state: GameState, action: string): void {
  if (!canDrawRinshan(state)) {
    throw new Error(`cannot ${action}: no rinshan replacement available (wall is empty)`);
  }
}

/**
 * 鳴き(ポン・カン・北抜き)発生時に全員の一発を消す。
 * 自分の暗槓・加槓・北抜きでも自身を含む全員の一発が消える(標準ルール)。
 */
export function clearIppatsuForAll(state: GameState): GameState {
  if (!state.players.some((player) => player.isIppatsuActive === true)) {
    return state;
  }
  return {
    ...state,
    players: state.players.map((player) =>
      player.isIppatsuActive === true ? { ...player, isIppatsuActive: false } : player,
    ),
  };
}

/**
 * 嶺上牌(補充牌)を1枚引く。手牌への追加は呼び出し側で行う。
 * 王牌を14枚に保つため、山の末尾から1枚を王牌プールへ補充する
 * (ツモ可能な山が1枚減り、海底がずれる)。山が空の場合は補充しない。
 */
export function drawRinshanTile(state: GameState): { state: GameState; tile: Tile } {
  const tile = state.deadWall[0];
  if (tile === undefined) {
    throw new Error("cannot draw rinshan tile: dead wall pool is empty");
  }
  const replenish = state.wall[state.wall.length - 1];
  const wall = state.wall.slice(0, Math.max(0, state.wall.length - 1));
  const deadWall =
    replenish !== undefined
      ? [...state.deadWall.slice(1), replenish]
      : state.deadWall.slice(1);
  return { state: { ...state, wall, deadWall }, tile };
}

/**
 * カンドラ表示牌を1枚めくる(裏ドラ表示牌も同時に確定する)。
 * 王牌内の位置規約は wall.ts と同じ(未公開分を先頭から順に公開)。
 */
export function revealKanDoraIndicator(state: GameState): GameState {
  const dora = state.hiddenDoraIndicators[0];
  const ura = state.hiddenUraDoraIndicators[0];
  if (dora === undefined || ura === undefined) {
    throw new Error("cannot reveal kan dora: no hidden indicators left");
  }
  return {
    ...state,
    doraIndicators: [...state.doraIndicators, dora],
    uraDoraIndicators: [...state.uraDoraIndicators, ura],
    hiddenDoraIndicators: state.hiddenDoraIndicators.slice(1),
    hiddenUraDoraIndicators: state.hiddenUraDoraIndicators.slice(1),
  };
}

/** カン・北抜き共通の後処理: 嶺上補充して手牌に加え、引いた牌を直前ツモ牌にする */
function drawRinshanIntoHand(state: GameState, playerId: string): GameState {
  const { state: afterDraw, tile } = drawRinshanTile(state);
  const withTile = updatePlayer(afterDraw, playerId, (player) => ({
    ...player,
    hand: [...player.hand, tile],
  }));
  return { ...withTile, lastDrawnTile: tile, phase: "discard" };
}

// ---------------------------------------------------------------------------
// T012: 北抜き
// ---------------------------------------------------------------------------

/** 手牌に北があれば北抜き可能(手番・phaseの検証は declareKita 側で行う) */
export function canDeclareKita(player: Player): boolean {
  return player.hand.some(isNorthTile);
}

/**
 * 北抜きを宣言する。
 * 北を手牌から抜いて kita meld として記録し(公開副露数には含めない)、
 * kitaCount を増やして嶺上牌を1枚補充する。
 */
export function declareKita(state: GameState, playerId: string, tileId: string): GameState {
  assertOwnTurnActionWindow(state, playerId, "declare kita");
  assertCanDrawRinshan(state, "declare kita");
  const player = getPlayerById(state, playerId);
  const tile = player.hand.find((candidate) => candidate.id === tileId);
  if (tile === undefined) {
    throw new Error(`tile not in hand: ${tileId}`);
  }
  if (!isNorthTile(tile)) {
    throw new Error(`kita requires a north tile: ${tileId}`);
  }
  const meld = createKita({ tile, turn: state.turn });
  const withMeld = updatePlayer(state, playerId, (current) => ({
    ...current,
    hand: current.hand.filter((candidate) => candidate.id !== tileId),
    melds: [...current.melds, meld],
    kitaCount: current.kitaCount + 1,
  }));
  return drawRinshanIntoHand(clearIppatsuForAll(withMeld), playerId);
}

// ---------------------------------------------------------------------------
// T013: ポン
// ---------------------------------------------------------------------------

/** 他家の直前打牌と同種の牌を2枚以上持っていればポン可能 */
export function canPon(state: GameState, playerId: string): boolean {
  if (!isClaimWindow(state, playerId)) {
    return false;
  }
  const last = state.lastDiscard;
  if (last === undefined) {
    return false;
  }
  const player = getPlayerById(state, playerId);
  if (player.isRiichi) {
    return false;
  }
  return findSameKindTiles(player.hand, last.tile).length >= 2;
}

/**
 * ポンを宣言する。
 * 手牌の同種2枚 + 直前打牌で pon meld を作り(公開副露)、
 * 打牌者の河の該当牌を「鳴かれた」状態にして、手番をポンしたプレイヤーへ移す。
 */
export function declarePon(state: GameState, playerId: string): GameState {
  if (!canPon(state, playerId)) {
    throw new Error(`cannot pon: ${playerId}`);
  }
  const last = state.lastDiscard;
  if (last === undefined) {
    throw new Error("cannot pon: no claimable discard");
  }
  const player = getPlayerById(state, playerId);
  const [first, second] = findSameKindTiles(player.hand, last.tile);
  if (first === undefined || second === undefined) {
    throw new Error("cannot pon: not enough matching tiles");
  }
  const meld = createPon({
    handTiles: [first, second],
    calledTile: last.tile,
    fromPlayerId: last.playerId,
    turn: state.turn,
  });
  const removedIds = new Set([first.id, second.id]);
  let next = updatePlayer(state, playerId, (current) => ({
    ...current,
    hand: current.hand.filter((candidate) => !removedIds.has(candidate.id)),
    melds: [...current.melds, meld],
  }));
  next = updatePlayer(next, last.playerId, (current) => ({
    ...current,
    discards: claimDiscard(current.discards, last.tile.id, playerId),
  }));
  const { lastDiscard, ...rest } = next;
  return clearIppatsuForAll({ ...rest, currentPlayerId: playerId, phase: "discard" });
}

// ---------------------------------------------------------------------------
// T014: カン
// ---------------------------------------------------------------------------

/** 手牌に同一牌種4枚があれば暗槓可能(自分のツモ後のみ) */
export function canAnkan(state: GameState, playerId: string): boolean {
  if (!isOwnTurnActionWindow(state, playerId) || !canDrawRinshan(state)) {
    return false;
  }
  const player = getPlayerById(state, playerId);
  return player.hand.some((tile) => findSameKindTiles(player.hand, tile).length >= 4);
}

/**
 * 暗槓を宣言する。手牌から同種4枚を削除して ankan meld を追加し
 * (公開副露数には含めない)、カンドラを1枚めくって嶺上牌を補充する。
 */
export function declareAnkan(state: GameState, playerId: string, tileId: string): GameState {
  assertOwnTurnActionWindow(state, playerId, "declare ankan");
  assertCanDrawRinshan(state, "declare ankan");
  const player = getPlayerById(state, playerId);
  const tile = player.hand.find((candidate) => candidate.id === tileId);
  if (tile === undefined) {
    throw new Error(`tile not in hand: ${tileId}`);
  }
  const [t0, t1, t2, t3] = findSameKindTiles(player.hand, tile);
  if (t0 === undefined || t1 === undefined || t2 === undefined || t3 === undefined) {
    throw new Error(`cannot ankan: need 4 tiles of the same kind as ${tileId}`);
  }
  const meld = createAnkan({ handTiles: [t0, t1, t2, t3], turn: state.turn });
  const removedIds = new Set([t0.id, t1.id, t2.id, t3.id]);
  const withMeld = updatePlayer(state, playerId, (current) => ({
    ...current,
    hand: current.hand.filter((candidate) => !removedIds.has(candidate.id)),
    melds: [...current.melds, meld],
  }));
  return drawRinshanIntoHand(revealKanDoraIndicator(clearIppatsuForAll(withMeld)), playerId);
}

/** 他家の直前打牌と同種の牌を3枚持っていれば大明槓可能 */
export function canDaiminkan(state: GameState, playerId: string): boolean {
  if (!isClaimWindow(state, playerId) || !canDrawRinshan(state)) {
    return false;
  }
  const last = state.lastDiscard;
  if (last === undefined) {
    return false;
  }
  const player = getPlayerById(state, playerId);
  if (player.isRiichi) {
    return false;
  }
  return findSameKindTiles(player.hand, last.tile).length >= 3;
}

/**
 * 大明槓を宣言する。手牌の同種3枚 + 直前打牌で daiminkan meld を作り(公開副露)、
 * 打牌者の河の該当牌を「鳴かれた」状態にし、手番をカンしたプレイヤーへ移して
 * カンドラを1枚めくり嶺上牌を補充する。
 */
export function declareDaiminkan(state: GameState, playerId: string): GameState {
  if (!canDaiminkan(state, playerId)) {
    throw new Error(`cannot daiminkan: ${playerId}`);
  }
  const last = state.lastDiscard;
  if (last === undefined) {
    throw new Error("cannot daiminkan: no claimable discard");
  }
  const player = getPlayerById(state, playerId);
  const [t0, t1, t2] = findSameKindTiles(player.hand, last.tile);
  if (t0 === undefined || t1 === undefined || t2 === undefined) {
    throw new Error("cannot daiminkan: not enough matching tiles");
  }
  const meld = createDaiminkan({
    handTiles: [t0, t1, t2],
    calledTile: last.tile,
    fromPlayerId: last.playerId,
    turn: state.turn,
  });
  const removedIds = new Set([t0.id, t1.id, t2.id]);
  let next = updatePlayer(state, playerId, (current) => ({
    ...current,
    hand: current.hand.filter((candidate) => !removedIds.has(candidate.id)),
    melds: [...current.melds, meld],
  }));
  next = updatePlayer(next, last.playerId, (current) => ({
    ...current,
    discards: claimDiscard(current.discards, last.tile.id, playerId),
  }));
  const { lastDiscard, ...rest } = next;
  const claimed: GameState = { ...rest, currentPlayerId: playerId, phase: "discard" };
  return drawRinshanIntoHand(revealKanDoraIndicator(clearIppatsuForAll(claimed)), playerId);
}

function findKakanTarget(
  player: Player,
  tile: Tile,
): Meld | undefined {
  return player.melds.find((meld) => {
    const base = meld.tiles[0];
    return meld.type === "pon" && base !== undefined && isSameTileKind(base, tile);
  });
}

/** 自分のポンと同種の牌を手牌に持っていれば加槓可能(自分のツモ後のみ) */
export function canKakan(state: GameState, playerId: string): boolean {
  if (!isOwnTurnActionWindow(state, playerId) || !canDrawRinshan(state)) {
    return false;
  }
  const player = getPlayerById(state, playerId);
  return player.hand.some((tile) => findKakanTarget(player, tile) !== undefined);
}

/**
 * 加槓を宣言する。手牌の1枚を既存のポンに加えて kakan meld へ差し替え
 * (公開副露のまま)、カンドラを1枚めくり嶺上牌を補充する。
 * 槍槓(加槓へのロン)はT020以降で実装する。
 */
export function declareKakan(state: GameState, playerId: string, tileId: string): GameState {
  assertOwnTurnActionWindow(state, playerId, "declare kakan");
  assertCanDrawRinshan(state, "declare kakan");
  const player = getPlayerById(state, playerId);
  const tile = player.hand.find((candidate) => candidate.id === tileId);
  if (tile === undefined) {
    throw new Error(`tile not in hand: ${tileId}`);
  }
  const pon = findKakanTarget(player, tile);
  if (pon === undefined) {
    throw new Error(`cannot kakan: no matching pon for ${tileId}`);
  }
  const kakan = createKakan({ pon, addedTile: tile, turn: state.turn });
  const withMeld = updatePlayer(state, playerId, (current) => ({
    ...current,
    hand: current.hand.filter((candidate) => candidate.id !== tileId),
    melds: current.melds.map((meld) => (meld.id === pon.id ? kakan : meld)),
  }));
  return drawRinshanIntoHand(revealKanDoraIndicator(clearIppatsuForAll(withMeld)), playerId);
}

// ---------------------------------------------------------------------------
// T015: チー不可
// ---------------------------------------------------------------------------

/**
 * 三麻ではチーは存在しない。常に false を返す。
 * チー実行関数は存在せず、MeldType にも "chi" はない。
 * 副露ファクトリ(meld.ts)は同種牌のみ受け付けるため、
 * 順子の副露は型レベル・実行時の両方で作成できない。
 * CPU AI(T025〜)もこのモジュール経由でしか鳴けないため、CPUもチーできない。
 */
export function canChi(): false {
  return false;
}
