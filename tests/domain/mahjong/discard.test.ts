import { describe, expect, it } from "vitest";
import {
  addDiscard,
  createDiscard,
  findRiichiDeclarationDiscard,
  isRiichiDeclarationDiscard,
  type Discard,
} from "../../../src/domain/mahjong/discard";
import { createTile } from "../../../src/domain/mahjong/tile";

const tile = (copyIndex: number) => createTile({ suit: "sou", value: 7, copyIndex });

describe("T006: 捨て牌モデル", () => {
  it("捨て牌をターン順に保持できる", () => {
    let river: Discard[] = [];
    river = addDiscard(river, createDiscard({ tile: tile(0), isTedashi: true, turn: 1 }));
    river = addDiscard(river, createDiscard({ tile: tile(1), isTedashi: false, turn: 2 }));
    river = addDiscard(river, createDiscard({ tile: tile(2), isTedashi: true, turn: 3 }));
    expect(river.map((discard) => discard.turn)).toEqual([1, 2, 3]);
  });

  it("ターンが逆行する捨て牌は追加できない", () => {
    const river = [createDiscard({ tile: tile(0), isTedashi: true, turn: 5 })];
    expect(() =>
      addDiscard(river, createDiscard({ tile: tile(1), isTedashi: true, turn: 4 })),
    ).toThrow();
  });

  it("手出し・ツモ切りを区別できる", () => {
    const tedashi = createDiscard({ tile: tile(0), isTedashi: true, turn: 1 });
    const tsumogiri = createDiscard({ tile: tile(1), isTedashi: false, turn: 2 });
    expect(tedashi.isTedashi).toBe(true);
    expect(tsumogiri.isTedashi).toBe(false);
  });

  it("リーチ宣言牌を識別できる", () => {
    const normal = createDiscard({ tile: tile(0), isTedashi: true, turn: 1 });
    const riichi = createDiscard({
      tile: tile(1),
      isTedashi: true,
      turn: 6,
      isRiichiDeclarationTile: true,
    });
    expect(isRiichiDeclarationDiscard(normal)).toBe(false);
    expect(isRiichiDeclarationDiscard(riichi)).toBe(true);

    const river = [normal, riichi];
    expect(findRiichiDeclarationDiscard(river)).toBe(riichi);
    expect(findRiichiDeclarationDiscard([normal])).toBeUndefined();
  });

  it("不正なターンの捨て牌は生成できない", () => {
    expect(() => createDiscard({ tile: tile(0), isTedashi: true, turn: 0 })).toThrow();
    expect(() => createDiscard({ tile: tile(0), isTedashi: true, turn: 1.5 })).toThrow();
  });
});
