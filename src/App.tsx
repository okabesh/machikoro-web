import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import {
  BUILDINGS,
  MARKET_BUILDING_IDS,
  MARKET_SIZE_OPTIONS,
  PROJECTS,
  getBuildingsForMarketSize,
} from './engine/cards'
import { chooseCpuAction } from './engine/cpu'
import { createGame, undoGame } from './engine/gameState'
import {
  calculateRollIncome,
  getExpectedBuildingIncomePerRound,
  getRecommendedBuildingId,
  passTurn,
  purchaseBuilding,
  purchaseProject,
  rollDice,
} from './engine/rules'
import type {
  BuildingCard,
  BuildingTag,
  GameState,
  MarketSize,
  PlayerSetup,
  PlayerState,
  RollIncomeLine,
} from './engine/types'
import './App.css'

const STORAGE_KEY = 'town-lights-game-v2'
const PREVIOUS_STORAGE_KEY = 'town-lights-game-v1'
type SoundEffect = 'dice' | 'coin' | 'build' | 'win'
const DIE_POSITIONS = [
  [24, 24],
  [45, 24],
  [66, 24],
  [24, 45],
  [45, 45],
  [66, 45],
  [24, 66],
  [45, 66],
  [66, 66],
] as const
const DIE_PIPS: Record<number, readonly number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
}
const BUILDING_ROLE_LABELS: Record<BuildingTag, string> = {
  green: 'みどり・生活',
  learning: '学び',
  transport: '交通',
  food: 'お店・食べもの',
  health: '健康',
  sports: 'スポーツ',
  safety: '安全',
}

function DieFace({
  value,
  size = 'small',
  animate = false,
}: {
  value: number
  size?: 'small' | 'large'
  animate?: boolean
}) {
  const pips = DIE_PIPS[value] ?? []
  return (
    <span
      className={`die-face-wrap die-${size} ${animate ? 'dice-animate' : ''}`}
      role="img"
      aria-label={`${value}の目`}
    >
      <svg className="die-face" viewBox="0 0 90 90" aria-hidden="true">
        <rect x="3" y="3" width="84" height="84" rx="18" />
        {pips.map((pip) => {
          const position = DIE_POSITIONS[pip]
          return position ? <circle key={pip} cx={position[0]} cy={position[1]} r="6.5" /> : null
        })}
      </svg>
    </span>
  )
}

function ComboIcons({
  card,
  buildings,
}: {
  card: BuildingCard
  buildings: Record<string, number>
}) {
  if (!card.combo?.length) {
    return null
  }

  const bonus = card.combo.reduce((total, combo) => {
    const count = Math.min(
      buildings[combo.buildingId] ?? 0,
      combo.maxCount ?? 1,
    )
    return total + count * combo.amount
  }, 0)
  const possibleBonus = card.combo.reduce(
    (total, combo) => total + (combo.maxCount ?? 1) * combo.amount,
    0,
  )
  const partnerCards = card.combo.map((combo) =>
    BUILDINGS.find((entry) => entry.id === combo.buildingId),
  )
  const description = card.combo
    .map((combo) => {
      const partner = BUILDINGS.find((entry) => entry.id === combo.buildingId)
      return partner ? `${partner.name}があると追加コイン` : ''
    })
    .filter(Boolean)
    .join('、')

  return (
    <div
      className={`combo-strip ${bonus > 0 ? 'is-ready' : ''}`}
      role="img"
      aria-label={`${description}。現在の追加は${bonus}コイン`}
      title={description}
    >
      {partnerCards.map((partner, index) => (
        <span
          className={`combo-partner ${buildings[card.combo?.[index]?.buildingId ?? ''] ? 'is-owned' : ''}`}
          key={partner?.id ?? index}
          aria-hidden="true"
        >
          {partner?.icon ?? '❔'}
        </span>
      ))}
      <span className="combo-arrow" aria-hidden="true">→</span>
      <span className="combo-reward"><span aria-hidden="true">🪙</span> +{bonus || possibleBonus}</span>
    </div>
  )
}

function completedGoals(player: PlayerState): number {
  return PROJECTS.filter((project) => player.projects[project.id]).length
}

function playerRank(player: PlayerState, players: PlayerState[]): number {
  const goals = completedGoals(player)
  return 1 + players.filter((other) => {
    if (other.id === player.id) {
      return false
    }
    const otherGoals = completedGoals(other)
    return otherGoals > goals || (otherGoals === goals && other.coins > player.coins)
  }).length
}

function getTownProgress(player: PlayerState) {
  const totalBuildings = BUILDINGS.reduce(
    (total, card) => total + (player.buildings[card.id] ?? 0),
    0,
  )
  const level = totalBuildings >= 10 ? 3 : totalBuildings >= 5 ? 2 : 1
  const levelName = level === 3 ? 'りっぱな街' : level === 2 ? 'にぎやかな町' : '小さな村'
  return { totalBuildings, level, levelName }
}

function TownSummary({ player }: { player: PlayerState }) {
  const { totalBuildings, level, levelName } = getTownProgress(player)
  const icon = level === 3 ? '🌆' : level === 2 ? '🏘️' : '🏡'

  return (
    <div
      className="town-summary"
      role="img"
      aria-label={`${player.name}の街。レベル${level}、${levelName}、施設${totalBuildings}けん`}
    >
      <span aria-hidden="true">{icon}</span>
      <strong>Lv.{level} {levelName}</strong>
      <small>🏘️ {totalBuildings}けん</small>
    </div>
  )
}

