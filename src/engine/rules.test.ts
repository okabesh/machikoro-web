import { describe, expect, it } from 'vitest'
import { createGame, undoGame } from './gameState'
import { passTurn, purchaseBuilding, purchaseProject, rollDice } from './rules'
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
  it('pays every player whose buildings match the roll', () => {
    const state = createGame([
      { name: 'Aoi', isCpu: false },
      { name: 'Ren', isCpu: false },
    ])

    const result = rollDice(state, [2, 2])

    expect(result.lastRoll?.sum).toBe(4)
    expect(result.players.map((player) => player.coins)).toEqual([4, 4])
    expect(result.phase).toBe('build')
  })

  it('activates self-only buildings for the roller only', () => {
    const state = createGame([
      { name: 'Aoi', isCpu: false },
      { name: 'Ren', isCpu: false },
    ])

    const result = rollDice(state, [2, 3])

    expect(result.players.map((player) => player.coins)).toEqual([4, 3])
  })

  it('counts matching craft buildings for a tag-based payout', () => {
    const state = createGame([
      { name: 'Aoi', isCpu: false },
      { name: 'Ren', isCpu: false },
    ])
    const player = state.players[0]
    if (!player) {
      throw new Error('test player is missing')
    }
    player.buildings.kiln = 1
    player.buildings.wood_yard = 2

    const result = rollDice(state, [3, 3])

    expect(result.players[0]?.coins).toBe(9)
  })

  it('applies the completed greenhouse project to each facility activation', () => {
    const state = createGame([
      { name: 'Aoi', isCpu: false },
      { name: 'Ren', isCpu: false },
    ])
    const player = state.players[0]
    if (!player) {
      throw new Error('test player is missing')
    }
    player.projects.sunlit_greenhouse = true

    const result = rollDice(state, [2, 2])

    expect(result.players[0]?.coins).toBe(5)
    expect(result.players[1]?.coins).toBe(4)
  })

  it('rejects invalid dice values without changing the state', () => {
    const state = createGame([
      { name: 'Aoi', isCpu: false },
      { name: 'Ren', isCpu: false },
    ])

    expect(() => rollDice(state, [0, 7])).toThrow('1〜6の整数')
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

    const result = purchaseBuilding(state, 'wood_yard')

    expect(result.players[0]?.coins).toBe(0)
    expect(result.players[0]?.buildings.wood_yard).toBe(1)
    expect(result.supply.wood_yard).toBe(19)
    expect(result.currentPlayerIndex).toBe(1)
    expect(result.phase).toBe('roll')
  })

  it('does not allow a purchase that the player cannot afford', () => {
    const state = withCurrentPlayerCoins(
      createGame([
        { name: 'Aoi', isCpu: false },
        { name: 'Ren', isCpu: false },
      ]),
      1,
    )

    expect(() => purchaseBuilding(state, 'glasshouse')).toThrow('必要です')
    expect(state.supply.glasshouse).toBe(20)
  })

  it('ends the game when the last public project is completed', () => {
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
    const rolled = rollDice(state, [2, 2])
    const passed = passTurn(rolled)

    const result = undoGame(passed)

    expect(result.phase).toBe('build')
    expect(result.currentPlayerIndex).toBe(0)
    expect(result.lastRoll?.sum).toBe(4)
  })

  it('undoes a purchase without retaining its cost or stock change', () => {
    const state = withCurrentPlayerCoins(
      createGame([
        { name: 'Aoi', isCpu: false },
        { name: 'Ren', isCpu: false },
      ]),
      6,
    )

    const bought = purchaseBuilding(state, 'glasshouse')
    const restored = undoGame(bought)

    expect(restored.phase).toBe('build')
    expect(restored.players[0]?.coins).toBe(6)
    expect(restored.players[0]?.buildings.glasshouse).toBe(0)
    expect(restored.supply.glasshouse).toBe(20)
  })
})
