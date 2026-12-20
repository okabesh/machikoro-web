import { describe, expect, it } from 'vitest'
import { createGame } from './gameState'
import { chooseCpuAction } from './cpu'

describe('CPU choices', () => {
  it('chooses a new building that combines with its starting park', () => {
    const state = {
      ...createGame([
        { name: 'Robot', isCpu: true },
        { name: 'Human', isCpu: false },
      ]),
      phase: 'build' as const,
    }

    expect(chooseCpuAction(state)).toEqual({
      kind: 'building',
      id: 'kindergarten',
    })
  })

  it('uses a support ticket when checking affordable buildings', () => {
    const game = createGame([
      { name: 'Robot', isCpu: true },
      { name: 'Human', isCpu: false },
    ])
    const state = {
      ...game,
      phase: 'build' as const,
      players: game.players.map((player, index) =>
        index === 0 ? { ...player, coins: 2, supportTicket: true } : player,
      ),
    }

    expect(chooseCpuAction(state)).toEqual({
      kind: 'building',
      id: 'kindergarten',
    })
  })
})