function CityScene({ player }: { player: PlayerState }) {
  const { totalBuildings, level, levelName } = getTownProgress(player)
  const skyline = BUILDINGS.flatMap((card) =>
    Array.from(
      { length: Math.min(player.buildings[card.id] ?? 0, 3) },
      (_, index) => ({ card, key: `${card.id}-${index}` }),
    ),
  ).slice(0, 10)

  return (
    <div
      className={`city-scene city-level-${level}`}
      role="img"
      aria-label={`${player.name}の街。レベル${level}、${levelName}、施設${totalBuildings}けん`}
    >
      <div className="city-sky" aria-hidden="true">
        <span className="city-sun">☀️</span>
        <div className="city-skyline">
          <span className="city-home">🏠</span>
          {skyline.map(({ card, key }) => (
            <span className="city-building" key={key}>{card.icon}</span>
          ))}
        </div>
        {level >= 2 && <span className="city-resident">🚶</span>}
        {level >= 3 && <span className="city-lamp">💡</span>}
      </div>
      <div className="city-road" aria-hidden="true">
        <span>🛣️</span>
        {level >= 2 && <span>🚲</span>}
        {level >= 3 && <span>🚗</span>}
      </div>
      <div className="city-caption">
        <strong>Lv.{level} {levelName}</strong>
        <span>🏘️ 施設 {totalBuildings}けん</span>
      </div>
    </div>
  )
}

function isStoredPlayer(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const player = value as Record<string, unknown>
  return (
    typeof player.id === 'string' &&
    typeof player.name === 'string' &&
    typeof player.isCpu === 'boolean' &&
    typeof player.coins === 'number' &&
    (player.supportTicket === undefined || typeof player.supportTicket === 'boolean') &&
    typeof player.buildings === 'object' &&
    player.buildings !== null &&
    typeof player.projects === 'object' &&
    player.projects !== null
  )
}

function isStoredGame(value: unknown): value is GameState {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const game = value as Record<string, unknown>
  return (
    (game.phase === 'roll' || game.phase === 'build' || game.phase === 'gameover') &&
    typeof game.turnNumber === 'number' &&
    typeof game.currentPlayerIndex === 'number' &&
    (game.marketSize === undefined ||
      game.marketSize === 'small' ||
      game.marketSize === 'medium' ||
      game.marketSize === 'large') &&
    Array.isArray(game.players) &&
    game.players.every(isStoredPlayer) &&
    typeof game.supply === 'object' &&
    game.supply !== null &&
    Array.isArray(game.logs) &&
    Array.isArray(game.undoStack) &&
    (typeof game.winnerId === 'string' || game.winnerId === null)
  )
}

function readSavedGame(): { game: GameState | null; warning: string } {
  let raw: string | null
  let hasPreviousSave = false
  try {
    raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw === null) {
      hasPreviousSave = window.localStorage.getItem(PREVIOUS_STORAGE_KEY) !== null
    }
  } catch (error) {
    if (error instanceof DOMException) {
      return {
        game: null,
        warning: 'ブラウザーの保存領域を読み込めませんでした。',
      }
    }
    throw error
  }

  if (raw === null) {
    return {
      game: null,
      warning: hasPreviousSave
        ? 'カードが新しくなったので、前のゲームはつづけられません。新しいゲームをはじめてね。'
        : '',
    }
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch (error) {
    if (error instanceof SyntaxError) {
      return {
        game: null,
        warning: '保存データを読み取れません。新しいゲームを開始できます。',
      }
    }
    throw error
  }

  return isStoredGame(parsed)
    ? { game: parsed, warning: '' }
    : {
        game: null,
        warning: '保存データの形式が古いか壊れています。新しいゲームを開始してください。',
      }
}

function stepCpu(
  state: GameState,
  playSound?: (effect: SoundEffect) => void,
): GameState {
  if (state.phase === 'roll') {
    const next = rollDice(state)
    playSound?.('dice')
    if (next.lastRoll?.income?.length) {
      playSound?.('coin')
    }
    return next
  }

  if (state.phase !== 'build') {
    return state
  }

  const choice = chooseCpuAction(state)
  if (choice.kind === 'project') {
    const next = purchaseProject(state, choice.id)
    playSound?.(next.phase === 'gameover' ? 'win' : 'build')
    return next
  }
  if (choice.kind === 'building') {
    const next = purchaseBuilding(state, choice.id)
    playSound?.('build')
    return next
  }
  return passTurn(state)
}

