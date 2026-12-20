import { BUILDINGS, PROJECTS, getBuildingCard, getProjectCard } from './cards'
import type { BuildingCardId, ProjectCardId } from './cards'
import { appendSnapshot, snapshotGame } from './gameState'
import type {
  GameLog,
  GameState,
  PlayerState,
} from './types'

function addLog(
  logs: GameLog[],
  turn: number,
  text: string,
): GameLog[] {
  return [
    ...logs,
    {
      id: `log-${turn}-${logs.length + 1}`,
      text,
      turn,
    },
  ].slice(-100)
}

function hasProject(player: PlayerState, id: ProjectCardId): boolean {
  return player.projects[id] === true
}

function isActivated(
  activation: 'any' | 'self' | 'neighbor',
  ownerIndex: number,
  rollerIndex: number,
): boolean {
  if (activation === 'any') {
    return true
  }

  return activation === 'self'
    ? ownerIndex === rollerIndex
    : ownerIndex !== rollerIndex
}

function nextTurn(state: GameState): GameState {
  const nextIndex = (state.currentPlayerIndex + 1) % state.players.length
  const turnNumber =
    nextIndex === 0 ? state.turnNumber + 1 : state.turnNumber

  return {
    ...state,
    phase: 'roll',
    turnNumber,
    currentPlayerIndex: nextIndex,
    lastRoll: null,
  }
}

function finishAction(
  state: GameState,
  logs: GameLog[],
  historySource: GameState = state,
): GameState {
  const advanced = nextTurn(state)
  return appendSnapshot(historySource, { ...snapshotGame(advanced), logs })
}

export function rollDice(
  state: GameState,
  values?: readonly [number, number],
): GameState {
  if (state.phase !== 'roll') {
    throw new Error('サイコロを振れる場面ではありません。')
  }

  const rolledValues: [number, number] =
    values === undefined
      ? [
          Math.floor(Math.random() * 6) + 1,
          Math.floor(Math.random() * 6) + 1,
        ]
      : [values[0], values[1]]

  if (
    rolledValues.length !== 2 ||
    rolledValues.some((value) => !Number.isInteger(value) || value < 1 || value > 6)
  ) {
    throw new Error('サイコロの値は1〜6の整数を2つ指定してください。')
  }

  const sum = rolledValues[0] + rolledValues[1]
  const players = state.players.map((player) => ({
    ...player,
    buildings: { ...player.buildings },
    projects: { ...player.projects },
  }))
  const rollerIndex = state.currentPlayerIndex
  const roller = players[rollerIndex]
  const logs = addLog(
    state.logs,
    state.turnNumber,
    `${roller.name}の出目は ${rolledValues[0]} と ${rolledValues[1]}（合計 ${sum}）。`,
  )

  if (hasProject(roller, 'stone_bridge')) {
    roller.coins += 1
  }

  let updatedLogs = hasProject(roller, 'stone_bridge')
    ? addLog(logs, state.turnNumber, `${roller.name}は石畳の橋から1コインを受け取りました。`)
    : logs

  for (let offset = 0; offset < players.length; offset += 1) {
    const ownerIndex = (rollerIndex + offset) % players.length
    const owner = players[ownerIndex]

    for (const card of BUILDINGS) {
      const count = owner.buildings[card.id] ?? 0
      if (count === 0 || !card.dice.some((value) => value === sum)) {
        continue
      }

      if (!isActivated(card.activation, ownerIndex, rollerIndex)) {
        continue
      }

      let baseIncome: number
      if (card.effect.kind === 'bank') {
        baseIncome = card.effect.amount * count
      } else {
        const targetTag = card.effect.tag
        const taggedBuildings = BUILDINGS.reduce(
          (total, ownedCard) =>
            total +
            (ownedCard.tag === targetTag
              ? owner.buildings[ownedCard.id] ?? 0
              : 0),
          0,
        )
        baseIncome = card.effect.amount * taggedBuildings * count
      }
      const projectBonus = hasProject(owner, 'sunlit_greenhouse') ? count : 0
      const income = baseIncome + projectBonus

      if (income > 0) {
        owner.coins += income
        updatedLogs = addLog(
          updatedLogs,
          state.turnNumber,
          `${owner.name}は${card.name}で${income}コインを得ました。`,
        )
      }
    }
  }

  for (const player of players) {
    if (sum === 7 && hasProject(player, 'lantern_festival')) {
      player.coins += 3
      updatedLogs = addLog(
        updatedLogs,
        state.turnNumber,
        `${player.name}は灯りの祭りで3コインを得ました。`,
      )
    }
  }

  const next: GameState = {
    ...state,
    phase: 'build',
    lastRoll: { values: rolledValues, sum },
    players,
    logs: updatedLogs,
  }

  return appendSnapshot(state, snapshotGame(next))
}

