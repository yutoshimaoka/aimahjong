import { describe, expect, it } from "vitest";
import {
  countKita,
  countOpenMelds,
  createAnkan,
  createDaiminkan,
  createKakan,
  createKita,
  createPon,
  isKanMeld,
  isKitaMeld,
  isOpenMeld,
  meldContainsTileKind,
} from "../../../src/domain/mahjong/meld";
import { createTile, type Tile } from "../../../src/domain/mahjong/tile";

const sou7 = (copyIndex: number) => createTile({ suit: "sou", value: 7, copyIndex });
const pin5 = (copyIndex: number, isRed = false) =>
  createTile({ suit: "pin", value: 5, copyIndex, isRed });
const north = (copyIndex: number) => createTile({ suit: "honor", value: 4, copyIndex });
const haku = (copyIndex: number) => createTile({ suit: "honor", value: 5, copyIndex });

describe("T007: 副露モデル", () => {
  it("ポンを表現できる", () => {
    const pon = createPon({
      handTiles: [sou7(0), sou7(1)],
      calledTile: sou7(2),
      fromPlayerId: "player-cpu-1",
      turn: 3,
    });
    expect(pon.type).toBe("pon");
    expect(pon.tiles).toHaveLength(3);
    expect(pon.fromPlayerId).toBe("player-cpu-1");
    expect(pon.calledTile?.id).toBe(sou7(2).id);
    expect(pon.turn).toBe(3);
    expect(pon.id).toBeTruthy();
  });

  it("赤ドラ込みでもポンできる(赤と通常牌は同種扱い)", () => {
    const pon = createPon({
      handTiles: [pin5(0, true), pin5(1)],
      calledTile: pin5(2),
      fromPlayerId: "player-cpu-2",
      turn: 5,
    });
    expect(pon.tiles.some((tile: Tile) => tile.isRed === true)).toBe(true);
  });

  it("大明槓を表現できる", () => {
    const kan = createDaiminkan({
      handTiles: [sou7(0), sou7(1), sou7(2)],
      calledTile: sou7(3),
      fromPlayerId: "player-human",
      turn: 7,
    });
    expect(kan.type).toBe("daiminkan");
    expect(kan.tiles).toHaveLength(4);
    expect(isKanMeld(kan)).toBe(true);
  });

  it("暗槓を表現できる(鳴き元情報を持たない)", () => {
    const kan = createAnkan({
      handTiles: [haku(0), haku(1), haku(2), haku(3)],
      turn: 4,
    });
    expect(kan.type).toBe("ankan");
    expect(kan.tiles).toHaveLength(4);
    expect(kan.fromPlayerId).toBeUndefined();
    expect(kan.calledTile).toBeUndefined();
    expect(isKanMeld(kan)).toBe(true);
  });

  it("加槓を表現できる(ポンの鳴き元情報を引き継ぐ)", () => {
    const pon = createPon({
      handTiles: [sou7(0), sou7(1)],
      calledTile: sou7(2),
      fromPlayerId: "player-cpu-1",
      turn: 3,
    });
    const kakan = createKakan({ pon, addedTile: sou7(3), turn: 8 });
    expect(kakan.type).toBe("kakan");
    expect(kakan.tiles).toHaveLength(4);
    expect(kakan.fromPlayerId).toBe("player-cpu-1");
    expect(kakan.turn).toBe(8);
    expect(isKanMeld(kakan)).toBe(true);
  });

  it("北抜きを表現できる(北以外は不可)", () => {
    const kita = createKita({ tile: north(0), turn: 2 });
    expect(kita.type).toBe("kita");
    expect(kita.tiles).toHaveLength(1);
    expect(isKitaMeld(kita)).toBe(true);
    expect(() => createKita({ tile: haku(0), turn: 2 })).toThrow();
  });

  it("北抜き枚数を管理できる", () => {
    const melds = [
      createKita({ tile: north(0), turn: 1 }),
      createKita({ tile: north(1), turn: 4 }),
      createPon({
        handTiles: [sou7(0), sou7(1)],
        calledTile: sou7(2),
        fromPlayerId: "p2",
        turn: 5,
      }),
    ];
    expect(countKita(melds)).toBe(2);
  });

  it("副露回数を数えられる(暗槓・北抜きは公開副露に含めない)", () => {
    const pon = createPon({
      handTiles: [sou7(0), sou7(1)],
      calledTile: sou7(2),
      fromPlayerId: "p2",
      turn: 2,
    });
    const ankan = createAnkan({ handTiles: [haku(0), haku(1), haku(2), haku(3)], turn: 3 });
    const daiminkan = createDaiminkan({
      handTiles: [pin5(1), pin5(2), pin5(3)],
      calledTile: pin5(0, true),
      fromPlayerId: "p3",
      turn: 4,
    });
    const kita = createKita({ tile: north(0), turn: 5 });

    expect(isOpenMeld(pon)).toBe(true);
    expect(isOpenMeld(ankan)).toBe(false);
    expect(isOpenMeld(kita)).toBe(false);
    expect(countOpenMelds([pon, ankan, daiminkan, kita])).toBe(2);
  });

  it("ドラポン・ドラカン判定に使える(牌種を含むか判定できる)", () => {
    const pon = createPon({
      handTiles: [pin5(0, true), pin5(1)],
      calledTile: pin5(2),
      fromPlayerId: "p2",
      turn: 6,
    });
    expect(meldContainsTileKind(pon, { suit: "pin", value: 5 })).toBe(true);
    expect(meldContainsTileKind(pon, { suit: "sou", value: 5 })).toBe(false);
  });

  it("不正な副露は生成できない", () => {
    // 牌種が混ざるポン
    expect(() =>
      createPon({
        handTiles: [sou7(0), pin5(0)],
        calledTile: sou7(1),
        fromPlayerId: "p2",
        turn: 1,
      }),
    ).toThrow();
    // 同一物理牌の重複
    expect(() =>
      createPon({
        handTiles: [sou7(0), sou7(0)],
        calledTile: sou7(1),
        fromPlayerId: "p2",
        turn: 1,
      }),
    ).toThrow();
    // ポン以外からの加槓
    const ankan = createAnkan({ handTiles: [haku(0), haku(1), haku(2), haku(3)], turn: 2 });
    expect(() => createKakan({ pon: ankan, addedTile: haku(0), turn: 3 })).toThrow();
    // 不正なturn
    expect(() => createKita({ tile: north(0), turn: 0 })).toThrow();
  });
});
