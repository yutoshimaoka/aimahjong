import { describe, expect, it } from "vitest";
import {
  createAnkan,
  createDaiminkan,
  createKakan,
  createKita,
  createPon,
  type Meld,
} from "../../../src/domain/mahjong/meld";
import {
  IMPOSSIBLE_SHANTEN,
  calculateChiitoitsuShanten,
  calculateKokushiShanten,
  calculateShanten,
  calculateStandardShanten,
  isTenpai,
} from "../../../src/domain/mahjong/shanten";
import { createTile, type Tile } from "../../../src/domain/mahjong/tile";
import { hand } from "../../helpers/handNotation";

const haku = (copyIndex: number) => createTile({ suit: "honor", value: 5, copyIndex });

const ponHaku = (): Meld =>
  createPon({
    handTiles: [haku(0), haku(1)],
    calledTile: haku(2),
    fromPlayerId: "p1",
    turn: 1,
  });

describe("T019: 通常手のシャンテン数", () => {
  it("和了形の通常手が -1 になる", () => {
    expect(calculateStandardShanten(hand("p1 p2 p3 p4 p5 p6 p7 p8 p9 s1 s1 s1 s9 s9"))).toBe(-1);
  });

  it("通常手テンパイが 0 になる", () => {
    expect(calculateStandardShanten(hand("p1 p2 p3 p4 p5 p6 p7 p8 p9 s1 s1 s9 s9"))).toBe(0);
  });

  it("通常手1シャンテンが 1 になる", () => {
    expect(calculateStandardShanten(hand("p1 p2 p3 p4 p5 p6 p7 p8 s2 s3 s9 s9 z1"))).toBe(1);
  });

  it("通常手2シャンテンが 2 になる", () => {
    expect(calculateStandardShanten(hand("p1 p2 p3 p4 p5 p6 p7 p8 s2 s3 s9 z1 z2"))).toBe(2);
  });

  it("副露1つありの通常手テンパイを判定できる", () => {
    const tiles = hand("p1 p2 p3 p4 p5 p6 p7 p8 s9 s9");
    expect(calculateStandardShanten(tiles, [ponHaku()])).toBe(0);
    expect(isTenpai(tiles, [ponHaku()])).toBe(true);
  });

  it("ポン・カン(大明槓・暗槓・加槓)を完成メンツとして扱う", () => {
    const tiles = hand("p1 p2 p3 p4 p5 p6 p7 p8 s9 s9");
    const pon = ponHaku();
    const melds: Meld[] = [
      pon,
      createDaiminkan({
        handTiles: [haku(0), haku(1), haku(2)],
        calledTile: haku(3),
        fromPlayerId: "p1",
        turn: 1,
      }),
      createAnkan({ handTiles: [haku(0), haku(1), haku(2), haku(3)], turn: 1 }),
      createKakan({ pon, addedTile: haku(3), turn: 2 }),
    ];
    for (const meld of melds) {
      expect(calculateStandardShanten(tiles, [meld])).toBe(0);
    }
  });

  it("北抜きは完成メンツとして扱わない", () => {
    const tiles = hand("p1 p2 p3 p4 p5 p6 p7 p8 s9 s9");
    const kita = createKita({ tile: createTile({ suit: "honor", value: 4, copyIndex: 0 }), turn: 1 });
    // 北抜きはメンツに数えないため、10枚手牌では2シャンテン扱いになる
    expect(calculateStandardShanten(tiles, [kita])).toBe(2);
    // 同じ手牌でもポンなら完成メンツとして数えテンパイになる
    expect(calculateStandardShanten(tiles, [ponHaku()])).toBe(0);
  });

  it("萬子1・9だけでは順子・ターツを作らない", () => {
    // 1萬と9萬はターツにならないため、3メンツ+雀頭+浮き2枚で1シャンテン
    expect(calculateStandardShanten(hand("m1 m9 p1 p2 p3 p4 p5 p6 p7 p8 p9 s1 s1"))).toBe(1);
    // 萬子は刻子・対子としては使える
    expect(calculateStandardShanten(hand("m1 m1 m1 m9 m9 p1 p2 p3 p4 p5 p6 s1 s1 s1"))).toBe(-1);
  });
});

