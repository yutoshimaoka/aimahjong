/**
 * T009: 東風戦の開始
 * 3人(human×1, cpu×2)を生成し、山生成・配牌・ドラ表示牌設定を行い、
 * 東1局・親の手番(phase: "draw")から対局を開始する。
 */

import { createPlayer, type Player } from "../mahjong/player";
import {
  createSanmaTileSet,
  createWall,
  getAllDoraIndicators,
  getAllUraDoraIndicators,
  getRinshanTiles,
  shuffleTiles,
  type Rng,
} from "../mahjong/wall";
import type { GameState } from "./state";

export const SANMA_PLAYER_COUNT = 3;
export const INITIAL_HAND_SIZE = 13;

export type PlayerSeed = {
  readonly id?: string;
  readonly name?: string;
  readonly characterId?: string;
};

export type StartEastGameParams = {
  readonly matchId?: string;
  readonly human?: PlayerSeed;
  readonly cpus?: readonly [PlayerSeed, PlayerSeed];
  /** 親の座席 (players配列のindex)。デフォルトは0(human)。 */
  readonly dealerIndex?: 0 | 1 | 2;
  /** シャッフル用乱数。テストでは決定的な実装を注入する。 */
  readonly rng?: Rng;
};

function generateMatchId(): string {
  const random = Math.floor(Math.random() * 36 ** 6).toString(36);
  return `match-${Date.now().toString(36)}-${random}`;
}

export function startEastGame(params: StartEastGameParams = {}): GameState {
  const {
    matchId = generateMatchId(),
    human = {},
    cpus = [{}, {}],
    dealerIndex = 0,
    rng = Math.random,
  } = params;

  const seeds = [
    {
      id: human.id ?? "player-human",
      name: human.name ?? "あなた",
      type: "human" as const,
      characterId: human.characterId ?? "character-human",
    },
    {
      id: cpus[0].id ?? "player-cpu-1",
      name: cpus[0].name ?? "CPU 1",
      type: "cpu" as const,
      characterId: cpus[0].characterId ?? "character-cpu-1",
    },
    {
      id: cpus[1].id ?? "player-cpu-2",
      name: cpus[1].name ?? "CPU 2",
      type: "cpu" as const,
      characterId: cpus[1].characterId ?? "character-cpu-2",
    },
  ];

  if (new Set(seeds.map((seed) => seed.id)).size !== SANMA_PLAYER_COUNT) {
    throw new Error("player ids must be unique");
  }

  const shuffled = shuffleTiles(createSanmaTileSet(), rng);
  const wall = createWall(shuffled);

  const players: Player[] = seeds.map((seed, index) => {
    const base = createPlayer({ ...seed, isDealer: index === dealerIndex });
    const hand = wall.drawPile.slice(
      index * INITIAL_HAND_SIZE,
      (index + 1) * INITIAL_HAND_SIZE,
    );
    return { ...base, hand };
  });

  const dealer = players[dealerIndex];
  if (dealer === undefined) {
    throw new Error(`invalid dealer index: ${dealerIndex}`);
  }

  // 王牌14枚を「嶺上プール4枚 + ドラ/裏ドラ表示牌(公開1組・未公開4組)」に分けて保持する
  const allDoraIndicators = getAllDoraIndicators(wall);
  const allUraDoraIndicators = getAllUraDoraIndicators(wall);

  return {
    matchId,
    players,
    wall: wall.drawPile.slice(SANMA_PLAYER_COUNT * INITIAL_HAND_SIZE),
    deadWall: getRinshanTiles(wall),
    doraIndicators: allDoraIndicators.slice(0, 1),
    uraDoraIndicators: allUraDoraIndicators.slice(0, 1),
    hiddenDoraIndicators: allDoraIndicators.slice(1),
    hiddenUraDoraIndicators: allUraDoraIndicators.slice(1),
    currentPlayerId: dealer.id,
    dealerPlayerId: dealer.id,
    roundWind: "east",
    roundNumber: 1,
    honba: 0,
    riichiSticks: 0,
    turn: 1,
    phase: "draw",
  };
}
