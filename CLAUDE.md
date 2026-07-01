# CLAUDE.md - Mahjong Reading Trainer

三人麻雀ベースの麻雀WEBゲーム。主目的は「麻雀ゲーム」であり、危険牌検知が差別化機能。
完全な仕様はリポジトリ内の `DESIGN.md`(UI・体験設計) / `tasks.md`(タスク一覧)を参照。
このファイルはリポジトリ内での実装判断の基準と、仕様の空白を埋めたデフォルト値を記録する。

## 確定ルール(三麻)

| ルール | 設定 |
|---|---|
| 北抜き | あり |
| 北ロン | 国士無双のみ可能 |
| チー | 不可(実装しない) |
| 萬子 | 1萬・9萬のみ(2〜8萬除外、計108牌) |
| ツモ損 | なし |
| 点数 | 雀魂三麻ベース、ツモ損なしに調整 |
| 途中流局 | 九種九牌あり |
| ダブロン | あり |
| 責任払い / ローカル役 | なし |

## 採用デフォルト仕様(仕様書に未記載のため補完・確定済み)

- **初期点数: 35,000点**(`SANMA_INITIAL_SCORE`)
- **赤ドラ: 赤5筒×1・赤5索×1、赤5萬はなし**(`DEFAULT_RED_FIVES`。生成関数の引数で変更可)
- **王牌は14枚**(嶺上牌4枚、ドラ表示牌は最大5枚。裏ドラ表示牌も同数)
- **配牌は各13枚**。親も13枚で開始し、第1ツモから打牌する
- **巡目(turn)は手番が親へ一周して戻ったときに+1**(副露による手番スキップ対応は将来調整)
- **MeldTypeは `"pon" | "daiminkan" | "ankan" | "kakan" | "kita"`**(大明槓は `daiminkan`)
- **副露回数(`countOpenMelds`)はポン・大明槓・加槓のみ**を数える(暗槓・北抜きは含めない)
- **`Player.drawCount`**: 局内の通常ツモ回数(嶺上ツモは含めない)。九種九牌の第1ツモ判定に使用。局開始・次局開始で0
- **点数移動なしは `scoreChanges: []`** で表現する(全員0を明示しない)

## Dealing Policy

All players are dealt 13 tiles at the start of a round.

Even the dealer starts with 13 tiles.
The dealer draws the first tile through the normal draw flow.

This keeps the turn flow consistent:

draw -> action -> discard -> next player

## Dead Wall / Rinshan Policy

GameState.deadWall is treated as a rinshan and replacement tile pool.

Dora indicators and ura dora indicators are stored separately from deadWall to avoid tile double ownership.

When a rinshan tile is consumed by kita or kan, one tile is moved from the end of the live wall into the deadWall as replacement if the live wall still has tiles.

Kan dora indicators are revealed immediately after any kan in the MVP.

Discarded tiles claimed by pon or daiminkan remain in the river and receive claimedByPlayerId instead of being removed from the river.

## Shanten Policy(T019で確定)

- シャンテン計算は牌を**34種インデックス配列**に変換して行う(後続の和了判定・役判定との接続を優先)
- 萬子2〜8のインデックスは三麻では常に0。該当牌が入力された場合は**エラーを投げる**(無効牌として握り潰さない)
- 順子・ターツ判定は筒子・索子のみ(萬子順子は判定しない)
- 通常手はポン・大明槓・暗槓・加槓を完成メンツ1つとして数える。北抜きは数えない
- 七対子・国士無双は「ポン・カンがある場合」不可(`IMPOSSIBLE_SHANTEN = 99` を返す)。**北抜きのみなら可**
- 手牌に残った北は通常の字牌として扱う(国士の么九牌・対子・刻子に使用可)
- 赤5は通常の5として扱う
- 13枚・14枚どちらの手牌でも計算できる(副露があれば10枚・11枚なども可)

## Riichi Policy(T016で確定)

