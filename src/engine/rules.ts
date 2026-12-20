import {
  PROJECTS,
  getBuildingsForMarketSize,
  getBuildingCard,
  getProjectCard,
} from './cards'
import type { BuildingCardId, ProjectCardId } from './cards'
import { appendSnapshot, snapshotGame } from './gameState'
import type {
  Activation,
  BuildingCard,
  GameLog,
  GameState,
  PlayerState,
  RollIncomeLine,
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
  activation: Activation,
  ownerIndex: number,
  rollerIndex: number,
): boolean {
  return activation === 'any' || ownerIndex === rollerIndex
}

function nextTurn(state: GameState, logs: GameLog[]): GameState {
  const nextIndex = (state.currentPlayerIndex + 1) % state.players.length
  const turnNumber =
    nextIndex === 0 ? state.turnNumber + 1 : state.turnNumber
  const nextPlayer = state.players[nextIndex]
  const isSoleLowest =
    nextPlayer !== undefined &&
    state.players.length > 1 &&
    state.players.every(
      (player, index) =>
        index === nextIndex || nextPlayer.coins < player.coins,
    )
  let players = state.players
  let nextLogs = logs

  if (nextPlayer && isSoleLowest && !nextPlayer.supportTicket) {
    players = state.players.map((player, index) =>
      index === nextIndex ? { ...player, supportTicket: true } : player,
    )
    nextLogs = addLog(
      logs,
      turnNumber,
      `${nextPlayer.name}はまちづくり応援チケットをもらいました。`,
    )
  }

  return {
    ...state,
    phase: 'roll',
    turnNumber,
    currentPlayerIndex: nextIndex,
    players,
    lastRoll: null,
    logs: nextLogs,
  }
}

function finishAction(
  state: GameState,
  logs: GameLog[],
  historySource: GameState = state,
): GameState {
  const advanced = nextTurn(state, logs)
  return appendSnapshot(historySource, snapshotGame(advanced))
}

export function rollDice(
  state: GameState,
  value?: number,
): GameState {
  if (state.phase !== 'roll') {
    throw new Error('サイコロを振れる場面ではありません。')
  }

  const rolledValue = value ?? Math.floor(Math.random() * 6) + 1
  if (!Number.isInteger(rolledValue) || rolledValue < 1 || rolledValue > 6) {
    throw new Error('サイコロの値は1〜6の整数を指定してください。')
  }

  const players = state.players.map((player) => ({
    ...player,
    buildings: { ...player.buildings },
    projects: { ...player.projects },
  }))
  const rollerIndex = state.currentPlayerIndex
  const roller = players[rollerIndex]
  if (!roller) {
    throw new Error('現在のプレイヤーが見つかりません。')
  }
  const logs = addLog(
    state.logs,
    state.turnNumber,
    `${roller.name}のサイコロは ${rolledValue}。`,
  )
  const income = calculateRollIncome(state, rolledValue)
  let updatedLogs = logs

  for (const line of income) {
    const recipient = players.find((player) => player.id === line.playerId)
    if (!recipient) {
      continue
    }
    recipient.coins += line.amount
    updatedLogs = addLog(
      updatedLogs,
      state.turnNumber,
      `${line.playerName}は${line.sourceName}から${line.amount}コインを受け取りました。`,
    )
  }

  const next: GameState = {
    ...state,
    phase: 'build',
    lastRoll: { value: rolledValue, income },
    players,
    logs: updatedLogs,
  }

  return appendSnapshot(state, snapshotGame(next))
}

export function calculateRollIncome(
  state: GameState,
  value: number,
): RollIncomeLine[] {
  if (!Number.isInteger(value) || value < 1 || value > 6) {
    throw new Error('サイコロの値は1〜6の整数を指定してください。')
  }

  const rollerIndex = state.currentPlayerIndex
  const roller = state.players[rollerIndex]
  if (!roller) {
    throw new Error('現在のプレイヤーが見つかりません。')
  }

  const income: RollIncomeLine[] = []
  if (hasProject(roller, 'stone_bridge')) {
    income.push({
      playerId: roller.id,
      playerName: roller.name,
      sourceId: 'stone_bridge',
      sourceName: getProjectCard('stone_bridge')?.name ?? '石畳の橋',
      icon: getProjectCard('stone_bridge')?.icon ?? '🌉',
      baseAmount: 0,
      comboAmount: 0,
      projectAmount: 1,
      amount: 1,
    })
  }

  for (let offset = 0; offset < state.players.length; offset += 1) {
    const ownerIndex = (rollerIndex + offset) % state.players.length
    const owner = state.players[ownerIndex]
    if (!owner) {
      continue
    }

    for (const card of getBuildingsForMarketSize(state.marketSize)) {
      const count = owner.buildings[card.id] ?? 0
      if (count === 0 || !card.dice.some((die) => die === value)) {
        continue
      }
      if (!isActivated(card.activation, ownerIndex, rollerIndex)) {
        continue
      }

      const combos: BuildingCard['combo'] = card.combo
      const comboIncome = (combos ?? []).reduce(
        (total, combo) =>
          total +
          Math.min(
            owner.buildings[combo.buildingId] ?? 0,
            combo.maxCount ?? 1,
          ) *
            combo.amount,
        0,
      )
      const baseAmount = card.effect.amount * count
      const comboAmount = comboIncome * count
      const projectAmount = hasProject(owner, 'sunlit_greenhouse') ? count : 0
      const amount = baseAmount + comboAmount + projectAmount
      if (amount === 0) {
        continue
      }

      income.push({
        playerId: owner.id,
        playerName: owner.name,
        sourceId: card.id,
        sourceName: card.name,
        icon: card.icon,
        baseAmount,
        comboAmount,
        projectAmount,
        amount,
      })
    }
  }

  if (value === 6) {
    for (const player of state.players) {
      if (!hasProject(player, 'lantern_festival')) {
        continue
      }
      const festival = getProjectCard('lantern_festival')
      income.push({
        playerId: player.id,
        playerName: player.name,
        sourceId: 'lantern_festival',
        sourceName: festival?.name ?? 'あかりまつり',
        icon: festival?.icon ?? '🏮',
        baseAmount: 0,
        comboAmount: 0,
        projectAmount: 3,
        amount: 3,
      })
    }
  }

  return income
}

