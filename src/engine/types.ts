export type Phase = 'roll' | 'build' | 'gameover'
export type MarketSize = 'small' | 'medium' | 'large'
export type BuildingTag =
  | 'green'
  | 'learning'
  | 'transport'
  | 'food'
  | 'health'
  | 'sports'
  | 'safety'
export type Activation = 'any' | 'self'

export interface ComboBonus {
  buildingId: string
  amount: number
  maxCount?: number
}

export interface BuildingCard {
  id: string
  name: string
  icon: string
  cost: number
  dice: readonly number[]
  activation: Activation
  tag: BuildingTag
  effect: { kind: 'bank'; amount: number }
  combo?: readonly ComboBonus[]
  description: string
}

export type ProjectAbility =
  | 'turn-income'
  | 'build-discount'
  | 'yield-bonus'
  | 'six-bonus'

export interface ProjectCard {
  id: string
  name: string
  icon: string
  effectIcon: string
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
  supportTicket?: boolean
  buildings: Record<BuildingId, number>
  projects: Record<ProjectId, boolean>
}

export interface DiceRoll {
  value: number
  income?: RollIncomeLine[]
}

export interface RollIncomeLine {
  playerId: string
  playerName: string
  sourceId: string
  sourceName: string
  icon: string
  baseAmount: number
  comboAmount: number
  projectAmount: number
  amount: number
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
  marketSize?: MarketSize
  winnerId: string | null
  logs: GameLog[]
}

export interface GameState extends GameSnapshot {
  undoStack: GameSnapshot[]
}
