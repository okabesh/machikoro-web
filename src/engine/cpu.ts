import { PROJECTS, getBuildingsForMarketSize } from './cards'
import type { BuildingCardId, ProjectCardId } from './cards'
import type { GameState } from './types'

export type CpuChoice =
  | { kind: 'building'; id: BuildingCardId }
  | { kind: 'project'; id: ProjectCardId }
  | { kind: 'pass' }

export function chooseCpuAction(state: GameState): CpuChoice {
  if (state.phase !== 'build') {
    throw new Error('CPUが建設を選べる場面ではありません。')
  }

  const player = state.players[state.currentPlayerIndex]
  if (!player) {
    throw new Error('CPUプレイヤーが見つかりません。')
  }

  const affordableProject = PROJECTS
    .filter(
      (project) =>
        !player.projects[project.id] && player.coins >= project.cost,
    )
    .sort((left, right) => left.cost - right.cost)[0]

  if (affordableProject) {
    return { kind: 'project', id: affordableProject.id }
  }

  const affordableBuilding = getBuildingsForMarketSize(state.marketSize)
    .filter(
      (card) =>
        (state.supply[card.id] ?? 0) > 0 &&
        player.coins >=
          Math.max(
            1,
            card.cost -
              (player.projects.reading_garden ? 1 : 0) -
              (player.supportTicket ? 1 : 0),
          ),
    )
  const comboBuilding = affordableBuilding.find(
    (card) =>
      (player.buildings[card.id] ?? 0) === 0 &&
      ((card.combo ?? []).some(
        (combo) => (player.buildings[combo.buildingId] ?? 0) > 0,
      ) ||
        getBuildingsForMarketSize(state.marketSize).some(
          (ownedCard) =>
            (player.buildings[ownedCard.id] ?? 0) > 0 &&
            (ownedCard.combo ?? []).some(
              (combo) => combo.buildingId === card.id,
            ),
        )),
  )
  const cheapestBuilding = affordableBuilding.sort(
    (left, right) => left.cost - right.cost,
  )[0]

  const chosenBuilding = comboBuilding ?? cheapestBuilding
  return chosenBuilding
    ? { kind: 'building', id: chosenBuilding.id }
    : { kind: 'pass' }
}