- リーチ条件: 門前(ポン・大明槓・加槓なし。**暗槓・北抜きは門前を崩さない**)+ 現在手番 + phase `"discard"`(ツモ直後)+ 未リーチ + 点数1000点以上 + ツモ後14枚相当(副露メンツ1つにつき-3枚)+ いずれかの打牌後に13枚相当テンパイ
- リーチ宣言は宣言牌の打牌と同時に行い(`declareRiichi`)、河の捨て牌に `isRiichiDeclarationTile` を付ける
- 宣言時: 点数-1000(`RIICHI_STICK_COST`)、`riichiSticks`+1、`isRiichi=true`、`riichiTurn`記録、`isIppatsuActive=true`
- リーチ後の打牌はツモ切りのみ(`discardTile` が強制。宣言打牌は対象外)
- 一発の消滅: リーチ者自身の次の打牌(`discardTile`)、または鳴き発生(`clearIppatsuForAll`。ポン・カン・北抜きすべて、自分の暗槓含む)。和了判定での一発役加算はT021
- リーチ後の暗槓の待ち変化チェック(送りカン禁止)は未実装(T020以降の課題)

## Exhaustive Draw Policy(T017で確定)

- 荒牌流局は「phase `"draw"` かつ `wall.length === 0`」で成立する(`isExhaustiveDraw`)
- 流局時のテンパイ判定は13枚相当(13 - 3×副露メンツ数。北抜きは数えない)のみ受け付け、14枚相当などの不正状態は**エラーを投げる**(安全側)
- ノーテン罰符は総額3,000点。テンパイ1人: ノーテン2人が各1,500点払い / テンパイ2人: ノーテン1人が3,000点払い / 全員テンパイ・全員ノーテンは移動なし
- 親テンパイで連荘、親ノーテンで親流れ。**どちらでも本場は+1**
- 供託リーチ棒(`riichiSticks`)は次局へ持ち越す(回収はT023の和了処理で実装)
- 局結果は `GameState.roundResult`(`RoundResult` 型)に保持し、phase を `"round_result"` にする
- `startNextRound` は東風戦終了なら phase `"match_result"` へ、続行なら新しい山・配牌・ドラで次局開始(点数・riichiSticks・honba維持、手牌・河・副露・リーチ/一発状態リセット)
- 東風戦は東3局まで(`EAST_GAME_FINAL_ROUND = 3`)。東3局の親流れで試合終了、親テンパイ連荘なら続行(`isEastGameComplete`)
- 山0枚のとき: リーチ不可(`canDeclareRiichi`)、カン・北抜き不可(`canDrawRinshan` で嶺上補充できないため)

## Abortive Draw Policy(T018で確定)

- 九種九牌は途中流局として `RoundResult` の判別可能ユニオン(`type: "abortive_draw"`, `reason: "kyuushu_kyuuhai"`)で表現する
- 宣言条件: 自分の第1ツモ直後(phase `"discard"`・手番・`drawCount === 1`)+ 誰も副露していない(**北抜き・暗槓も「一巡の中断」として不可**)+ 14枚の手牌に么九牌9種類以上
- 么九牌は三麻では13種(1萬/9萬/1筒/9筒/1索/9索 + 字牌7種。北を含む)。同種複数枚は1種と数え、赤5は么九牌ではない
- 第1ツモ判定は `Player.drawCount`(通常ツモのみカウント。**嶺上ツモは含めない**)で行う。局開始・次局開始で0にリセット
- 宣言時: 点数移動なし・本場+1・供託持ち越し・**親継続(MVPで統一。後で設定化可能)**・phase `"round_result"`
- 次局へは通常流局と同じく `startNextRound` で進む。親継続のため東3局の九種九牌でも試合は終了しない

## Win Policy(T020 Part 1で確定)

- 和了形判定は `isWinningHand`(`calculateShanten === -1`)。通常手・七対子・国士無双に対応し、七対子・国士は北抜きのみなら可
- `canTsumo` / `canRon` は**和了形のみ**を判定する(役なしでもtrue)。役なし和了の禁止はT021で組み込む
- ツモ条件: 手番・phase `"discard"`・`lastDrawnTile`あり・14枚相当・和了形
- ロン条件: phase `"draw"`/`"call_selection"`・`lastDiscard`あり・打牌者以外・鳴かれていない・13枚相当+打牌で和了形・フリテンでない・北ロン制限
- **北ロンは国士無双のみ**(`isKokushiWinningHand`で判定。北は抜きドラのため)
- フリテンはMVPでは現物のみ: 自分の河にロン対象牌と同種があれば不可(`claimedByPlayerId`付きも対象)。同巡内・リーチ後見逃し・待ち牌全体での判定はTODO(T021以降)
- ダブロンあり: `getRonCandidates` が座席順で最大2人を返す。点数移動はT023
- `WinResult`(`type: "win"`)を `RoundResult` ユニオンに追加。`createWinResult` が土台を作る(`scoreChanges` はT023まで空配列、親和了なら `dealerContinues = true`)。`endRoundByWin` はT023で実装

