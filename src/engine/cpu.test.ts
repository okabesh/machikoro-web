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
})
