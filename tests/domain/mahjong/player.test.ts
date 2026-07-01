import { describe, expect, it } from "vitest";
import {
  SANMA_INITIAL_SCORE,
  createPlayer,
  isCpuPlayer,
  isHumanPlayer,
} from "../../../src/domain/mahjong/player";

describe("T005: プレイヤーモデル", () => {
  it("人間プレイヤーとCPUプレイヤーを生成できる", () => {
    const human = createPlayer({
      id: "p1",
      name: "あなた",
      type: "human",
      characterId: "char-1",
    });
    const cpu = createPlayer({
      id: "p2",
      name: "CPUミオ",
      type: "cpu",
      characterId: "char-2",
    });
    expect(isHumanPlayer(human)).toBe(true);
    expect(isCpuPlayer(human)).toBe(false);
    expect(isCpuPlayer(cpu)).toBe(true);
    expect(isHumanPlayer(cpu)).toBe(false);
  });

  it("点数を保持できる(デフォルトは三麻初期点数)", () => {
    const player = createPlayer({ id: "p1", name: "A", type: "human", characterId: "c1" });
    expect(player.score).toBe(SANMA_INITIAL_SCORE);
    expect(SANMA_INITIAL_SCORE).toBe(35000);

    const custom = createPlayer({
      id: "p2",
      name: "B",
      type: "cpu",
      characterId: "c2",
      score: 28000,
    });
    expect(custom.score).toBe(28000);
  });

  it("手牌・河・副露を保持できる(初期状態は空)", () => {
    const player = createPlayer({ id: "p1", name: "A", type: "human", characterId: "c1" });
    expect(player.hand).toEqual([]);
    expect(player.discards).toEqual([]);
    expect(player.melds).toEqual([]);
    expect(player.kitaCount).toBe(0);
    expect(player.isRiichi).toBe(false);
  });

  it("親を判定できる", () => {
    const dealer = createPlayer({
      id: "p1",
      name: "A",
      type: "human",
      characterId: "c1",
      isDealer: true,
    });
    const nonDealer = createPlayer({ id: "p2", name: "B", type: "cpu", characterId: "c2" });
    expect(dealer.isDealer).toBe(true);
    expect(nonDealer.isDealer).toBe(false);
  });

  it("不正なプレイヤーは生成できない", () => {
    expect(() =>
      createPlayer({ id: "", name: "A", type: "human", characterId: "c1" }),
    ).toThrow();
    expect(() =>
      createPlayer({ id: "p1", name: "A", type: "human", characterId: "c1", score: 1.5 }),
    ).toThrow();
  });
});
