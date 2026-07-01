/**
 * T017: 流局(荒牌流局)・次局遷移・東風戦終了判定
 *
 * 流局フロー:
 * 1. 打牌後 phase "draw" で山が空 → isExhaustiveDraw が true
 * 2. endRoundByExhaustiveDraw: テンパイ判定 → ノーテン罰符移動 → 本場+1 →
 *    親継続(連荘)判定 → roundResult を保持して phase "round_result"
 * 3. startNextRound: 東風戦終了なら phase "match_result"、
 *    続行なら新しい山・配牌・ドラで次局を開始する
 *
 * 採用ルール:
 * - ノーテン罰符は総額3,000点(テンパイ1人: 1500×2→3000 / テンパイ2人: 3000→1500×2)
 * - 全員テンパイ・全員ノーテンは点数移動なし
 * - 親テンパイで連荘、親ノーテンで親流れ。どちらでも本場は+1
 * - リーチ棒の供託(riichiSticks)は次局へ持ち越す(回収はT020の和了処理で実装)
 * - 東風戦は東3局まで。東3局で親ノーテン流局(親流れ)なら試合終了
 *
 * 途中流局(九種九牌)はT018で実装する。
 */

import type { Player } from "../mahjong/player";
import { isTenpai } from "../mahjong/shanten";
import { countTerminalHonorKinds } from "../mahjong/tile";
import {
  createSanmaTileSet,
  createWall,
  getAllDoraIndicators,
  getAllUraDoraIndicators,
  getRinshanTiles,
  shuffleTiles,
  type Rng,
} from "../mahjong/wall";
import { INITIAL_HAND_SIZE, SANMA_PLAYER_COUNT } from "./setup";
import {
  getNextPlayerId,
  getPlayerById,
  type AbortiveDrawResult,
  type GameState,
  type RoundResult,
  type ScoreChange,
} from "./state";

/** ノーテン罰符の総額 */
export const NOTEN_PENALTY_TOTAL = 3000;

/** 東風戦の最終局(東3局) */
export const EAST_GAME_FINAL_ROUND = 3;

/** 荒牌流局の状態か(全打牌が終わり、次のツモができない) */
export function isExhaustiveDraw(state: GameState): boolean {
  return state.phase === "draw" && state.wall.length === 0;
}

/**
 * 流局時のテンパイ判定。
 * 13枚相当(13 - 3×副露メンツ数。北抜きは数えない)の手牌のみ受け付け、
 * 14枚相当などの不正状態はエラーにする(握り潰さない安全側の方針)。
 */
export function isPlayerTenpaiAtDraw(player: Player): boolean {
  const meldSets = player.melds.filter((meld) => meld.type !== "kita").length;
  const expected = 13 - 3 * meldSets;
  if (player.hand.length !== expected) {
    throw new Error(
      `cannot judge tenpai for ${player.id}: hand size ${player.hand.length} (expected ${expected})`,
    );
  }
  return isTenpai(player.hand, player.melds);
}

/**
 * ノーテン罰符の点数移動を計算する。
 * 全員テンパイ・全員ノーテンの場合は移動なし(空配列)。
 */
export function calculateNotenPenalty(
  tenpaiPlayerIds: readonly string[],
  notenPlayerIds: readonly string[],
): ScoreChange[] {
  if (tenpaiPlayerIds.length === 0 || notenPlayerIds.length === 0) {
    return [];
  }
  const receivedEach = NOTEN_PENALTY_TOTAL / tenpaiPlayerIds.length;
  const paidEach = NOTEN_PENALTY_TOTAL / notenPlayerIds.length;
  if (!Number.isInteger(receivedEach) || !Number.isInteger(paidEach)) {
    throw new Error("noten penalty must split into integer amounts");
  }
  return [
    ...tenpaiPlayerIds.map((playerId) => ({ playerId, delta: receivedEach })),
    ...notenPlayerIds.map((playerId) => ({ playerId, delta: -paidEach })),
  ];
}

/**
 * 荒牌流局で局を終了する。
 * テンパイ/ノーテン判定 → ノーテン罰符の移動 → 本場+1 → 連荘判定を行い、
 * roundResult を保持して phase を "round_result" にする。
 * 供託リーチ棒(riichiSticks)は持ち越す。
 */
export function endRoundByExhaustiveDraw(state: GameState): GameState {
  if (!isExhaustiveDraw(state)) {
    throw new Error(
      `cannot end round by exhaustive draw: wall=${state.wall.length}, phase=${state.phase}`,
    );
  }

  const tenpaiPlayerIds: string[] = [];
  const notenPlayerIds: string[] = [];
  for (const player of state.players) {
    (isPlayerTenpaiAtDraw(player) ? tenpaiPlayerIds : notenPlayerIds).push(player.id);
  }

  const scoreChanges = calculateNotenPenalty(tenpaiPlayerIds, notenPlayerIds);
  const deltaByPlayerId = new Map(scoreChanges.map((change) => [change.playerId, change.delta]));
  const dealerContinues = tenpaiPlayerIds.includes(state.dealerPlayerId);

  const roundResult: RoundResult = {
    type: "exhaustive_draw",
    roundWind: state.roundWind,
    roundNumber: state.roundNumber,
    honba: state.honba,
    tenpaiPlayerIds,
    notenPlayerIds,
    scoreChanges,
    dealerContinues,
  };

  return {
    ...state,
    players: state.players.map((player) => {
      const delta = deltaByPlayerId.get(player.id) ?? 0;
      return delta === 0 ? player : { ...player, score: player.score + delta };
    }),
    honba: state.honba + 1,
    phase: "round_result",
    roundResult,
  };
}