describe("T019: 七対子のシャンテン数", () => {
  it("七対子和了形が -1 になる", () => {
    expect(
      calculateChiitoitsuShanten(hand("m1 m1 m9 m9 p2 p2 p7 p7 s3 s3 s8 s8 z4 z4")),
    ).toBe(-1);
  });

  it("七対子テンパイが 0 になる", () => {
    expect(
      calculateChiitoitsuShanten(hand("m1 m1 m9 m9 p2 p2 p7 p7 s3 s3 s8 s8 z4")),
    ).toBe(0);
  });

  it("七対子1シャンテンが 1 になる", () => {
    expect(
      calculateChiitoitsuShanten(hand("m1 m1 m9 m9 p2 p2 p7 p7 s3 s3 s8 z4 z5")),
    ).toBe(1);
  });

  it("副露がある場合、七対子は不可(北抜きのみなら可)", () => {
    const tiles = hand("m1 m1 m9 m9 p2 p2 p7 p7 s3 s3");
    expect(calculateChiitoitsuShanten(tiles, [ponHaku()])).toBe(IMPOSSIBLE_SHANTEN);
    const kita = createKita({ tile: createTile({ suit: "honor", value: 4, copyIndex: 0 }), turn: 1 });
    expect(calculateChiitoitsuShanten(tiles, [kita])).toBeLessThan(IMPOSSIBLE_SHANTEN);
  });

  it("同種4枚は1対子としてしか数えない", () => {
    // 5筒4枚は対子1つ扱い: 対子5種+5筒重複2枚 → 2シャンテン
    expect(
      calculateChiitoitsuShanten(hand("p5 p5 p5 p5 m1 m1 m9 m9 s3 s3 s8 s8 z1")),
    ).toBe(2);
  });
});

describe("T019: 国士無双のシャンテン数", () => {
  it("国士無双和了形が -1 になる", () => {
    expect(
      calculateKokushiShanten(hand("m1 m1 m9 p1 p9 s1 s9 z1 z2 z3 z4 z5 z6 z7")),
    ).toBe(-1);
  });

  it("国士無双13面待ちテンパイが 0 になる", () => {
    expect(calculateKokushiShanten(hand("m1 m9 p1 p9 s1 s9 z1 z2 z3 z4 z5 z6 z7"))).toBe(0);
  });

  it("国士無双単騎待ちテンパイが 0 になる", () => {
    // 中(z7)欠けの12種+1萬対子
    expect(calculateKokushiShanten(hand("m1 m1 m9 p1 p9 s1 s9 z1 z2 z3 z4 z5 z6"))).toBe(0);
  });

  it("国士無双1シャンテンが 1 になる", () => {
    // 11種+対子+不要牌(5筒)
    expect(calculateKokushiShanten(hand("m1 m1 m9 p1 p9 s1 s9 z1 z2 z3 z4 z5 p5"))).toBe(1);
  });

  it("北を国士無双の么九牌として扱う", () => {
    // 北(z4)を含む13種で13面待ちテンパイ
    expect(calculateKokushiShanten(hand("m1 m9 p1 p9 s1 s9 z1 z2 z3 z4 z5 z6 z7"))).toBe(0);
    // 北を非么九牌(5筒)に置き換えると1シャンテンに落ちる
    expect(calculateKokushiShanten(hand("m1 m9 p1 p9 s1 s9 z1 z2 z3 p5 z5 z6 z7"))).toBe(1);
  });

  it("副露がある場合、国士無双は不可(北抜きのみなら可)", () => {
    const tiles = hand("m1 m9 p1 p9 s1 s9 z1 z2 z3 z4");
    expect(calculateKokushiShanten(tiles, [ponHaku()])).toBe(IMPOSSIBLE_SHANTEN);
    const kita = createKita({ tile: createTile({ suit: "honor", value: 4, copyIndex: 0 }), turn: 1 });
    expect(calculateKokushiShanten(tiles, [kita])).toBeLessThan(IMPOSSIBLE_SHANTEN);
  });
});