export function purchaseBuilding(
  state: GameState,
  buildingId: BuildingCardId,
): GameState {
  if (state.phase !== 'build') {
    throw new Error('施設を建設できる場面ではありません。')
  }

  const card = getBuildingCard(buildingId)
  if (!card) {
    throw new Error('選択した施設が見つかりません。')
  }

  const player = state.players[state.currentPlayerIndex]
  if (!player) {
    throw new Error('現在のプレイヤーが見つかりません。')
  }

  const stock = state.supply[buildingId] ?? 0
  if (stock <= 0) {
    throw new Error(`${card.name}は品切れです。`)
  }

  const discount = hasProject(player, 'reading_garden') ? 1 : 0
  const cost = Math.max(1, card.cost - discount)
  if (player.coins < cost) {
    throw new Error(`${card.name}の建設には${cost}コイン必要です。`)
  }

  const players = state.players.map((current) => ({
    ...current,
    buildings: { ...current.buildings },
    projects: { ...current.projects },
  }))
  const buyer = players[state.currentPlayerIndex]
  if (!buyer) {
    throw new Error('現在のプレイヤーが見つかりません。')
  }

  buyer.coins -= cost
  buyer.buildings[buildingId] = (buyer.buildings[buildingId] ?? 0) + 1

  const next: GameState = {
    ...state,
    players,
    supply: { ...state.supply, [buildingId]: stock - 1 },
  }
  const logs = addLog(
    state.logs,
    state.turnNumber,
    `${buyer.name}は${card.name}を${cost}コインで建設しました。`,
  )

  return finishAction(next, logs, state)
}

export function purchaseProject(
  state: GameState,
  projectId: ProjectCardId,
): GameState {
  if (state.phase !== 'build') {
    throw new Error('公共計画を進められる場面ではありません。')
  }

  const project = getProjectCard(projectId)
  if (!project) {
    throw new Error('選択した公共計画が見つかりません。')
  }

  const currentPlayer = state.players[state.currentPlayerIndex]
  if (!currentPlayer) {
    throw new Error('現在のプレイヤーが見つかりません。')
  }
  if (currentPlayer.projects[projectId]) {
    throw new Error(`${project.name}はすでに完成しています。`)
  }
  if (currentPlayer.coins < project.cost) {
    throw new Error(`${project.name}には${project.cost}コイン必要です。`)
  }

  const players = state.players.map((player) => ({
    ...player,
    buildings: { ...player.buildings },
    projects: { ...player.projects },
  }))
  const buyer = players[state.currentPlayerIndex]
  if (!buyer) {
    throw new Error('現在のプレイヤーが見つかりません。')
  }

  buyer.coins -= project.cost
  buyer.projects[projectId] = true
  const hasWon = PROJECTS.every((entry) => buyer.projects[entry.id])
  const next: GameState = {
    ...state,
    phase: hasWon ? 'gameover' : state.phase,
    players,
    winnerId: hasWon ? buyer.id : null,
  }
  const logs = addLog(
    state.logs,
    state.turnNumber,
    hasWon
      ? `${buyer.name}がすべての公共計画を完成させました！`
      : `${buyer.name}は「${project.name}」を完成させました。`,
  )

  if (hasWon) {
    return appendSnapshot(state, { ...snapshotGame(next), logs })
  }

  return finishAction(next, logs, state)
}

export function passTurn(state: GameState): GameState {
  if (state.phase !== 'build') {
    throw new Error('この場面では手番を終了できません。')
  }

  const logs = addLog(
    state.logs,
    state.turnNumber,
    `${state.players[state.currentPlayerIndex]?.name ?? 'プレイヤー'}は建設を見送りました。`,
  )
  return finishAction(state, logs)
}
