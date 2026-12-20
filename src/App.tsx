import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { BUILDINGS, PROJECTS } from './engine/cards'
import { chooseCpuAction } from './engine/cpu'
import { createGame, undoGame } from './engine/gameState'
import { passTurn, purchaseBuilding, purchaseProject, rollDice } from './engine/rules'
import type { BuildingTag, GameState, PlayerSetup } from './engine/types'
import './App.css'

const STORAGE_KEY = 'town-lights-game-v1'
const TAG_LABELS: Record<BuildingTag, string> = {
  garden: '園芸',
  market: '市場',
  craft: '工芸',
  service: 'サービス',
  culture: '文化',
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
  try {
    raw = window.localStorage.getItem(STORAGE_KEY)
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
    return { game: null, warning: '' }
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

function stepCpu(state: GameState): GameState {
  if (state.phase === 'roll') {
    return rollDice(state)
  }

  if (state.phase !== 'build') {
    return state
  }

  const choice = chooseCpuAction(state)
  if (choice.kind === 'project') {
    return purchaseProject(state, choice.id)
  }
  if (choice.kind === 'building') {
    return purchaseBuilding(state, choice.id)
  }
  return passTurn(state)
}

function SetupScreen({
  onStart,
  warning,
}: {
  onStart: (players: PlayerSetup[]) => void
  warning: string
}) {
  const [playerCount, setPlayerCount] = useState(2)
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
    onStart(players)
  }

  return (
    <main className="setup-page">
      <header className="brand">
        <span className="brand-mark" aria-hidden="true">灯</span>
        <span>灯りの街</span>
      </header>

      <section className="setup-card">
        <p className="eyebrow">PASS &amp; PLAY · 2–4 PLAYERS</p>
        <h1>街に、灯りをともそう。</h1>
        <p className="setup-intro">
          サイコロの出目で街の施設を動かし、コインを集めて公共計画を完成させましょう。
          同じ端末で、人間とCPUを自由に組み合わせて遊べます。
        </p>

        {warning && <p className="notice warning" role="status">{warning}</p>}

        <form onSubmit={submit} className="setup-form">
          <label className="field-label" htmlFor="player-count">プレイ人数</label>
          <select
            id="player-count"
            value={playerCount}
            onChange={(event) => resizePlayers(Number(event.currentTarget.value))}
          >
            {[2, 3, 4].map((count) => (
              <option value={count} key={count}>{count}人</option>
            ))}
          </select>

          <div className="setup-players">
            {players.map((player, index) => (
              <div className="setup-player" key={index}>
                <label htmlFor={`player-name-${index}`}>プレイヤー {index + 1}</label>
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
                  <span>CPUにする</span>
                </label>
              </div>
            ))}
          </div>
          <button type="submit" className="button primary wide">
            ゲームを始める
          </button>
        </form>

        <p className="setup-footnote">
          ゲームの進行状況はこの端末のブラウザーに自動保存されます。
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
            <p className="eyebrow">HOW TO PLAY</p>
            <h2 id="rules-title">遊びかた</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="閉じる">
            ×
          </button>
        </div>
        <ol className="rules-list">
          <li><strong>サイコロを振る</strong><span>2個の合計に一致する施設が発動します。</span></li>
          <li><strong>コインを集める</strong><span>施設の条件に応じて銀行からコインを受け取ります。</span></li>
          <li><strong>街を育てる</strong><span>施設を1軒建てるか、公共計画を1件完成させます。建設を見送ることもできます。</span></li>
          <li><strong>街の未来を完成させる</strong><span>4つの公共計画をすべて完成させた人が勝者です。</span></li>
        </ol>
        <p className="rules-note">
          施設の収入は銀行からのみです。手番の順番で各施設を解決し、CPUは少し待ってから行動します。
        </p>
        <button type="button" className="button primary wide" onClick={onClose}>ゲームに戻る</button>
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
      () => dispatch(stepCpu),
      fastForward ? 100 : 650,
    )
    return () => window.clearTimeout(timer)
  }, [game, isCpuTurn, cpuPaused, fastForward, dispatch])

  function startGame(players: PlayerSetup[]) {
    try {
      const next = createGame(players)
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
    if (!window.confirm('現在のゲームを保存データごと消して、新しく始めますか？')) {
      return
    }
    try {
      window.localStorage.removeItem(STORAGE_KEY)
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

  return (
    <main className="game-shell">
      <header className="game-header">
        <a className="brand" href="./" aria-label="灯りの街 ホーム">
          <span className="brand-mark" aria-hidden="true">灯</span>
          <span>灯りの街</span>
        </a>
        <div className="header-actions">
          <button className="button subtle" onClick={() => setShowRules(true)}>遊びかた</button>
          <button
            className="button subtle"
            onClick={() => dispatch(undoGame)}
            disabled={game.undoStack.length === 0}
          >
            1手戻す
          </button>
          <button className="button subtle" onClick={resetGame}>新しいゲーム</button>
        </div>
      </header>

      {(storageWarning || actionError) && (
        <div className="notice-row">
          {storageWarning && <p className="notice warning" role="status">{storageWarning}</p>}
          {actionError && <p className="notice error" role="alert">{actionError}</p>}
        </div>
      )}

      <section className="turn-banner">
        <div className="turn-copy">
          <p className="eyebrow">
            {game.phase === 'gameover' ? 'GAME COMPLETE' : `ROUND ${game.turnNumber}`}
          </p>
          <h1>
            {winner
              ? `${winner.name}の街に、灯りがともりました。`
              : currentPlayer
                ? `${currentPlayer.name}の手番`
                : 'ゲーム進行中'}
          </h1>
          {!winner && currentPlayer && (
            <p className="turn-description">
              {game.phase === 'roll'
                ? 'サイコロを振って、街の施設を動かしましょう。'
                : '施設を建てるか、公共計画を進めましょう。'}
            </p>
          )}
        </div>
        {currentPlayer && !winner && (
          <div className="turn-meta">
            <span className={`player-badge ${currentPlayer.isCpu ? 'cpu' : ''}`}>
              {currentPlayer.isCpu ? 'CPU' : '人間'}
            </span>
            <span className="coin-total"><span aria-hidden="true">◉</span> {currentPlayer.coins}</span>
          </div>
        )}
      </section>

      {isCpuTurn && (
        <section className="cpu-controls" aria-label="CPUの動作設定">
          <span>CPUのテンポ</span>
          <button className="button small" onClick={() => setCpuPaused((paused) => !paused)}>
            {cpuPaused ? '再開' : '一時停止'}
          </button>
          <button className="button small" onClick={() => setFastForward((fast) => !fast)}>
            {fastForward ? '通常速度' : '早送り'}
          </button>
          {cpuPaused && (
            <button className="button small primary" onClick={() => dispatch(stepCpu)}>
              CPUを1アクション進める
            </button>
          )}
        </section>
      )}

      {game.lastRoll && (
        <section className="roll-result" aria-live="polite">
          <div className="dice-pair" aria-label={`出目 ${game.lastRoll.values[0]} と ${game.lastRoll.values[1]}`}>
            {game.lastRoll.values.map((value, index) => (
              <span className="die" key={`${game.turnNumber}-${index}`}>{value}</span>
            ))}
          </div>
          <div>
            <p className="eyebrow">LAST ROLL</p>
            <strong>合計 {game.lastRoll.sum}</strong>
          </div>
          <p className="roll-hint">発動した施設の収入はログに表示されます。</p>
        </section>
      )}

      <section className="board-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">NEIGHBORHOOD</p>
            <h2>街のようす</h2>
          </div>
          <span className="muted">{game.players.length}人でプレイ中</span>
        </div>
        <div className="player-grid">
          {game.players.map((player, index) => (
            <article
              className={`player-card ${index === game.currentPlayerIndex && game.phase !== 'gameover' ? 'is-active' : ''}`}
              key={player.id}
            >
              <div className="player-card-top">
                <div>
                  <span className="player-number">PLAYER {index + 1}</span>
                  <h3>{player.name}</h3>
                </div>
                <span className={`player-badge ${player.isCpu ? 'cpu' : ''}`}>
                  {player.isCpu ? 'CPU' : '人間'}
                </span>
              </div>
              <p className="player-coins"><span aria-hidden="true">◉</span> {player.coins} <small>コイン</small></p>
              <div className="progress-label">
                <span>公共計画</span>
                <strong>{PROJECTS.filter((project) => player.projects[project.id]).length} / {PROJECTS.length}</strong>
              </div>
              <div className="project-progress" aria-label={`公共計画 ${PROJECTS.filter((project) => player.projects[project.id]).length} / ${PROJECTS.length}`}>
                {PROJECTS.map((project) => (
                  <span
                    className={player.projects[project.id] ? 'project-dot complete' : 'project-dot'}
                    key={project.id}
                    title={project.name}
                  />
                ))}
              </div>
              <div className="owned-buildings">
                {BUILDINGS.filter((card) => player.buildings[card.id] > 0).map((card) => (
                  <span className="owned-chip" key={card.id}>
                    {card.name}<b>×{player.buildings[card.id]}</b>
                  </span>
                ))}
              </div>
            </article>
          ))}
        </div>
      </section>

      {game.phase !== 'gameover' && (
        <section className="action-section">
          <div className="section-heading">
            <div>
              <p className="eyebrow">YOUR MOVE</p>
              <h2>{game.phase === 'roll' ? 'サイコロ' : '街を育てる'}</h2>
            </div>
            <span className="phase-pill">{game.phase === 'roll' ? '1 / 2 · 出目' : '2 / 2 · 建設'}</span>
          </div>

          {game.phase === 'roll' && (
            <div className="roll-action">
              <div>
                <h3>2個のサイコロを振る</h3>
                <p>出目に合う施設が、持ち主ごとにコインを生み出します。</p>
              </div>
              {currentPlayerCanAct ? (
                <button className="button primary" onClick={() => dispatch(rollDice)}>
                  サイコロを振る
                </button>
              ) : (
                <span className="waiting-message">
                  {cpuPaused ? '一時停止中' : 'CPUが考えています…'}
                </span>
              )}
            </div>
          )}

          {game.phase === 'build' && (
            <>
              {currentPlayerCanAct ? (
                <>
                  <div className="market-heading">
                    <h3>施設を建てる</h3>
                    <span>手番に1軒 · 建設費は銀行へ</span>
                  </div>
                  <div className="market-grid">
                    {BUILDINGS.map((card) => {
                      const cost = Math.max(1, card.cost - (projectDiscount ? 1 : 0))
                      const stock = game.supply[card.id] ?? 0
                      return (
                        <article className="market-card" key={card.id}>
                          <div className="market-card-top">
                            <span className={`tag tag-${card.tag}`}>{TAG_LABELS[card.tag]}</span>
                            <span className="dice-range">{card.dice.join(' / ')}</span>
                          </div>
                          <h4>{card.name}</h4>
                          <p>{card.description}</p>
                          <div className="market-card-bottom">
                            <span className="price">{cost}<small> coin</small></span>
                            <button
                              className="button small"
                              disabled={currentPlayer.coins < cost || stock === 0}
                              onClick={() => dispatch((state) => purchaseBuilding(state, card.id))}
                            >
                              {stock === 0 ? '品切れ' : '建てる'}
                            </button>
                          </div>
                          <span className="stock-count">残り {stock}</span>
                        </article>
                      )
                    })}
                  </div>

                  <div className="market-heading projects-heading">
                    <h3>公共計画を進める</h3>
                    <span>計画をすべて完成させると勝利</span>
                  </div>
                  <div className="project-grid">
                    {PROJECTS.map((project) => {
                      const complete = currentPlayer.projects[project.id]
                      return (
                        <article className={`project-card ${complete ? 'is-complete' : ''}`} key={project.id}>
                          <div className="project-card-top">
                            <span>{complete ? '完成' : '公共計画'}</span>
                            <strong>{project.cost} <small>coin</small></strong>
                          </div>
                          <h4>{project.name}</h4>
                          <p>{project.description}</p>
                          <button
                            className="button small"
                            disabled={complete || currentPlayer.coins < project.cost}
                            onClick={() => dispatch((state) => purchaseProject(state, project.id))}
                          >
                            {complete ? '完成済み' : '計画を完成'}
                          </button>
                        </article>
                      )
                    })}
                  </div>
                  <div className="pass-row">
                    <p>建設しない場合は手番を終了できます。</p>
                    <button className="button subtle" onClick={() => dispatch(passTurn)}>今回は見送る</button>
                  </div>
                </>
              ) : (
                <div className="cpu-build-message">
                  <span className="waiting-pulse" aria-hidden="true" />
                  <p>{cpuPaused ? '一時停止中。1アクション進めるとCPUが選びます。' : 'CPUが建設先を選んでいます…'}</p>
                </div>
              )}
            </>
          )}
        </section>
      )}

      <section className="log-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">CITY JOURNAL</p>
            <h2>街の記録</h2>
          </div>
          <span className="muted">最新の出来事</span>
        </div>
        <ol className="log-list">
          {[...game.logs].reverse().slice(0, 12).map((log) => (
            <li key={log.id}>
              <span className="log-turn">R{log.turn}</span>
              <span>{log.text}</span>
            </li>
          ))}
        </ol>
      </section>

      <footer className="game-footer">
        <span>灯りの街 · オリジナルゲーム</span>
        <span>この端末に自動保存中</span>
      </footer>

      {showRules && <RulesDialog onClose={() => setShowRules(false)} />}
    </main>
  )
}

export default App
