import type { GameState } from "../../src/domain/game";
import { createPlayer } from "../../src/domain/mahjong/player";
import { createTile, type Tile, type TileSuit, type TileValue } from "../../src/domain/mahjong/tile";

function fourOf(suit: TileSuit, value: TileValue): Tile[] {
  return [0, 1, 2, 3].map((copyIndex) => createTile({ suit, value, copyIndex }));
}

export type BuildGameStateOptions = Partial<GameState> & {
  /** p0 / p1 / p2 の手牌。プール用デフォルト牌(索1,索2,筒2,筒3,筒4,筒6)とは別の牌種を使うこと */
  readonly hands?: readonly [readonly Tile[], readonly Tile[], readonly Tile[]];
};

/**
 * 鳴きテスト用の決定的なGameStateを構築する。
 * デフォルト: p0(human, 親, 手番) / p1, p2(cpu)、phase "discard"、
 * lastDrawnTile = 手番プレイヤーの手牌末尾(ツモ直後の状態を再現)。
 */
export function buildGameState(options: BuildGameStateOptions = {}): GameState {
  const { hands = [[], [], []], ...overrides } = options;

  const seeds = [
    { id: "p0", name: "あなた", type: "human" as const },
    { id: "p1", name: "CPU 1", type: "cpu" as const },
    { id: "p2", name: "CPU 2", type: "cpu" as const },
  ];
  const players = seeds.map((seed, index) => ({
    ...createPlayer({ ...seed, characterId: `character-${index}`, isDealer: index === 0 }),
    hand: [...(hands[index] ?? [])],
  }));

  const currentPlayerId = overrides.currentPlayerId ?? "p0";
  const phase = overrides.phase ?? "discard";
  const currentHand = players.find((player) => player.id === currentPlayerId)?.hand ?? [];
  const lastDrawnTile =
    phase === "discard" ? currentHand[currentHand.length - 1] : undefined;

  const base: GameState = {
    matchId: "match-test",
    players,
    wall: [...fourOf("sou", 1), ...fourOf("sou", 2)],
    deadWall: fourOf("pin", 2),
    doraIndicators: [createTile({ suit: "pin", value: 3, copyIndex: 0 })],
    uraDoraIndicators: [createTile({ suit: "pin", value: 3, copyIndex: 1 })],
    hiddenDoraIndicators: fourOf("pin", 4),
    hiddenUraDoraIndicators: fourOf("pin", 6),
    currentPlayerId,
    dealerPlayerId: "p0",
    roundWind: "east",
    roundNumber: 1,
    honba: 0,
    riichiSticks: 0,
    turn: 3,
    phase,
    ...(lastDrawnTile !== undefined ? { lastDrawnTile } : {}),
  };
  return { ...base, ...overrides };
}
