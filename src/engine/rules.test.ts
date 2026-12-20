import { describe, expect, it } from 'vitest'
import { BUILDINGS, MARKET_BUILDING_IDS } from './cards'
import { createGame, undoGame } from './gameState'
import {
  calculateRollIncome,
  getExpectedBuildingIncomePerRound,
  getRecommendedBuildingId,
  passTurn,
  purchaseBuilding,
  purchaseProject,
  rollDice,
} from './rules'
import type { GameState } from './types'

function withCurrentPlayerCoins(state: GameState, coins: number): GameState {
  return {
    ...state,
    phase: 'build',
    players: state.players.map((player, index) =>
      index === state.currentPlayerIndex ? { ...player, coins } : player,
    ),
  }
}

describe('game rules', () => {
  it('uses only faces on a single standard die', () => {
    const values = BUILDINGS.flatMap((card) => card.dice)

    expect(values.every((value) => Number.isInteger(value) && value >= 1 && value <= 6)).toBe(true)
    expect(new Set(values)).toEqual(new Set([1, 2, 3, 4, 5, 6]))
  })

  it('sets the shop card count from the selected town size', () => {
    const setups = [
      { name: 'Aoi', isCpu: false },
      { name: 'Ren', isCpu: false },
    ]
    const small = createGame(setups)
    const medium = createGame(setups, 'medium')
    const large = createGame(setups, 'large')

    expect(MARKET_BUILDING_IDS.small).toHaveLength(8)
    expect(MARKET_BUILDING_IDS.medium).toHaveLength(10)
    expect(MARKET_BUILDING_IDS.large).toHaveLength(12)
    expect(small.supply.library).toBe(0)
    expect(medium.supply.library).toBe(20)
    expect(large.supply.police_box).toBe(20)
  })

  it('pays every player when their park matches a single die', () => {
    const state = createGame([
      { name: 'Aoi', isCpu: false },
      { name: 'Ren', isCpu: false },
    ])

    const result = rollDice(state, 1)

    expect(result.lastRoll?.value).toBe(1)
    expect(result.players.map((player) => player.coins)).toEqual([4, 4])
    expect(result.lastRoll?.income?.map((line) => [line.playerName, line.amount])).toEqual([
      ['Aoi', 1],
      ['Ren', 1],
    ])
    expect(result.phase).toBe('build')
  })

  it('previews base and combo income before rolling', () => {
    const state = createGame([
      { name: 'Aoi', isCpu: false },
      { name: 'Ren', isCpu: false },
    ])
    const player = state.players[0]
    if (!player) {
      throw new Error('test player is missing')
    }
    player.buildings.kindergarten = 1

    const income = calculateRollIncome(state, 1)
    const result = rollDice(state, 1)

    expect(income.map((line) => [
      line.playerName,
      line.sourceId,
      line.baseAmount,
      line.comboAmount,
      line.amount,
    ])).toEqual([
      ['Aoi', 'park', 1, 1, 2],
      ['Ren', 'park', 1, 0, 1],
    ])
    expect(result.lastRoll?.income).toEqual(income)
    expect(result.players.map((entry) => entry.coins)).toEqual([5, 4])
    expect(() => calculateRollIncome(state, 7)).toThrow('1〜6の整数')
  })

  it('recommends the affordable building with the best expected income per coin', () => {
    const state = withCurrentPlayerCoins(
      createGame([
        { name: 'Aoi', isCpu: false },
        { name: 'Ren', isCpu: false },
      ]),
      3,
    )

    expect(getRecommendedBuildingId(state)).toBe('kindergarten')
    expect(getRecommendedBuildingId({
      ...state,
      supply: { ...state.supply, flowerbed: 0 },
    })).not.toBe('flowerbed')
  })

  it('shows expected building income across every player turn in a round', () => {
    const twoPlayers = withCurrentPlayerCoins(
      createGame([
        { name: 'Aoi', isCpu: false },
        { name: 'Ren', isCpu: false },
      ]),
      10,
    )
    const fourPlayers = withCurrentPlayerCoins(
      createGame([
        { name: 'Aoi', isCpu: false },
        { name: 'Ren', isCpu: false },
        { name: 'Mio', isCpu: false },
        { name: 'Sora', isCpu: false },
      ]),
      10,
    )

    expect(getExpectedBuildingIncomePerRound(twoPlayers, 'kindergarten')).toBeCloseTo(1)
    expect(getExpectedBuildingIncomePerRound(fourPlayers, 'kindergarten')).toBeCloseTo(2)
    expect(getExpectedBuildingIncomePerRound(twoPlayers, 'library')).toBe(0)
  })

  it('does not allow buying a facility outside the selected town size', () => {
    const state = withCurrentPlayerCoins(
      createGame([
        { name: 'Aoi', isCpu: false },
        { name: 'Ren', isCpu: false },
      ]),
      10,
    )

    expect(() => purchaseBuilding({
      ...state,
      supply: { ...state.supply, library: 20 },
    }, 'library')).toThrow('この街のお店にありません')
  })

  it('activates the flowerbed only on the current player’s turn and adds its park combo', () => {
    const state = createGame([
      { name: 'Aoi', isCpu: false },
      { name: 'Ren', isCpu: false },
    ])

    const result = rollDice(state, 2)

    expect(result.players.map((player) => player.coins)).toEqual([5, 3])
  })

  it('counts the elementary-school combo once even with duplicate kindergartens', () => {
    const state = createGame([
      { name: 'Aoi', isCpu: false },
      { name: 'Ren', isCpu: false },
    ])
    const player = state.players[0]
    if (!player) {
      throw new Error('test player is missing')
    }
    player.buildings.elementary_school = 1
    player.buildings.kindergarten = 2

    const result = rollDice(state, 3)

    expect(result.players[0]?.coins).toBe(5)
  })

  it('caps the bus-stop combo at one bonus per education facility type', () => {
    const state = createGame([
      { name: 'Aoi', isCpu: false },
      { name: 'Ren', isCpu: false },
    ])
    const player = state.players[0]
    if (!player) {
      throw new Error('test player is missing')
    }
    player.buildings.bus_stop = 1
    player.buildings.kindergarten = 2
    player.buildings.elementary_school = 2

    const result = rollDice(state, 5)

    expect(result.players[0]?.coins).toBe(6)
  })

  it('connects the hospital and pharmacy in both directions', () => {
    const state = createGame([
      { name: 'Aoi', isCpu: false },
      { name: 'Ren', isCpu: false },
    ])
    const player = state.players[0]
    if (!player) {
      throw new Error('test player is missing')
    }
    player.buildings.hospital = 1
    player.buildings.pharmacy = 1

    const result = rollDice(state, 6)

    expect(result.players.map((entry) => entry.coins)).toEqual([8, 3])
  })

  it('gives the library bonus when the player owns a school', () => {
    const state = createGame([
      { name: 'Aoi', isCpu: false },
      { name: 'Ren', isCpu: false },
    ], 'large')
    const player = state.players[0]
    if (!player) {
      throw new Error('test player is missing')
    }
    player.buildings.library = 1
    player.buildings.elementary_school = 1

    const result = rollDice(state, 4)

    expect(result.players.map((entry) => entry.coins)).toEqual([5, 3])
  })

  it('applies the greenhouse project bonus to each activated facility', () => {
    const state = createGame([
      { name: 'Aoi', isCpu: false },
      { name: 'Ren', isCpu: false },
    ])
    const player = state.players[0]
    if (!player) {
      throw new Error('test player is missing')
    }
    player.projects.sunlit_greenhouse = true

    const result = rollDice(state, 1)

    expect(result.players.map((entry) => entry.coins)).toEqual([5, 4])
  })

  it('includes the bridge income in the roll breakdown', () => {
    const state = createGame([
      { name: 'Aoi', isCpu: false },
      { name: 'Ren', isCpu: false },
    ])
    const player = state.players[0]
    if (!player) {
      throw new Error('test player is missing')
    }
    player.projects.stone_bridge = true

    const result = rollDice(state, 4)

    expect(result.players.map((entry) => entry.coins)).toEqual([4, 3])
    expect(result.lastRoll?.income).toContainEqual({
      playerId: 'player-1',
      playerName: 'Aoi',
      sourceId: 'stone_bridge',
      sourceName: 'みんなの橋',
      icon: '🌉',
      baseAmount: 0,
      comboAmount: 0,
      projectAmount: 1,
      amount: 1,
    })
  })

  it('rejects values outside the single die without changing the state', () => {
    const state = createGame([
      { name: 'Aoi', isCpu: false },
      { name: 'Ren', isCpu: false },
    ])

    expect(() => rollDice(state, 0)).toThrow('1〜6の整数')
    expect(() => rollDice(state, 7)).toThrow('1〜6の整数')
    expect(state.phase).toBe('roll')
    expect(state.players[0]?.coins).toBe(3)
  })

  it('charges for a building, reduces stock, and advances the turn', () => {
    const state = withCurrentPlayerCoins(
      createGame([
        { name: 'Aoi', isCpu: false },
        { name: 'Ren', isCpu: false },
      ]),
      3,
    )

    const result = purchaseBuilding(state, 'kindergarten')

    expect(result.players[0]?.coins).toBe(1)
    expect(result.players[0]?.buildings.kindergarten).toBe(1)
    expect(result.supply.kindergarten).toBe(19)
    expect(result.currentPlayerIndex).toBe(1)
    expect(result.phase).toBe('roll')
  })

  it('gives a support ticket to the unique lowest-coin player at turn start', () => {
    const state = withCurrentPlayerCoins(
      createGame([
        { name: 'Aoi', isCpu: false },
        { name: 'Ren', isCpu: false },
      ]),
      8,
    )
    const players = state.players.map((player, index) =>
      index === 1 ? { ...player, coins: 1 } : player,
    )

    const result = passTurn({ ...state, players })

    expect(result.players[1]?.supportTicket).toBe(true)
    expect(result.logs.at(-1)?.text).toContain('応援チケット')
  })

  it('does not give a support ticket when lowest coin totals are tied', () => {
    const state = withCurrentPlayerCoins(
      createGame([
        { name: 'Aoi', isCpu: false },
        { name: 'Ren', isCpu: false },
      ]),
      3,
    )
    const players = state.players.map((player) => ({ ...player, coins: 3 }))

    const result = passTurn({ ...state, players })

    expect(result.players.every((player) => !player.supportTicket)).toBe(true)
  })

  it('uses a support ticket for one discounted building only', () => {
    const state = withCurrentPlayerCoins(
      createGame([
        { name: 'Aoi', isCpu: false },
        { name: 'Ren', isCpu: false },
      ]),
      2,
    )
    const players = state.players.map((player, index) =>
      index === 0 ? { ...player, supportTicket: true } : player,
    )

    const result = purchaseBuilding({ ...state, players }, 'kindergarten')

    expect(result.players[0]?.coins).toBe(1)
    expect(result.players[0]?.supportTicket).toBe(false)
    expect(result.players[0]?.buildings.kindergarten).toBe(1)
  })

  it('keeps a support ticket when buying a city goal', () => {
    const state = withCurrentPlayerCoins(
      createGame([
        { name: 'Aoi', isCpu: false },
        { name: 'Ren', isCpu: false },
      ]),
      5,
    )
    const players = state.players.map((player, index) =>
      index === 0 ? { ...player, supportTicket: true } : player,
    )

    const result = purchaseProject({ ...state, players }, 'stone_bridge')

    expect(result.players[0]?.coins).toBe(0)
    expect(result.players[0]?.supportTicket).toBe(true)
  })

  it('does not allow a purchase that the player cannot afford', () => {
    const state = withCurrentPlayerCoins(
      createGame([
        { name: 'Aoi', isCpu: false },
        { name: 'Ren', isCpu: false },
      ]),
      1,
    )

    expect(() => purchaseBuilding(state, 'hospital')).toThrow('必要です')
    expect(state.supply.hospital).toBe(20)
  })

  it('pays the festival bonus when the single die shows six', () => {
    const state = createGame([
      { name: 'Aoi', isCpu: false },
      { name: 'Ren', isCpu: false },
    ])
    const player = state.players[0]
    if (!player) {
      throw new Error('test player is missing')
    }
    player.projects.lantern_festival = true

    const result = rollDice(state, 6)

    expect(result.players.map((entry) => entry.coins)).toEqual([6, 3])
  })

  it('ends the game when the last city goal is completed', () => {
    const state = withCurrentPlayerCoins(
      createGame([
        { name: 'Aoi', isCpu: false },
        { name: 'Ren', isCpu: false },
      ]),
      20,
    )
    const player = state.players[0]
    if (!player) {
      throw new Error('test player is missing')
    }
    player.projects.stone_bridge = true
    player.projects.reading_garden = true
    player.projects.sunlit_greenhouse = true

    const result = purchaseProject(state, 'lantern_festival')

    expect(result.phase).toBe('gameover')
    expect(result.winnerId).toBe('player-1')
    expect(result.players[0]?.projects.lantern_festival).toBe(true)
  })

  it('restores the previous state with undo', () => {
    const state = createGame([
      { name: 'Aoi', isCpu: false },
      { name: 'Ren', isCpu: false },
    ])
    const rolled = rollDice(state, 1)
    const passed = passTurn(rolled)

    const result = undoGame(passed)

    expect(result.phase).toBe('build')
    expect(result.currentPlayerIndex).toBe(0)
    expect(result.lastRoll?.value).toBe(1)
    expect(result.marketSize).toBe('small')
  })

  it('undoes a purchase without retaining its cost or stock change', () => {
    const state = withCurrentPlayerCoins(
      createGame([
        { name: 'Aoi', isCpu: false },
        { name: 'Ren', isCpu: false },
      ]),
      6,
    )

    const bought = purchaseBuilding(state, 'hospital')
    const restored = undoGame(bought)

    expect(restored.phase).toBe('build')
    expect(restored.players[0]?.coins).toBe(6)
    expect(restored.players[0]?.buildings.hospital).toBe(0)
    expect(restored.supply.hospital).toBe(20)
  })
})