function SetupScreen({
  onStart,
  warning,
}: {
  onStart: (players: PlayerSetup[], marketSize: MarketSize) => void
  warning: string
}) {
  const [playerCount, setPlayerCount] = useState(2)
  const [marketSize, setMarketSize] = useState<MarketSize>('small')
  const [players, setPlayers] = useState<PlayerSetup[]>([
    { name: 'プレイヤー1', isCpu: false },
    { name: 'プレイヤー2', isCpu: true },
  ])

  function resizePlayers(count: number) {
    setPlayerCount(count)
    setPlayers((current) =>
      Array.from(
        { length: count },
        (_, index) =>
          current[index] ?? {
            name: `プレイヤー${index + 1}`,
            isCpu: false,
          },
      ),
    )
  }

  function changePlayer(index: number, patch: Partial<PlayerSetup>) {
    setPlayers((current) =>
      current.map((player, playerIndex) =>
        playerIndex === index ? { ...player, ...patch } : player,
      ),
    )
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onStart(players, marketSize)
  }

  return (
    <main className="setup-page">
      <header className="brand">
        <span className="brand-mark" aria-hidden="true">🏘️</span>
        <span>あかりのまち</span>
      </header>

      <section className="setup-card">
        <p className="eyebrow">🎲 2〜4人であそべる</p>
        <h1>まちをつくろう！</h1>
        <p className="setup-intro">
          サイコロをふって、コインをあつめよう。
          すてきなまちをつくった人のかち！
        </p>

        {warning && <p className="notice warning" role="status">{warning}</p>}

        <form onSubmit={submit} className="setup-form">
          <label className="field-label" htmlFor="player-count">なんにんであそぶ？</label>
          <select
            id="player-count"
            value={playerCount}
            onChange={(event) => resizePlayers(Number(event.currentTarget.value))}
          >
            {[2, 3, 4].map((count) => (
              <option value={count} key={count}>{count}人</option>
            ))}
          </select>

          <fieldset className="market-size-picker">
            <legend>まちの大きさをえらぼう</legend>
            <div className="market-size-options">
              {MARKET_SIZE_OPTIONS.map((option) => (
                <label
                  className={`market-size-option ${marketSize === option.id ? 'is-selected' : ''}`}
                  key={option.id}
                >
                  <input
                    type="radio"
                    name="market-size"
                    value={option.id}
                    checked={marketSize === option.id}
                    onChange={() => setMarketSize(option.id)}
                  />
                  <span className="market-size-icon" aria-hidden="true">{option.icon}</span>
                  <strong>{option.label}</strong>
                  <span>{MARKET_BUILDING_IDS[option.id].length}しゅるい</span>
                  <small>{option.description}</small>
                </label>
              ))}
            </div>
            <p className="market-size-help">お店にならぶカードの種類をえらべるよ。</p>
          </fieldset>

          <div className="setup-players">
            {players.map((player, index) => (
              <div className="setup-player" key={index}>
                <label htmlFor={`player-name-${index}`}>{index + 1}ばんのなまえ</label>
                <input
                  id={`player-name-${index}`}
                  value={player.name}
                  maxLength={16}
                  onChange={(event) =>
                    changePlayer(index, { name: event.currentTarget.value })
                  }
                  required
                />
                <label className="cpu-toggle">
                  <input
                    type="checkbox"
                    checked={player.isCpu}
                    onChange={(event) =>
                      changePlayer(index, { isCpu: event.currentTarget.checked })
                    }
                  />
                  <span>🤖 ロボットとあそぶ</span>
                </label>
              </div>
            ))}
          </div>
          <button type="submit" className="button primary wide">
            🎉 はじめる！
          </button>
        </form>

        <p className="setup-footnote">
          💾 あそびのつづきは、この端末にほぞんされます。
        </p>
      </section>
    </main>
  )
}

function RulesDialog({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="rules-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rules-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="dialog-heading">
          <div>
            <p className="eyebrow">🎲 あそびかた</p>
            <h2 id="rules-title">4つのステップ</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="とじる">
            ×
          </button>
        </div>
        <ol className="rules-list">
          <li><span className="rule-picture" aria-hidden="true">🎲</span><strong>サイコロをふる</strong><span>でた目と同じ施設がうごくよ。</span></li>
          <li><span className="rule-picture" aria-hidden="true">🪙</span><strong>コインをもらう</strong><span>施設のコンボで、もっともらえるよ。</span></li>
          <li><span className="rule-picture" aria-hidden="true">🏗️</span><strong>まちをそだてる</strong><span>施設を1つたてるか、コインで街の目標を1つ完成させよう。</span></li>
          <li><span className="rule-picture" aria-hidden="true">🏆</span><strong>街の目標を4つ完成！</strong><span>いちばんはやく完成した人のかち！</span></li>
        </ol>
        <p className="rules-note">施設がふえると街も大きくなるよ。コインがいちばん少ない人には、建設で使える応援チケットが届くことがあるよ。</p>
        <button type="button" className="button primary wide" onClick={onClose}>あそびにもどる</button>
      </section>
    </div>
  )
}