// ---------------------------------------------------------------------------
// T018: 九種九牌(途中流局)
// ---------------------------------------------------------------------------

/** 九種九牌に必要な么九牌の最低種類数 */
export const KYUUSHU_MIN_TERMINAL_HONOR_KINDS = 9;

/**
 * 九種九牌を宣言できるか。
 * 条件: 自分の第1ツモ直後(phase "discard"・手番・drawCount === 1)で、
 * まだ誰も副露(ポン・カン・北抜き含む)しておらず、
 * 14枚の手牌に么九牌が9種類以上ある。
 */
export function canDeclareKyuushuKyuuhai(state: GameState, playerId: string): boolean {
  if (
    state.phase !== "discard" ||
    state.currentPlayerId !== playerId ||
    state.lastDrawnTile === undefined
  ) {
    return false;
  }
  const player = getPlayerById(state, playerId);
  if (player.drawCount !== 1) {
    return false;
  }
  // 鳴き(ポン・カン)はもちろん、北抜き・暗槓も「一巡が中断された」扱いで不可
  if (state.players.some((candidate) => candidate.melds.length > 0)) {
    return false;
  }
  if (player.hand.length !== 14) {
    return false;
  }
  return countTerminalHonorKinds(player.hand) >= KYUUSHU_MIN_TERMINAL_HONOR_KINDS;
}

/**
 * 九種九牌を宣言して途中流局にする。
 * 点数移動なし・本場+1・供託持ち越し・親継続(MVP)で phase を "round_result" にする。
 * 次局へは通常流局と同じく startNextRound で進む。
 */
export function declareKyuushuKyuuhai(state: GameState, playerId: string): GameState {
  if (!canDeclareKyuushuKyuuhai(state, playerId)) {
    throw new Error(`cannot declare kyuushu kyuuhai: ${playerId}`);
  }
  const roundResult: AbortiveDrawResult = {
    type: "abortive_draw",
    reason: "kyuushu_kyuuhai",
    declarerPlayerId: playerId,
    roundWind: state.roundWind,
    roundNumber: state.roundNumber,
    honba: state.honba,
    scoreChanges: [],
    // MVPでは九種九牌は親継続で統一する(必要なら後で設定化)
    dealerContinues: true,
  };
  return {
    ...state,
    honba: state.honba + 1,
    phase: "round_result",
    roundResult,
  };
}

/**
 * 東風戦が終了したか。
 * 東3局(最終局)が親流れ(親ノーテン流局)で終わった場合に終了。
 * 東3局で親テンパイ連荘の場合は続行する。
 */
export function isEastGameComplete(state: GameState): boolean {
  if (state.phase === "match_result") {
    return true;
  }
  if (state.phase !== "round_result" || state.roundResult === undefined) {
    return false;
  }
  return state.roundNumber >= EAST_GAME_FINAL_ROUND && !state.roundResult.dealerContinues;
}

export type StartNextRoundParams = {
  /** シャッフル用乱数。テストでは決定的な実装を注入する。 */
  readonly rng?: Rng;
};

/**
 * 次局を開始する。東風戦終了条件を満たす場合は phase "match_result" に遷移する。
 * 続行する場合は新しい山を生成して配牌・ドラ設定を行い、
 * 手牌・河・副露・リーチ/一発状態・lastDrawnTile・lastDiscard をリセットする。
 * 点数・riichiSticks・honba は維持する。
 */
export function startNextRound(state: GameState, params: StartNextRoundParams = {}): GameState {
  const { rng = Math.random } = params;
  if (state.phase !== "round_result" || state.roundResult === undefined) {
    throw new Error(`cannot start next round in phase: ${state.phase}`);
  }
  if (isEastGameComplete(state)) {
    return { ...state, phase: "match_result" };
  }

  const dealerContinues = state.roundResult.dealerContinues;
  const dealerPlayerId = dealerContinues
    ? state.dealerPlayerId
    : getNextPlayerId(state, state.dealerPlayerId);
  const roundNumber = dealerContinues ? state.roundNumber : state.roundNumber + 1;

  const shuffled = shuffleTiles(createSanmaTileSet(), rng);
  const wall = createWall(shuffled);
  const allDoraIndicators = getAllDoraIndicators(wall);
  const allUraDoraIndicators = getAllUraDoraIndicators(wall);

  // riichiTurn / isIppatsuActive は分割代入で取り除いてリセットする
  const players = state.players.map(({ riichiTurn, isIppatsuActive, ...player }, index) => ({
    ...player,
    hand: wall.drawPile.slice(index * INITIAL_HAND_SIZE, (index + 1) * INITIAL_HAND_SIZE),
    discards: [],
    melds: [],
    isDealer: player.id === dealerPlayerId,
    isRiichi: false,
    kitaCount: 0,
    drawCount: 0,
  }));

  return {
    matchId: state.matchId,
    players,
    wall: wall.drawPile.slice(SANMA_PLAYER_COUNT * INITIAL_HAND_SIZE),
    deadWall: getRinshanTiles(wall),
    doraIndicators: allDoraIndicators.slice(0, 1),
    uraDoraIndicators: allUraDoraIndicators.slice(0, 1),
    hiddenDoraIndicators: allDoraIndicators.slice(1),
    hiddenUraDoraIndicators: allUraDoraIndicators.slice(1),
    currentPlayerId: dealerPlayerId,
    dealerPlayerId,
    roundWind: "east",
    roundNumber,
    honba: state.honba,
    riichiSticks: state.riichiSticks,
    turn: 1,
    phase: "draw",
  };
}
