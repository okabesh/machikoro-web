import type { BuildingCard, MarketSize, ProjectCard } from './types'

export const BUILDINGS = [
  {
    id: 'park',
    name: '公園',
    icon: '🌳',
    cost: 1,
    dice: [1],
    activation: 'any',
    tag: 'green',
    effect: { kind: 'bank', amount: 1 },
    combo: [{ buildingId: 'kindergarten', amount: 1 }],
    description: 'だれかが1を出すと1コイン。幼稚園があると、さらに1コイン。',
  },
  {
    id: 'flowerbed',
    name: '花だん',
    icon: '🌷',
    cost: 1,
    dice: [2],
    activation: 'self',
    tag: 'green',
    effect: { kind: 'bank', amount: 1 },
    combo: [{ buildingId: 'park', amount: 1 }],
    description: '自分が2を出すと1コイン。公園があると、さらに1コイン。',
  },
  {
    id: 'kindergarten',
    name: '幼稚園',
    icon: '🧸',
    cost: 2,
    dice: [2],
    activation: 'any',
    tag: 'learning',
    effect: { kind: 'bank', amount: 1 },
    combo: [{ buildingId: 'park', amount: 1 }],
    description: 'だれかが2を出すと1コイン。公園があると、さらに1コイン。',
  },
  {
    id: 'elementary_school',
    name: '小学校',
    icon: '🏫',
    cost: 3,
    dice: [3],
    activation: 'self',
    tag: 'learning',
    effect: { kind: 'bank', amount: 1 },
    combo: [{ buildingId: 'kindergarten', amount: 1 }],
    description: '自分が3を出すと1コイン。幼稚園があると、さらに1コイン。',
  },
  {
    id: 'gymnasium',
    name: '体育館',
    icon: '🏀',
    cost: 2,
    dice: [3],
    activation: 'any',
    tag: 'sports',
    effect: { kind: 'bank', amount: 1 },
    combo: [{ buildingId: 'park', amount: 1 }],
    description: 'だれかが3を出すと1コイン。公園があると、さらに1コイン。',
  },
  {
    id: 'library',
    name: '図書館',
    icon: '📚',
    cost: 2,
    dice: [4],
    activation: 'any',
    tag: 'learning',
    effect: { kind: 'bank', amount: 1 },
    combo: [{ buildingId: 'elementary_school', amount: 1 }],
    description: 'だれかが4を出すと1コイン。小学校があると、さらに1コイン。',
  },
  {
    id: 'bakery',
    name: 'パン屋',
    icon: '🥖',
    cost: 1,
    dice: [4],
    activation: 'self',
    tag: 'food',
    effect: { kind: 'bank', amount: 1 },
    combo: [{ buildingId: 'elementary_school', amount: 1 }],
    description: '自分が4を出すと1コイン。小学校があると、給食のパンでさらに1コイン。',
  },
  {
    id: 'bus_stop',
    name: 'バス停',
    icon: '🚌',
    cost: 2,
    dice: [5],
    activation: 'any',
    tag: 'transport',
    effect: { kind: 'bank', amount: 1 },
    combo: [
      { buildingId: 'kindergarten', amount: 1, maxCount: 1 },
      { buildingId: 'elementary_school', amount: 1, maxCount: 1 },
    ],
    description: 'だれかが5を出すと1コイン。幼稚園と小学校があれば、それぞれさらに1コイン。',
  },
  {
    id: 'supermarket',
    name: 'スーパー',
    icon: '🛒',
    cost: 3,
    dice: [5],
    activation: 'self',
    tag: 'food',
    effect: { kind: 'bank', amount: 2 },
    combo: [{ buildingId: 'bus_stop', amount: 1 }],
    description: '自分が5を出すと2コイン。バス停があると、さらに1コイン。',
  },
  {
    id: 'hospital',
    name: '病院',
    icon: '🏥',
    cost: 3,
    dice: [6],
    activation: 'any',
    tag: 'health',
    effect: { kind: 'bank', amount: 2 },
    combo: [{ buildingId: 'pharmacy', amount: 1 }],
    description: 'だれかが6を出すと2コイン。薬局があると、さらに1コイン。',
  },
  {
    id: 'pharmacy',
    name: '薬局',
    icon: '💊',
    cost: 1,
    dice: [6],
    activation: 'self',
    tag: 'health',
    effect: { kind: 'bank', amount: 1 },
    combo: [{ buildingId: 'hospital', amount: 1 }],
    description: '自分が6を出すと1コイン。病院があると、さらに1コイン。',
  },
  {
    id: 'police_box',
    name: '交番',
    icon: '🚓',
    cost: 4,
    dice: [1, 6],
    activation: 'any',
    tag: 'safety',
    effect: { kind: 'bank', amount: 1 },
    combo: [{ buildingId: 'elementary_school', amount: 1 }],
    description: 'だれかが1か6を出すと1コイン。小学校があると、さらに1コイン。',
  },
] as const satisfies readonly BuildingCard[]