function App() {
  const [initial] = useState(readSavedGame)
  const [game, setGame] = useState<GameState | null>(initial.game)
  const [storageWarning, setStorageWarning] = useState(initial.warning)
  const [actionError, setActionError] = useState('')
  const [showRules, setShowRules] = useState(false)
  const [cpuPaused, setCpuPaused] = useState(false)
  const [fastForward, setFastForward] = useState(false)
  const [soundEnabled, setSoundEnabled] = useState(false)
  const [soundWarning, setSoundWarning] = useState('')
  const audioContextRef = useRef<AudioContext | null>(null)

  const playSound = useCallback((effect: SoundEffect) => {
    if (!soundEnabled || typeof window.AudioContext === 'undefined') {
      return
    }

    try {
      const context = audioContextRef.current ?? new window.AudioContext()
      audioContextRef.current = context
      if (context.state === 'suspended') {
        void context.resume().catch(() => {
          setSoundWarning('効果音を再生できません。ブラウザーの音声設定を確認してください。')
        })
      }

      const notes: Record<SoundEffect, number[]> = {
        dice: [392, 523],
        coin: [659, 880],
        build: [440, 554, 659],
        win: [523, 659, 784, 1047],
      }
      const now = context.currentTime
      notes[effect].forEach((frequency, index) => {
        const start = now + index * 0.075
        const oscillator = context.createOscillator()
        const volume = context.createGain()
        oscillator.type = effect === 'dice' ? 'triangle' : 'sine'
        oscillator.frequency.setValueAtTime(frequency, start)
        volume.gain.setValueAtTime(0.0001, start)
        volume.gain.exponentialRampToValueAtTime(0.035, start + 0.015)
        volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.18)
        oscillator.connect(volume)
        volume.connect(context.destination)
        oscillator.start(start)
        oscillator.stop(start + 0.19)
      })
    } catch (error) {
      if (error instanceof DOMException) {
        setSoundWarning('効果音を再生できません。ブラウザーの音声設定を確認してください。')
        return
      }
      throw error
    }
  }, [soundEnabled])

  useEffect(() => {
    const context = audioContextRef.current
    if (!soundEnabled || !context) {
      return
    }

    const melody = [523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880, 698.46]
    let noteIndex = 0
    let interval: number | undefined
    const playNote = () => {
      try {
        const oscillator = context.createOscillator()
        const volume = context.createGain()
        const start = context.currentTime
        oscillator.type = 'sine'
        oscillator.frequency.setValueAtTime(melody[noteIndex % melody.length] ?? 523.25, start)
        volume.gain.setValueAtTime(0.0001, start)
        volume.gain.exponentialRampToValueAtTime(0.012, start + 0.04)
        volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.42)
        oscillator.connect(volume)
        volume.connect(context.destination)
        oscillator.start(start)
        oscillator.stop(start + 0.44)
        noteIndex += 1
      } catch (error) {
        if (error instanceof DOMException) {
          setSoundWarning('BGMを再生できません。効果音はオフにできます。')
          if (interval !== undefined) {
            window.clearInterval(interval)
          }
          return
        }
        throw error
      }
    }

    playNote()
    interval = window.setInterval(playNote, 560)
    return () => {
      if (interval !== undefined) {
        window.clearInterval(interval)
      }
    }
  }, [soundEnabled])

  useEffect(() => () => {
    const context = audioContextRef.current
    if (context && context.state !== 'closed') {
      void context.close()
    }
  }, [])

  const saveGame = useCallback((next: GameState) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      setStorageWarning('')
    } catch (error) {
      if (error instanceof DOMException) {
        setStorageWarning('自動保存に失敗しました。ブラウザーの保存領域を確認してください。')
        return
      }
      throw error
    }
  }, [])

  const dispatch = useCallback(
    (action: (state: GameState) => GameState) => {
      if (!game) {
        return
      }
      try {
        const next = action(game)
        setGame(next)
        saveGame(next)
        setActionError('')
      } catch (error) {
        if (error instanceof Error) {
          setActionError(error.message)
          return
        }
        throw error
      }
    },
    [game, saveGame],
  )

  const currentPlayer = game?.players[game.currentPlayerIndex]
  const isCpuTurn = currentPlayer?.isCpu === true && game?.phase !== 'gameover'

  useEffect(() => {
    if (!game || !isCpuTurn || cpuPaused || game.phase === 'gameover') {
      return
    }
    const timer = window.setTimeout(
      () => dispatch((state) => stepCpu(state, playSound)),
      fastForward ? 100 : 650,
    )
    return () => window.clearTimeout(timer)
  }, [game, isCpuTurn, cpuPaused, fastForward, dispatch, playSound])

  function toggleSound() {
    const enabled = !soundEnabled
    if (!enabled) {
      setSoundEnabled(false)
      setSoundWarning('')
      return
    }

    try {
      if (typeof window.AudioContext !== 'undefined') {
        const context = audioContextRef.current ?? new window.AudioContext()
        audioContextRef.current = context
        if (context.state === 'suspended') {
          void context.resume().catch(() => {
            setSoundWarning('効果音を再生できません。ブラウザーの音声設定を確認してください。')
          })
        }
      }
      setSoundEnabled(true)
      setSoundWarning('')
    } catch (error) {
      if (error instanceof DOMException) {
        setSoundEnabled(false)
        setSoundWarning('効果音を準備できません。ブラウザーの音声設定を確認してください。')
        return
      }
      throw error
    }
  }

  function startGame(players: PlayerSetup[], marketSize: MarketSize) {
    try {
      const next = createGame(players, marketSize)
      setGame(next)
      saveGame(next)
      setStorageWarning('')
      setActionError('')
      setCpuPaused(false)
    } catch (error) {
      if (error instanceof Error) {
        setActionError(error.message)
        return
      }
      throw error
    }
  }

  function resetGame() {
    if (!window.confirm('いまのあそびをけして、さいしょからはじめる？')) {
      return
    }
    try {
      window.localStorage.removeItem(STORAGE_KEY)
      window.localStorage.removeItem(PREVIOUS_STORAGE_KEY)
      setGame(null)
      setActionError('')
      setStorageWarning('')
    } catch (error) {
      if (error instanceof DOMException) {
        setStorageWarning('保存データを消去できませんでした。')
        return
      }
      throw error
    }
  }

  if (!game) {
    return (
      <>
        <SetupScreen onStart={startGame} warning={storageWarning} />
        {actionError && <p className="floating-error" role="alert">{actionError}</p>}
      </>
    )
  }

  const winner = game.players.find((player) => player.id === game.winnerId)
  const currentPlayerCanAct = currentPlayer !== undefined && !currentPlayer.isCpu
  const projectDiscount = currentPlayer?.projects.reading_garden === true
  const availableBuildings = getBuildingsForMarketSize(game.marketSize)
  const rollForecast = game.phase !== 'gameover'
    ? Array.from({ length: 6 }, (_, index) => {
        const value = index + 1
        const income = calculateRollIncome(game, value)
        const playerIncomes = game.players.map((player) => {
          const lines = income.filter((line) => line.playerId === player.id)
          return {
            player,
            amount: lines.reduce((total, line) => total + line.amount, 0),
            icons: lines.slice(0, 2).map((line) => line.icon),
            moreCount: Math.max(0, lines.length - 2),
            sourceNames: lines.map((line) => line.sourceName),
          }
        })
        const currentIncome =
          playerIncomes.find((entry) => entry.player.id === currentPlayer?.id)?.amount ?? 0
        return { value, playerIncomes, currentIncome }
      })
    : []
  const bestForecast = Math.max(0, ...rollForecast.map((entry) => entry.currentIncome))
  const recommendedBuildingId = currentPlayerCanAct
    ? getRecommendedBuildingId(game)
    : null
  const playerRanks = new Map(
    game.players.map((player) => [player.id, playerRank(player, game.players)]),
  )
  const rollIncomeByPlayer = (game.lastRoll?.income ?? [])
    .reduce<Array<{ playerId: string; playerName: string; amount: number; lines: RollIncomeLine[] }>>(
      (groups, line) => {
        const existing = groups.find((group) => group.playerId === line.playerId)
        if (existing) {
          existing.amount += line.amount
          existing.lines.push(line)
        } else {
          groups.push({
            playerId: line.playerId,
            playerName: line.playerName,
            amount: line.amount,
            lines: [line],
          })
        }
        return groups
      },
      [],
    )
  const currentRollIncome =
    rollIncomeByPlayer.find((group) => group.playerId === currentPlayer?.id)?.amount ?? 0
  const activatedBuildings = game.lastRoll
    ? availableBuildings.filter(
        (card) =>
          card.dice.some((value) => value === game.lastRoll?.value) &&
          game.players.some(
            (player, index) =>
              (player.buildings[card.id] ?? 0) > 0 &&
              (card.activation === 'any' || index === game.currentPlayerIndex),
          ),
      )
    : []

  return (
    <main className={`game-shell ${currentPlayerCanAct && game.phase === 'roll' ? 'is-roll-ready' : ''}`}>
      <header className="game-header">
        <a className="brand" href="./" aria-label="あかりのまち ホーム">
          <span className="brand-mark" aria-hidden="true">🏘️</span>
          <span>あかりのまち</span>
        </a>
        <div className="header-actions">
          <button className="button subtle" onClick={() => setShowRules(true)}>📖 あそびかた</button>
          <button
            className="button subtle sound-toggle"
            onClick={toggleSound}
            disabled={typeof window.AudioContext === 'undefined'}
            aria-pressed={soundEnabled}
          >
            {soundEnabled ? '🔊 音あり' : '🔇 音なし'}
          </button>
          <button
            className="button subtle"
            onClick={() => dispatch(undoGame)}
            disabled={game.undoStack.length === 0}
          >
            ↩️ ひとつもどる
          </button>
          <button className="button subtle" onClick={resetGame}>🔄 はじめから</button>
        </div>
      </header>

      {(storageWarning || actionError || soundWarning) && (
        <div className="notice-row">
          {storageWarning && <p className="notice warning" role="status">{storageWarning}</p>}
          {actionError && <p className="notice error" role="alert">{actionError}</p>}
          {soundWarning && <p className="notice warning" role="status">{soundWarning}</p>}
        </div>
      )}

      <section className={`turn-banner player-color-${game.currentPlayerIndex % 4}`}>
        <div className="turn-copy">
          <p className="eyebrow">{game.phase === 'gameover' ? '🏆 ゲームおわり' : `${game.turnNumber}かいめ`}</p>
          <h1>
            {winner
              ? `${winner.name}のかち！`
              : currentPlayer
                ? `${currentPlayer.name}の手番`
                : 'ゲーム進行中'}
          </h1>
          {!winner && currentPlayer && (
            <p className="turn-description">
              {game.phase === 'roll'
                ? 'サイコロをふってみよう！'
                : '施設をたてる？街の目標を完成させる？'}
            </p>
          )}
        </div>
        {currentPlayer && !winner && (
          <div className="turn-meta">
            <span className={`player-badge ${currentPlayer.isCpu ? 'cpu' : ''}`}>
              {currentPlayer.isCpu ? '🤖 ロボット' : '🙂 にんげん'}
            </span>
            <span className="rank-badge">{playerRanks.get(currentPlayer.id) ?? 1}位</span>
            <span className="coin-total"><span aria-hidden="true">🪙</span> {currentPlayer.coins}</span>
            {currentPlayer.supportTicket && <span className="support-ticket">🎟️ 建設 −1</span>}
          </div>
        )}
      </section>

      {winner && (
        <section className="winner-celebration" aria-live="polite">
          <span className="celebration-sparkle" aria-hidden="true">✨ 🎉 ✨</span>
          <p className="eyebrow">🏆 まちが完成！</p>
          <h2>{winner.name}の街ができあがったよ！</h2>
          <p>みんなでつくった街を見てみよう。</p>
          <CityScene player={winner} />
          <button className="button primary" onClick={resetGame}>🔄 もう一度あそぶ</button>
        </section>
      )}

      {isCpuTurn && (
        <section className="cpu-controls" aria-label="ロボットのうごかしかた">
          <span>ロボット</span>
          <button className="button small" onClick={() => setCpuPaused((paused) => !paused)}>
            {cpuPaused ? '▶️ つづける' : '⏸️ まつ'}
          </button>
          <button className="button small" onClick={() => setFastForward((fast) => !fast)}>
            {fastForward ? '🐢 ゆっくり' : '⚡ はやく'}
          </button>
          {cpuPaused && (
            <button className="button small primary" onClick={() => dispatch(stepCpu)}>
              1つすすめる
            </button>
          )}
        </section>
      )}

      {game.phase !== 'gameover' && (
        <section className="dice-panel" aria-label="サイコロと収入の予想">
          <section className="roll-forecast" aria-labelledby="roll-forecast-title">
            <div className="forecast-heading">
              <div>
                <p className="eyebrow">🔎 ふる前の予想</p>
                <h3 id="roll-forecast-title">どの目がでると、どうなる？</h3>
              </div>
              {bestForecast > 0 && (
                <span className="forecast-maximum">いちばん多い目 🪙 +{bestForecast}</span>
              )}
            </div>
            <p className="forecast-help">出目ごとに、みんながもらえるコインを見てみよう。</p>
            <div className="forecast-table-wrap">
              <table className="forecast-table">
                <caption className="sr-only">
                  {currentPlayer?.name ?? 'プレイヤー'}の番にそれぞれの目が出たとき、プレイヤーがもらうコイン
                </caption>
                <thead>
                  <tr>
                    <th scope="col">🎲 目</th>
                    {game.players.map((player) => (
                      <th
                        className={player.id === currentPlayer?.id ? 'is-current' : ''}
                        scope="col"
                        key={player.id}
                      >
                        <span aria-hidden="true">{player.isCpu ? '🤖' : '🙂'}</span>
                        <span className="forecast-player-name">{player.name}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rollForecast.map(({ value, playerIncomes, currentIncome }) => (
                    <tr
                      className={currentIncome === bestForecast && bestForecast > 0 ? 'is-best' : ''}
                      key={value}
                    >
                      <th className="forecast-die" scope="row">
                        <DieFace value={value} />
                      </th>
                      {playerIncomes.map(({ player, amount, icons, moreCount, sourceNames }) => (
                        <td
                          className={player.id === currentPlayer?.id ? 'is-current' : ''}
                          key={player.id}
                          aria-label={`${player.name}: ${amount}コイン${sourceNames.length > 0 ? `、${sourceNames.join('、')}` : ''}`}
                        >
                          <strong className="forecast-cell-amount">
                            {amount > 0 ? `+${amount}` : '0'}
                            <span aria-hidden="true">🪙</span>
                          </strong>
                          <span className="forecast-cell-icons" aria-hidden="true">
                            {icons.map((icon, index) => <span key={`${icon}-${index}`}>{icon}</span>)}
                            {moreCount > 0 && <small>+{moreCount}</small>}
                            {icons.length === 0 && <small>—</small>}
                          </span>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {game.lastRoll && (
            <section
              className="roll-result roll-result-enter"
              key={`${game.turnNumber}-${game.currentPlayerIndex}-${game.lastRoll.value}`}
              aria-live="polite"
            >
              <DieFace value={game.lastRoll.value} size="large" animate />
              <div className="roll-result-copy">
                <p className="eyebrow">でた目</p>
                <strong>{game.lastRoll.value}</strong>
              </div>
              <div
                className="roll-current-income"
                aria-label={`${currentPlayer?.name ?? 'プレイヤー'}がもらったコイン ${currentRollIncome}`}
              >
                <span aria-hidden="true">🪙</span>
                <strong>+{currentRollIncome}</strong>
                <small>{currentPlayer?.name ?? 'じぶん'}がもらったよ</small>
              </div>
              <div className="roll-activated-icons" role="group" aria-label="うごいた施設">
                {activatedBuildings.length > 0
                  ? activatedBuildings.map((card) => (
                      <span key={card.id} role="img" title={card.name} aria-label={card.name}>
                        {card.icon}
                      </span>
                    ))
                  : <span role="img" aria-label="うごいた施設はありません">💤</span>}
              </div>
              <p className="roll-hint">この目の施設がうごいたよ！</p>
              <div className="roll-breakdown" aria-label="コインの内訳">
                {rollIncomeByPlayer.length > 0
                  ? rollIncomeByPlayer.map((group) => (
                      <article className="income-player" key={group.playerId}>
                        <strong>{group.playerName} <span>🪙 +{group.amount}</span></strong>
                        <ul>
                          {group.lines.map((line, index) => (
                            <li key={`${line.sourceId}-${index}`}>
                              <span className="income-source">
                                <span aria-hidden="true">{line.icon}</span>
                                {line.sourceName}
                              </span>
                              <span className="income-detail">
                                {line.baseAmount > 0 && <small>基本 +{line.baseAmount}</small>}
                                {line.comboAmount > 0 && <small>コンボ +{line.comboAmount}</small>}
                                {line.projectAmount > 0 && <small>目標 +{line.projectAmount}</small>}
                              </span>
                              <b>+{line.amount}</b>
                            </li>
                          ))}
                        </ul>
                      </article>
                    ))
                  : <p className="no-income">今回はコインをもらえる施設がなかったよ。</p>}
              </div>
            </section>
          )}
          <div className={`roll-action ${game.phase === 'roll' ? 'roll-action-ready' : 'roll-action-complete'}`}>
            <div>
              <span className="roll-action-icon" aria-hidden="true">🎲</span>
              <h3>{game.phase === 'roll' ? 'サイコロをひとつふろう' : 'サイコロをふったよ！'}</h3>
              <p>{game.phase === 'roll' ? 'でた目の施設から、コインがもらえるよ。' : '出目とコインを見ながら、施設をえらぼう。'}</p>
            </div>
            {game.phase === 'roll'
              ? currentPlayerCanAct
                ? (
                  <button
                    className="button primary"
                    onClick={() => dispatch((state) => {
                      const next = rollDice(state)
                      playSound('dice')
                      if (next.lastRoll?.income?.length) {
                        playSound('coin')
                      }
                      return next
                    })}
                  >
                    🎲 ふる！
                  </button>
                )
                : (
                  <span className="waiting-message">
                    {cpuPaused ? '⏸️ おやすみ中' : '🤖 ロボットが考え中…'}
                  </span>
                )
              : (
                <span className="roll-complete-badge">✅ 出目 {game.lastRoll?.value ?? '—'}</span>
              )}
          </div>
        </section>
      )}

      <section className="board-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">🏘️ みんなのまち</p>
            <h2>プレイヤー</h2>
          </div>
          <span className="muted">{game.players.length}人であそんでいるよ</span>
        </div>
        <div className="player-grid">
          {game.players.map((player, index) => {
            const goalCount = completedGoals(player)
            const rank = playerRanks.get(player.id) ?? index + 1
            return (
            <article
              className={`player-card player-color-${index % 4} ${index === game.currentPlayerIndex && game.phase !== 'gameover' ? 'is-active' : ''}`}
              key={player.id}
            >
              <div className="player-card-top">
                <div>
                  <span className="player-number">{index + 1}ばん</span>
                  <h3>{player.name}</h3>
                </div>
                <div className="player-card-badges">
                  <span className={`player-badge ${player.isCpu ? 'cpu' : ''}`}>
                    {player.isCpu ? '🤖 ロボット' : '🙂 にんげん'}
                  </span>
                  <span className="rank-badge">{rank}位</span>
                </div>
              </div>
              <div className="player-status-row">
                <p className="player-coins">
                  <span className="coin-value" key={player.coins}><span aria-hidden="true">🪙</span> {player.coins}</span>
                  <small>コイン</small>
                </p>
                <TownSummary player={player} />
                {player.supportTicket && (
                  <span
                    className="support-ticket"
                    aria-label="応援チケット、施設の建設が1コイン安くなる"
                  >
                    🎟️ 建設 −1
                  </span>
                )}
              </div>
              <div className="player-goals">
                <div className="progress-label">
                  <span>🏆 目標</span>
                  <strong>{goalCount} / {PROJECTS.length}</strong>
                </div>
                <div className="project-progress" role="group" aria-label={`街の目標 ${goalCount} / ${PROJECTS.length}`}>
                  {PROJECTS.map((project) => (
                    <span
                      className={player.projects[project.id] ? 'project-dot complete' : 'project-dot'}
                      key={project.id}
                      title={project.name}
                      role="img"
                      aria-label={`${project.name}${player.projects[project.id] ? 'できた' : 'まだ'}`}
                    >
                      {project.icon}
                    </span>
                  ))}
                </div>
              </div>
              <div className="owned-buildings">
                {BUILDINGS.filter((card) => player.buildings[card.id] > 0).map((card) => (
                  <span className="owned-chip" key={card.id} title={card.name} aria-label={`${card.name} ${player.buildings[card.id]}こ`}>
                    <span aria-hidden="true">{card.icon}</span><b>×{player.buildings[card.id]}</b>
                  </span>
                ))}
              </div>
            </article>
            )
          })}
        </div>
      </section>

      {game.phase === 'build' && (
        <section className="action-section">
          <div className="section-heading">
            <div>
              <p className="eyebrow">🏗️ {currentPlayer?.name ?? 'プレイヤー'}がつくる番</p>
              <h2>なにをする？</h2>
            </div>
            <span className="phase-pill">2️⃣ えらぶ</span>
          </div>

          {game.phase === 'build' && (
            <>
              {currentPlayerCanAct ? (
                <>
                  <div className="market-heading">
                    <h3>🏘️ たてたい施設をえらぼう</h3>
                    <span>
                      {currentPlayer.supportTicket
                        ? '🎟️ 応援チケットで建設が1コイン安くなるよ'
                        : '1回に1つ · コインをつかうよ'}
                    </span>
                  </div>
                  <div className="market-grid">
                    {availableBuildings.map((card) => {
                      const cost = Math.max(
                        1,
                        card.cost -
                          (projectDiscount ? 1 : 0) -
                          (currentPlayer.supportTicket ? 1 : 0),
                      )
                      const stock = game.supply[card.id] ?? 0
                      const isTriggered = activatedBuildings.some((entry) => entry.id === card.id)
                      const expectedIncome = Math.round(
                        getExpectedBuildingIncomePerRound(game, card.id) * 6,
                      )
                      return (
                        <article className={`market-card tag-${card.tag} ${isTriggered ? 'is-triggered' : ''}`} key={card.id}>
                          <div className="market-card-top">
                            <span className="building-icon" aria-hidden="true">{card.icon}</span>
                            <span className="card-cost" aria-label={`${cost}コイン`}>
                              <span aria-hidden="true">🪙</span> {cost}
                            </span>
                          </div>
                          <div className="market-card-title">
                            <h4>{card.name}</h4>
                            {recommendedBuildingId === card.id && (
                              <span
                                className="recommended-badge"
                                title="1周あたりの追加収入を、建設費で比べたおすすめ"
                              >
                                ⭐ おすすめ
                              </span>
                            )}
                          </div>
                          <span className="building-role">{BUILDING_ROLE_LABELS[card.tag]}</span>
                          <div className="card-trigger">
                            <span className="trigger-dice" role="img" aria-label={`出目 ${card.dice.join(' または ')}`}>
                              {card.dice.map((value) => <DieFace value={value} key={value} />)}
                            </span>
                            <span className="trigger-player" role="img" aria-label={card.activation === 'any' ? 'だれかの番' : '自分の番'}>
                              <span aria-hidden="true">{card.activation === 'any' ? '👥' : '🙋'}</span>
                              <small>{card.activation === 'any' ? 'みんな' : 'じぶん'}</small>
                            </span>
                            <span className="base-income" role="img" aria-label={`基本の収入 ${card.effect.amount}コイン`}>
                              🪙 +{card.effect.amount}
                            </span>
                          </div>
                          <div className="expected-income" aria-label={`建てたとき、6周で約${expectedIncome}コインの収入`}>
                            <span>🎲 6周のよそう</span>
                            <strong>🪙 +{expectedIncome}</strong>
                          </div>
                          <ComboIcons card={card} buildings={currentPlayer.buildings} />
                          <p className="card-description">{card.description}</p>
                          <div className="market-card-bottom">
                            <button
                              className="button build-button"
                              disabled={currentPlayer.coins < cost || stock === 0}
                              onClick={() => dispatch((state) => {
                                const next = purchaseBuilding(state, card.id)
                                playSound('build')
                                return next
                              })}
                              aria-label={`${card.name}を${cost}コインでたてる`}
                            >
                              {stock === 0 ? '売り切れ' : '🏗️ たてる'}
                            </button>
                          </div>
                          <span className="stock-count" aria-label={`のこり${stock}こ`}>残り {stock}</span>
                        </article>
                      )
                    })}
                  </div>

                  <div className="market-heading projects-heading">
                    <h3>🏆 コインで街の目標を完成させよう</h3>
                    <span>4つできたら、かち！</span>
                  </div>
                  <div className="project-grid">
                    {PROJECTS.map((project) => {
                      const complete = currentPlayer.projects[project.id]
                      return (
                        <article className={`project-card ${complete ? 'is-complete' : ''}`} key={project.id}>
                          <div className="project-card-top">
                            <span>{complete ? '✅ できた！' : '🎯 目標'}</span>
                            <strong>🪙 {project.cost}</strong>
                          </div>
                          <span className="project-icon" aria-hidden="true">{project.icon}</span>
                          <h4>{project.name}</h4>
                          <span className="project-effect" aria-hidden="true">{project.effectIcon}</span>
                          <p className="sr-only">{project.description}</p>
                          <button
                            className="button build-button"
                            disabled={complete || currentPlayer.coins < project.cost}
                            onClick={() => dispatch((state) => {
                              const next = purchaseProject(state, project.id)
                              playSound(next.phase === 'gameover' ? 'win' : 'build')
                              return next
                            })}
                          >
                            {complete ? '✅ できた！' : '🏗️ つくる'}
                          </button>
                        </article>
                      )
                    })}
                  </div>
                  <div className="pass-row">
                    <p>コインがたりないときは、おやすみしてもいいよ。</p>
                    <button className="button subtle" onClick={() => dispatch(passTurn)}>⏭️ つぎの人へ</button>
                  </div>
                </>
              ) : (
                <div className="cpu-build-message">
                  <span className="waiting-pulse" aria-hidden="true" />
                  <p>{cpuPaused ? 'おやすみ中。1つすすめるとロボットがうごくよ。' : '🤖 ロボットがえらんでいるよ…'}</p>
                </div>
              )}
            </>
          )}
        </section>
      )}

      <section className="log-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">📝 できごと</p>
            <h2>まちのニュース</h2>
          </div>
          <span className="muted">あたらしい順</span>
        </div>
        <ol className="log-list">
          {[...game.logs].reverse().slice(0, 12).map((log) => (
            <li key={log.id}>
              <span className="log-turn">{log.turn}回目</span>
              <span>{log.text}</span>
            </li>
          ))}
        </ol>
      </section>

      <footer className="game-footer">
        <span>あかりのまち</span>
        <span>💾 この端末にほぞん中</span>
      </footer>

      {showRules && <RulesDialog onClose={() => setShowRules(false)} />}
    </main>
  )
}

export default App