describe("T019: calculateShanten / isTenpai 共通仕様", () => {
  it("calculateShanten は通常手・七対子・国士の最小値を返す", () => {
    // 七対子テンパイの手: 通常手では3シャンテンだが全体では0
    const chiitoiHand = hand("m1 m1 m9 m9 p2 p2 p7 p7 s3 s3 s8 s8 z4");
    expect(calculateStandardShanten(chiitoiHand)).toBeGreaterThan(0);
    expect(calculateShanten(chiitoiHand)).toBe(0);

    // 国士13面待ちの手: 通常手・七対子では遠いが全体では0
    const kokushiHand = hand("m1 m9 p1 p9 s1 s9 z1 z2 z3 z4 z5 z6 z7");
    expect(calculateStandardShanten(kokushiHand)).toBeGreaterThan(0);
    expect(calculateChiitoitsuShanten(kokushiHand)).toBeGreaterThan(0);
    expect(calculateShanten(kokushiHand)).toBe(0);
  });

  it("isTenpai はシャンテン0のとき true、1以上で false", () => {
    expect(isTenpai(hand("p1 p2 p3 p4 p5 p6 p7 p8 p9 s1 s1 s9 s9"))).toBe(true);
    expect(isTenpai(hand("p1 p2 p3 p4 p5 p6 p7 p8 s2 s3 s9 s9 z1"))).toBe(false);
  });

  it("赤5筒・赤5索は通常の5として扱う", () => {
    const withRed = hand("p3 p4 p5r p6 p7 p8 p9 s4 s5r s6 s9 s9 s9 z1");
    const withoutRed = hand("p3 p4 p5 p6 p7 p8 p9 s4 s5 s6 s9 s9 s9 z1");
    expect(calculateShanten(withRed)).toBe(calculateShanten(withoutRed));
    // 345p 678p 456s 999s の4メンツ完成 + 9筒/東の単騎選択 → テンパイ(0)
    expect(calculateShanten(withRed)).toBe(0);
  });

  it("13枚手牌でも14枚手牌でもエラーにならない", () => {
    expect(() => calculateShanten(hand("p1 p2 p3 p4 p5 p6 p7 p8 p9 s1 s1 s9 s9"))).not.toThrow();
    expect(() =>
      calculateShanten(hand("p1 p2 p3 p4 p5 p6 p7 p8 p9 s1 s1 s1 s9 s9")),
    ).not.toThrow();
    // 副露がある場合の10枚・11枚にも対応
    expect(() =>
      calculateShanten(hand("p1 p2 p3 p4 p5 p6 p7 p8 s9 s9"), [ponHaku()]),
    ).not.toThrow();
    // 15枚以上はエラー
    expect(() =>
      calculateShanten(hand("p1 p2 p3 p4 p5 p6 p7 p8 p9 s1 s1 s1 s9 s9 z1")),
    ).toThrow();
  });

  it("不正な萬子2〜8が渡された場合はエラーにする(方針: 無効牌として握り潰さない)", () => {
    // createTileは萬子2〜8を生成できないため、生オブジェクトで不正牌を再現する
    const invalidMan5 = { id: "man-5-0", suit: "man", value: 5 } as Tile;
    expect(() => calculateShanten([invalidMan5])).toThrow();
    expect(() => calculateStandardShanten([invalidMan5])).toThrow();
    expect(() => calculateChiitoitsuShanten([invalidMan5])).toThrow();
    expect(() => calculateKokushiShanten([invalidMan5])).toThrow();
  });
});