export const PROJECTS = [
  {
    id: 'stone_bridge',
    name: 'みんなの橋',
    icon: '🌉',
    effectIcon: '🪙 +1',
    cost: 5,
    ability: 'turn-income',
    description: '自分の番が始まるたび、銀行から1コイン。',
  },
  {
    id: 'reading_garden',
    name: '本の庭',
    icon: '📖',
    effectIcon: '🏗️ −🪙1',
    cost: 8,
    ability: 'build-discount',
    description: '施設を建てるとき、1コイン安くなる。',
  },
  {
    id: 'sunlit_greenhouse',
    name: 'ひなた温室',
    icon: '🌱',
    effectIcon: '✨ +🪙1',
    cost: 11,
    ability: 'yield-bonus',
    description: '施設が発動するたび、追加で1コイン。',
  },
  {
    id: 'lantern_festival',
    name: 'あかりまつり',
    icon: '🏮',
    effectIcon: '🎲6 → 🪙3',
    cost: 14,
    ability: 'six-bonus',
    description: 'だれかが6を出すたび、銀行から3コイン。',
  },
] as const satisfies readonly ProjectCard[]

export type BuildingCardId = (typeof BUILDINGS)[number]['id']
export type ProjectCardId = (typeof PROJECTS)[number]['id']

export const MARKET_BUILDING_IDS: Record<MarketSize, readonly BuildingCardId[]> = {
  small: [
    'park',
    'flowerbed',
    'kindergarten',
    'elementary_school',
    'bakery',
    'bus_stop',
    'hospital',
    'pharmacy',
  ],
  medium: [
    'park',
    'flowerbed',
    'kindergarten',
    'elementary_school',
    'bakery',
    'bus_stop',
    'hospital',
    'pharmacy',
    'library',
    'supermarket',
  ],
  large: BUILDINGS.map((card) => card.id),
}

export const MARKET_SIZE_OPTIONS: {
  id: MarketSize
  label: string
  icon: string
  description: string
}[] = [
  { id: 'small', label: '小さな街', icon: '🏡', description: 'カード少なめ' },
  { id: 'medium', label: '中くらい', icon: '🏘️', description: 'ほどよい種類' },
  { id: 'large', label: '大きな街', icon: '🌆', description: 'ぜんぶの施設' },
]

export function getBuildingsForMarketSize(
  size: MarketSize = 'large',
): readonly (typeof BUILDINGS)[number][] {
  const activeIds = MARKET_BUILDING_IDS[size]
  return BUILDINGS.filter((card) => activeIds.includes(card.id))
}

export function getBuildingCard(id: string): BuildingCard | undefined {
  return BUILDINGS.find((card) => card.id === id)
}

export function getProjectCard(id: string): ProjectCard | undefined {
  return PROJECTS.find((project) => project.id === id)
}