function averageIncomePerRound(state: GameState, playerId: string): number {
  let total = 0
  for (let rollerIndex = 0; rollerIndex < state.players.length; rollerIndex += 1) {
    const rollState = { ...state, currentPlayerIndex: rollerIndex }
    for (let value = 1; value <= 6; value += 1) {
      total += calculateRollIncome(rollState, value)
        .filter((line) => line.playerId === playerId)
        .reduce((amount, line) => amount + line.amount, 0)
    }
  }
  return total / 6
}

export function getExpectedBuildingIncomePerRound(
  state: GameState,
  buildingId: BuildingCardId,
): number {
  if (
    state.phase !== 'build' ||
    !getBuildingsForMarketSize(state.marketSize).some((card) => card.id === buildingId)
  ) {
    return 0
  }

  const playerIndex = state.currentPlayerIndex
  const player = state.players[playerIndex]
  if (!player) {
    return 0
  }

  const currentAverage = averageIncomePerRound(state, player.id)
  const nextPlayers = state.players.map((current, index) =>
    index === playerIndex
      ? {
          ...current,
          buildings: {
            ...current.buildings,
            [buildingId]: (current.buildings[buildingId] ?? 0) + 1,
          },
        }
      : current,
  )

  return Math.max(
    0,
    averageIncomePerRound({ ...state, players: nextPlayers }, player.id) -
      currentAverage,
  )
}

export function getRecommendedBuildingId(
  state: GameState,
): BuildingCardId | null {
  if (state.phase !== 'build') {
    return null
  }

  const player = state.players[state.currentPlayerIndex]
  if (!player) {
    return null
  }

  const discount =
    (hasProject(player, 'reading_garden') ? 1 : 0) +
    (player.supportTicket ? 1 : 0)
  let best: { id: BuildingCardId; value: number } | null = null

  for (const card of getBuildingsForMarketSize(state.marketSize)) {
    const cost = Math.max(1, card.cost - discount)
    if ((state.supply[card.id] ?? 0) <= 0 || player.coins < cost) {
      continue
    }

    const increase = getExpectedBuildingIncomePerRound(state, card.id)
    const value = increase / cost
    if (increase > 0 && (!best || value > best.value)) {
      best = { id: card.id, value }
    }
  }

  return best?.id ?? null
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

  if (!getBuildingsForMarketSize(state.marketSize).some((entry) => entry.id === buildingId)) {
    throw new Error(`${card.name}はこの街のお店にありません。`)
  }

  const stock = state.supply[buildingId] ?? 0
  if (stock <= 0) {
    throw new Error(`${card.name}は品切れです。`)
  }

  const discount =
    (hasProject(player, 'reading_garden') ? 1 : 0) +
    (player.supportTicket ? 1 : 0)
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

  const usedSupportTicket = buyer.supportTicket === true
  buyer.coins -= cost
  if (usedSupportTicket) {
    buyer.supportTicket = false
  }
  buyer.buildings[buildingId] = (buyer.buildings[buildingId] ?? 0) + 1

  const next: GameState = {
    ...state,
    players,
    supply: { ...state.supply, [buildingId]: stock - 1 },
  }
  const logs = addLog(
    state.logs,
    state.turnNumber,
    `${buyer.name}は${card.name}を${cost}コインで建設しました。${usedSupportTicket ? '応援チケットを使いました。' : ''}`,
  )

  return finishAction(next, logs, state)
}

export function purchaseProject(
  state: GameState,
  projectId: ProjectCardId,
): GameState {
  if (state.phase !== 'build') {
    throw new Error('街の目標を進められる場面ではありません。')
  }

  const project = getProjectCard(projectId)
  if (!project) {
    throw new Error('選択した街の目標が見つかりません。')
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
      ? `${buyer.name}が街の目標をぜんぶ完成させました！`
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
    `${state.players[state.currentPlayerIndex]?.name ?? 'プレイヤー'}はおやすみしました。`,
  )
  return finishAction(state, logs)
}
