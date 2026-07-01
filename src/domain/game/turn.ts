/**
 * T010: ツモ処理 / T011: 打牌処理
 * 和了判定・ロン/ポン/カン判定はまだ行わない(T012以降)。
 */

import { addDiscard, createDiscard } from "../mahjong/discard";
import { getCurrentPlayer, getNextPlayerId, updatePlayer, type GameState } from "./state";

/**
 * 現在手番のプレイヤーが山から1枚ツモる。
 * 手牌に追加し、直前ツモ牌を記録して phase を "discard" にする。
 * 鳴き受付ウィンドウ(lastDiscard)はこのツモで閉じる。
 */
export function drawTile(state: GameState): GameState {
  if (state.phase !== "draw") {
    throw new Error(`cannot draw in phase: ${state.phase}`);
  }
  const tile = state.wall[0];
  if (tile === undefined) {
    // 山切れは流局(T017)で処理する。現段階では呼び出し側の責任とする。
    throw new Error("cannot draw: wall is empty");
  }
  const withTile = updatePlayer(state, state.currentPlayerId, (player) => ({
    ...player,
    hand: [...player.hand, tile],
    drawCount: player.drawCount + 1,
  }));
  const { lastDiscard, ...rest } = withTile;
  return {
    ...rest,
    wall: state.wall.slice(1),
    lastDrawnTile: tile,
    phase: "discard",
  };
}

export type DiscardOptions = {
  /**
   * リーチ宣言打牌として扱う(declareRiichiから使用)。
   * 河の捨て牌に isRiichiDeclarationTile を付け、リーチ済みロックの対象外にする。
   */
  readonly isRiichiDeclaration?: boolean;
};

/**
 * 現在手番のプレイヤーが指定牌を打牌する。
 * 手牌から削除して河に追加し、手出し/ツモ切りを記録、
 * 手番を次プレイヤーへ移して phase を "draw" にする。
 * 巡目(turn)は手番が親へ一周して戻るタイミングで+1する。
 * リーチ済みプレイヤーはツモ切り(lastDrawnTile)しか切れない。
 */
export function discardTile(
  state: GameState,
  tileId: string,
  options: DiscardOptions = {},
): GameState {
  if (state.phase !== "discard") {
    throw new Error(`cannot discard in phase: ${state.phase}`);
  }
  const player = getCurrentPlayer(state);
  const tile = player.hand.find((candidate) => candidate.id === tileId);
  if (tile === undefined) {
    throw new Error(`tile not in hand: ${tileId}`);
  }

  const isRiichiDeclaration = options.isRiichiDeclaration === true;
  if (player.isRiichi && !isRiichiDeclaration && state.lastDrawnTile?.id !== tileId) {
    throw new Error("riichi player can only discard the drawn tile (tsumogiri)");
  }

  const isTedashi = state.lastDrawnTile?.id !== tileId;
  const discard = createDiscard({
    tile,
    isTedashi,
    turn: state.turn,
    isRiichiDeclarationTile: isRiichiDeclaration,
  });

  const withDiscard = updatePlayer(state, player.id, (current) => ({
    ...current,
    hand: current.hand.filter((candidate) => candidate.id !== tileId),
    discards: addDiscard(current.discards, discard),
    // リーチ者自身の(宣言後)最初の打牌で一発は消える(ツモ和了判定はこの打牌前に行われる想定)
    ...(current.isRiichi && !isRiichiDeclaration && current.isIppatsuActive === true
      ? { isIppatsuActive: false }
      : {}),
  }));

  const nextPlayerId = getNextPlayerId(state, player.id);
  const nextTurn = nextPlayerId === state.dealerPlayerId ? state.turn + 1 : state.turn;

  // lastDrawnTileをクリアし、鳴き受付ウィンドウ(lastDiscard)を開く
  const { lastDrawnTile, ...rest } = withDiscard;
  return {
    ...rest,
    currentPlayerId: nextPlayerId,
    turn: nextTurn,
    phase: "draw",
    lastDiscard: { playerId: player.id, tile },
  };
}
