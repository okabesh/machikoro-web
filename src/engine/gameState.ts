import { BUILDINGS, PROJECTS } from './cards'
import type {
  GameSnapshot,
  GameState,
  PlayerSetup,
  PlayerState,
} from './types'

const STARTING_COINS = 3
const STARTING_SUPPLY = 20
const MAX_UNDO_STEPS = 30

function createBuildings(): PlayerState['buildings'] {
  return Object.fromEntries(BUILDINGS.map((card) => [card.id, 0]))
}

function createProjects(): PlayerState['projects'] {
  return Object.fromEntries(PROJECTS.map((project) => [project.id, false]))
}

function createSupply(): GameState['supply'] {
  return Object.fromEntries(BUILDINGS.map((card) => [card.id, STARTING_SUPPLY]))
}

export function snapshotGame(state: GameState): GameSnapshot {
  return {
    phase: state.phase,
    turnNumber: state.turnNumber,
    currentPlayerIndex: state.currentPlayerIndex,
    lastRoll: state.lastRoll
      ? {
          ...state.lastRoll,
          income: state.lastRoll.income?.map((line) => ({ ...line })),
        }
      : null,
    players: state.players.map((player) => ({
      ...player,
      buildings: { ...player.buildings },
      projects: { ...player.projects },
    })),
    supply: { ...state.supply },
    winnerId: state.winnerId,
    logs: state.logs.map((log) => ({ ...log })),
  }
}

export function createGame(setups: PlayerSetup[]): GameState {
  if (setups.length < 2 || setups.length > 4) {
    throw new Error('プレイヤーは2〜4人で設定してください。')
  }

  const players = setups.map((setup, index): PlayerState => {
    const name = setup.name.trim()
    if (!name) {
      throw new Error(`${index + 1}人目のプレイヤー名を入力してください。`)
    }

    const buildings = createBuildings()
    buildings.park = 1
    buildings.flowerbed = 1

    return {
      id: `player-${index + 1}`,
      name,
      isCpu: setup.isCpu,
      coins: STARTING_COINS,
      supportTicket: false,
      buildings,
      projects: createProjects(),
    }
  })

  return {
    phase: 'roll',
    turnNumber: 1,
    currentPlayerIndex: 0,
    lastRoll: null,
    players,
    supply: createSupply(),
    winnerId: null,
    logs: [{ id: 'log-1', text: 'あかりのまちへようこそ！さいしょのばんです。', turn: 1 }],
    undoStack: [],
  }
}

export function undoGame(state: GameState): GameState {
  const previous = state.undoStack.at(-1)
  if (!previous) {
    throw new Error('戻せる操作がありません。')
  }

  return {
    ...previous,
    undoStack: state.undoStack.slice(0, -1),
  }
}

export function appendSnapshot(
  state: GameState,
  next: GameSnapshot,
): GameState {
  return {
    ...next,
    undoStack: [...state.undoStack, snapshotGame(state)].slice(-MAX_UNDO_STEPS),
  }
}
