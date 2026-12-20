export type Phase = 'roll' | 'build' | 'gameover'
export type BuildingTag = 'garden' | 'market' | 'craft' | 'service' | 'culture'
export type Activation = 'any' | 'self' | 'neighbor'

export type BuildingEffect =
  | { kind: 'bank'; amount: number }
  | { kind: 'per-tag'; amount: number; tag: BuildingTag }

export interface BuildingCard {
  id: string
  name: string
  cost: number
  dice: readonly number[]
  activation: Activation
  tag: BuildingTag
  effect: BuildingEffect
  description: string
}

export type ProjectAbility =
  | 'turn-income'
  | 'build-discount'
  | 'yield-bonus'
  | 'seven-bonus'

export interface ProjectCard {
  id: string
  name: string
  cost: number
  ability: ProjectAbility
  description: string
}

export type BuildingId = string
export type ProjectId = string

export interface PlayerSetup {
  name: string
  isCpu: boolean
}

export interface PlayerState extends PlayerSetup {
  id: string
  coins: number
  buildings: Record<BuildingId, number>
  projects: Record<ProjectId, boolean>
}

export interface DiceRoll {
  values: [number, number]
  sum: number
}

export interface GameLog {
  id: string
  text: string
  turn: number
}

export interface GameSnapshot {
  phase: Phase
  turnNumber: number
  currentPlayerIndex: number
  lastRoll: DiceRoll | null
  players: PlayerState[]
  supply: Record<BuildingId, number>
  winnerId: string | null
  logs: GameLog[]
}

export interface GameState extends GameSnapshot {
  undoStack: GameSnapshot[]
}