## RoundResult Policy(T017/T018/T020で確定)

`GameState.roundResult` は判別可能ユニオン。phase `"round_result"` / `"match_result"` の間のみ保持し、`startNextRound` でクリアする。

| type | 用途 | 主なフィールド |
|---|---|---|
| `exhaustive_draw` | 荒牌流局(T017) | `tenpaiPlayerIds`, `notenPlayerIds`, `dealerContinues` |
| `abortive_draw` | 途中流局(T018) | `reason: "kyuushu_kyuuhai"`, `declarerPlayerId`, `dealerContinues`(MVPは常にtrue) |
| `win` | 和了(T020 Part 1で型のみ) | `method`, `winnerPlayerIds`, `loserPlayerId?`, `winningTile` |

共通: `roundWind`, `roundNumber`, `honba`(増加前), `scoreChanges`, `dealerContinues`

## 鳴き・王牌の実装規約(T012〜T015で確定)

- **鳴き受付ウィンドウ**: `discardTile` が `state.lastDiscard` を設定し、次の `drawTile` で閉じる。ポン・大明槓はこのウィンドウ内(phase `"draw"`)でのみ可能
- **自分のツモ後アクション**: 北抜き・暗槓・加槓は「自分の手番 + phase `"discard"` + `lastDrawnTile` あり」でのみ可能(ポン直後は不可)
- **鳴かれた捨て牌は河に残す**: `Discard.claimedByPlayerId` を付けて記録(牌の実体は鳴き主の副露へ移動。現物・フリテン判定用)
- **王牌の状態表現**: `GameState.deadWall` は嶺上・補充プール(初期4枚)。ドラ/裏ドラ表示牌は `doraIndicators` / `uraDoraIndicators`(公開済み)と `hiddenDoraIndicators` / `hiddenUraDoraIndicators`(未公開)で別管理。合計は常に王牌14枚相当
- **嶺上補充**: 嶺上牌を1枚引くたびに山の末尾から王牌プールへ1枚補充する(ツモ可能な山が1枚減り、海底がずれる)。これにより北抜き4回+カン4回でも嶺上が尽きない
- **カンドラ公開タイミング**: MVPでは暗槓・大明槓・加槓いずれも宣言直後に即公開(「明カンは打牌後めくり」ルールは採用しない簡略化)
- **嶺上開花・槍槓**: 和了形判定はT020 Part 1済み。役・点数への組み込みはT021〜T023
- **北ロン(国士のみ)**: `canRon` + `isKokushiWinningHand` で判定済み(T020 Part 1)

## ディレクトリ構成

```
src/
  domain/
    mahjong/   # 牌・山・プレイヤー・捨て牌・副露・シャンテン(牌レベルのモデル)
    game/      # 対局状態・東風戦開始・ツモ/打牌・鳴き・リーチ・流局・和了判定
    risk/      # (予定) 危険度検知エンジン
    characters/ # (予定) キャラクター
tests/         # Vitestテスト(src構成をミラー)
```

主要モジュール: `mahjong/shanten.ts`(T019) / `game/riichi.ts`(T016) / `game/round.ts`(T017/T018) / `game/win.ts`(T020 Part 1)

## 技術原則

- 麻雀ロジック・危険度ロジックをUI(Reactコンポーネント)に書かない
- ドメインロジックは純粋関数で実装し、状態更新は不変(immutable)に行う
- TypeScript strict(`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` 含む)を維持する
- UIより先にロジックをVitestでテスト可能にする
- MVPでは放銃率を表示しない(危険度0〜100スコアとラベルで表現)

## 実装進捗

- 完了: T003(牌) / T004(牌山) / T005(プレイヤー) / T006(捨て牌) / T007(副露) / T008(対局状態) / T009(東風戦開始) / T010(ツモ) / T011(打牌) / T012(北抜き) / T013(ポン) / T014(カン) / T015(チー不可) / T019(シャンテン ※先行) / T016(リーチ) / T017(流局) / T018(九種九牌) / T020 Part 1(和了形・ツモ/ロン可否・フリテン・北ロン制限・ダブロン候補)
- 未実装: 役判定(T021)、ドラ計算(T022)、点数計算・供託回収・endRoundByWin(T023)、CPU AI、危険度エンジン、UI全般
