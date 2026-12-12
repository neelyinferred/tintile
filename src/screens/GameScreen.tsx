import { useEffect, useMemo, useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { evaluateMove, hasAnyMove, legalCells, toBoardMap, cellKey, type Cell, type Placement } from "../../shared/rules";
import type { TileId } from "../../shared/tiles";
import { Board } from "../components/Board";
import { Hand } from "../components/Hand";
import { TileFace } from "../components/Tile";
import { secret } from "../lib/identity";
import { goHome } from "../lib/route";
import { errorMessage } from "../lib/errors";
import { PALETTES, updateSettings, useSettings, type PaletteKey } from "../lib/settings";
import { Logo } from "../App";
import { useTurnAlert } from "../lib/alerts";
import { HowToPlayModal } from "../components/HowToPlay";
import { BotIcon } from "../components/BotIcon";
import { formatDuration, timerLevel, useNow } from "../lib/time";
import type { GameView } from "./Lobby";

export function GameScreen({ game }: { game: GameView }) {
  const playMut = useMutation(api.games.play);
  const swapMut = useMutation(api.games.swap);
  const passMut = useMutation(api.games.pass);
  const settings = useSettings();

  const you = game.you;
  const playing = game.status === "playing";
  const myTurn = !!you && playing && game.turn === you.seat;
  const hand = useMemo(() => you?.hand ?? [], [you?.hand]);

  const [order, setOrder] = useState<TileId[]>(hand);
  const [pending, setPending] = useState<Placement[]>([]);
  const [selected, setSelected] = useState<TileId | null>(null);
  const [swapping, setSwapping] = useState(false);
  const [marked, setMarked] = useState<Set<TileId>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showRules, setShowRules] = useState(false);

  // A new turn (anyone's) clears whatever was being arranged.
  useEffect(() => {
    setPending([]);
    setSelected(null);
    setSwapping(false);
    setMarked(new Set());
    setError(null);
  }, [game.turnNumber]);

  // Show tiles in the player's own order; new tiles join at the end.
  const handInOrder = useMemo(() => {
    const inHand = new Set(hand);
    const kept = order.filter((t) => inHand.has(t));
    const keptSet = new Set(kept);
    return kept.concat(hand.filter((t) => !keptSet.has(t)));
  }, [hand, order]);
  const pendingTiles = new Set(pending.map((p) => p.tile));
  const available = handInOrder.filter((t) => !pendingTiles.has(t));

  const boardMap = useMemo(() => toBoardMap(game.board), [game.board]);
  const preview = pending.length ? evaluateMove(boardMap, pending) : null;
  const hints = useMemo(
    // A selected tile that's already on the board is being moved, so leave it out of `pending`.
    () => (settings.hints && myTurn && selected != null ? legalCells(boardMap, pending.filter((p) => p.tile !== selected), selected) : []),
    [settings.hints, myTurn, selected, boardMap, pending],
  );
  // Let the other players see whether you have hints on.
  const setHints = useMutation(api.games.setHints);
  const myHintsShown = you ? game.players[you.seat].hints : undefined;
  useEffect(() => {
    if (!you || !playing || myHintsShown === undefined || myHintsShown === settings.hints) return;
    setHints({ secret, gameId: game.id, on: settings.hints }).catch(() => {});
  }, [you, playing, myHintsShown, settings.hints, setHints, game.id]);

  // Chime + visual cue when the turn passes to you, or when the game starts on your turn.
  // Against only computer players the turn comes straight back every move, so stay quiet
  // unless the tab is in the background.
  const onlyBotOpponents = !!you && game.players.every((p, i) => i === you.seat || p.bot);
  const alertCount = useTurnAlert(myTurn, game.turnNumber === 1 && game.board.length === 0, onlyBotOpponents);
  const [banner, setBanner] = useState(false);
  useEffect(() => {
    if (!alertCount) return;
    setBanner(true);
    const t = setTimeout(() => setBanner(false), 2600);
    return () => clearTimeout(t);
  }, [alertCount]);

  const stuck = useMemo(() => myTurn && pending.length === 0 && !hasAnyMove(boardMap, hand), [myTurn, pending.length, boardMap, hand]);

  useEffect(() => {
    const base = `Tintile · ${game.code}`;
    document.title = myTurn ? `● Your turn · ${base}` : base;
    return () => {
      document.title = "Tintile";
    };
  }, [myTurn, game.code]);

  /** Put a tile on an empty cell. If it's already on the board this turn, move it there. */
  function place(tile: TileId, cell: Cell) {
    if (!myTurn || swapping) return;
    const k = cellKey(cell.x, cell.y);
    if (boardMap.has(k) || pending.some((p) => p.tile !== tile && cellKey(p.x, p.y) === k)) return;
    setPending((ps) =>
      ps.some((p) => p.tile === tile) ? ps.map((p) => (p.tile === tile ? { ...cell, tile } : p)) : [...ps, { ...cell, tile }],
    );
    setSelected(null);
    setError(null);
  }

  function tapHandTile(tile: TileId) {
    if (!myTurn) return;
    if (swapping) {
      setMarked((m) => {
        const next = new Set(m);
        if (next.has(tile)) next.delete(tile);
        else next.add(tile);
        return next;
      });
      return;
    }
    setSelected((s) => (s === tile ? null : tile));
  }

  /** Tap a placed tile to pick it up (it stays put, highlighted); tap it again to send it back to your hand. */
  function tapPending(index: number) {
    const tile = pending[index].tile;
    if (selected === tile) returnPending(index);
    else setSelected(tile);
  }

  function returnPending(index: number) {
    const tile = pending[index].tile;
    setPending((ps) => ps.filter((_, i) => i !== index));
    if (selected === tile) setSelected(null);
  }

  async function act(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const confirm = () => act(() => playMut({ secret, gameId: game.id, placements: pending }));
  const doSwap = () => act(() => swapMut({ secret, gameId: game.id, tiles: [...marked] }));
  const doPass = () => act(() => passMut({ secret, gameId: game.id }));

  const current = game.players[game.turn];
  const now = useNow(playing);
  const turnElapsed = playing ? Math.max(0, now - game.turnStartedAt) : 0;
  const totalTime = (i: number) => game.players[i].timeMs + (playing && i === game.turn ? turnElapsed : 0);
  const lastCells = game.lastMove?.kind === "play" ? game.lastMove.cells : [];

  return (
    <div className={`game${myTurn ? " my-turn" : ""}`}>
      {banner && (
        <div className="turn-banner" role="status" onClick={() => setBanner(false)}>
          Your turn!
        </div>
      )}
      <header className="game-header">
        <Logo small />
        <span className="muted">Game {game.code}</span>
        <button className="icon-btn help-btn" onClick={() => setShowRules(true)} aria-label="How to play">?</button>
        <button className="icon-btn" onClick={() => setShowSettings(true)} aria-label="Settings">⚙︎</button>
      </header>

      <div className="scores">
        {game.players.map((p, i) => (
          <div
            key={i === you?.seat ? `${p.guestId}-${alertCount}` : p.guestId}
            className={`score${playing && i === game.turn ? " turn" : ""}${i === you?.seat ? " me" : ""}${i === you?.seat && alertCount ? " alerted" : ""}`}
          >
            <span className="name">
              {p.bot && <BotIcon level={p.bot} size={16} />}
              <span className="who">{i === you?.seat ? "You" : p.bot ? p.name.replace(/^Computer \((\w+)\)/, "$1") : p.name}</span>
              {p.hints && (
                <span className="hint-badge" title={i === you?.seat ? "You have hints on" : `${p.name} has hints on`}>
                  <HintBulb />
                  <span className="sr-only">{i === you?.seat ? "You have hints on" : "has hints on"}</span>
                </span>
              )}
            </span>
            <span className="pts">{p.score}</span>
            <span className="tiles" aria-label={`${p.handCount} tiles in hand`}>{"▪".repeat(p.handCount)}</span>
            <span className="time" title="Total time spent on turns">{formatDuration(totalTime(i))}</span>
          </div>
        ))}
      </div>

      <div className="status-row">
        <p className={`status${myTurn ? " mine" : ""}`} aria-live="polite">
          {statusText(game, myTurn, current?.name, !!current?.bot)}
        </p>
        <span className="bag-count" title="Tiles left in the bag">
          Bag <b>{game.bagCount}</b>
        </span>
        {playing && (
          <span
            className={`turn-timer ${timerLevel(turnElapsed)}`}
            title={myTurn ? "How long you've had this turn" : `How long ${current?.name} has had this turn`}
            aria-hidden
          >
            ⏱ {formatDuration(turnElapsed)}
          </span>
        )}
      </div>

      <Board
        board={game.board}
        pending={pending}
        highlight={lastCells}
        hints={hints}
        interactive={myTurn && !swapping}
        glowKey={myTurn ? alertCount : 0}
        selectedTile={selected}
        onCellTap={(cell) => selected != null && place(selected, cell)}
        onPendingTap={tapPending}
        onPendingMove={(index, cell) => place(pending[index].tile, cell)}
        onPendingReturn={returnPending}
      />

      {you && playing && (
        <div className="tray">
          {myTurn && (
            <p className={`preview${preview && !preview.ok ? " bad" : ""}`}>
              {error ??
                (swapping
                  ? marked.size
                    ? `Swap ${marked.size} tile${marked.size > 1 ? "s" : ""} for new ones from the bag.`
                    : "Choose tiles to swap."
                  : preview
                    ? preview.ok
                      ? `+${preview.score} point${preview.score === 1 ? "" : "s"}`
                      : preview.reason
                    : stuck
                      ? game.bagCount > 0
                        ? "None of your tiles fit. Swap some tiles."
                        : "None of your tiles fit. You'll have to pass."
                      : selected != null && pendingTiles.has(selected)
                        ? "Tap a spot to move it there, or tap it again to put it back."
                        : selected != null
                        ? "Tap a spot on the board."
                        : "Tap or drag a tile onto the board.")}
            </p>
          )}
          <Hand
            tiles={available}
            selected={selected}
            marked={marked}
            canPlace={myTurn && !swapping}
            onTap={tapHandTile}
            onDrop={place}
            onReorder={(tiles) => setOrder(tiles.concat(handInOrder.filter((t) => pendingTiles.has(t))))}
          />
          <div className="controls">
            {swapping ? (
              <>
                <button className="btn" onClick={() => { setSwapping(false); setMarked(new Set()); }}>Cancel</button>
                <button className="btn primary" disabled={busy || marked.size === 0 || marked.size > game.bagCount} onClick={doSwap}>
                  Swap {marked.size || ""}
                </button>
              </>
            ) : pending.length > 0 ? (
              <>
                <button className="btn" onClick={() => { setPending((ps) => ps.slice(0, -1)); setSelected(null); }}>Undo</button>
                <button className="btn" onClick={() => { setPending([]); setSelected(null); }}>Recall all</button>
                <button className="btn primary" disabled={busy || !preview?.ok} onClick={confirm}>
                  Confirm{preview?.ok ? ` +${preview.score}` : ""}
                </button>
              </>
            ) : (
              <>
                {myTurn && game.bagCount > 0 && (
                  <button className="btn" onClick={() => { setSwapping(true); setSelected(null); }}>Swap</button>
                )}
                {myTurn && game.bagCount === 0 && (
                  <button className="btn" disabled={busy} onClick={doPass}>Pass</button>
                )}
                <button
                  className={`btn${settings.hints ? " on" : ""}`}
                  aria-pressed={settings.hints}
                  onClick={() => updateSettings({ hints: !settings.hints })}
                >
                  Hints {settings.hints ? "on" : "off"}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {!you && playing && <p className="tray muted center-text watching">You're watching. This game started before you joined.</p>}

      {game.status === "finished" && <GameOver game={game} />}
      {showSettings && <Settings onClose={() => setShowSettings(false)} />}
      {showRules && <HowToPlayModal onClose={() => setShowRules(false)} />}
    </div>
  );
}

function statusText(game: GameView, myTurn: boolean, currentName?: string, currentIsBot = false): string {
  if (game.status === "finished") return "Game over";
  const lm = game.lastMove;
  const who = lm ? (lm.player === game.you?.seat ? "You" : game.players[lm.player].name) : "";
  const last = !lm
    ? ""
    : lm.kind === "play"
      ? `${who} scored ${lm.score}. `
      : lm.kind === "swap"
        ? `${who} swapped ${lm.count} tile${lm.count > 1 ? "s" : ""}. `
        : `${who} passed. `;
  const opening = game.board.length === 0 ? " Play the first tiles anywhere." : "";
  if (game.finalTurnsLeft != null && game.wentOut != null) {
    // Final round: say who went out, and whose last turn it is.
    const out = game.wentOut === game.you?.seat ? "You" : game.players[game.wentOut].name;
    const outNote = lm?.kind === "play" && lm.player === game.wentOut ? `${out} used all ${out === "You" ? "your" : "their"} tiles (+6)! ` : last;
    return outNote + (myTurn ? "Your last turn." : `${currentName}'s last turn${currentIsBot ? " (thinking…)" : "…"}`);
  }
  return last + (myTurn ? "Your turn." + opening : currentIsBot ? `${currentName} is thinking…` : `Waiting for ${currentName}…`);
}

function GameOver({ game }: { game: GameView }) {
  const ranked = game.players.map((p, i) => ({ ...p, i })).sort((a, b) => b.score - a.score);
  const youWon = game.you != null && game.winners.includes(game.you.seat);
  const title = game.winners.length > 1 ? "It's a tie!" : youWon ? "You win!" : `${game.players[game.winners[0]]?.name} wins!`;
  const [hidden, setHidden] = useState(false);
  if (hidden) {
    return <button className="btn primary floating" onClick={() => setHidden(false)}>Show results</button>;
  }
  return (
    <div className="modal-backdrop">
      <div className="modal">
        <h2>{title}</h2>
        <p className="muted">
          {game.endReason === "out_of_tiles"
            ? `${game.wentOut != null ? (game.wentOut === game.you?.seat ? "You" : game.players[game.wentOut].name) : "A player"} used all their tiles (+6 bonus), and everyone else had one last turn.`
            : "No one could play any more tiles."}
        </p>
        <ol className="final">
          {ranked.map((p) => (
            <li key={p.guestId} className={game.winners.includes(p.i) ? "winner" : ""}>
              <span className="final-name">
                {p.bot && <BotIcon level={p.bot} size={20} />}
                {p.i === game.you?.seat ? "You" : p.name}
              </span>
              <span className="final-time" title="Total time spent on turns">{formatDuration(p.timeMs)}</span>
              <b>{p.score}</b>
            </li>
          ))}
        </ol>
        <div className="row">
          <button className="btn" onClick={() => setHidden(true)}>See board</button>
          <button className="btn primary" onClick={goHome}>Back to my games</button>
        </div>
      </div>
    </div>
  );
}

function Settings({ onClose }: { onClose: () => void }) {
  const settings = useSettings();
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Settings">
        <h2>Settings</h2>
        <p className="muted small">These only change what you see on this device.</p>
        <fieldset>
          <legend>Tile colors</legend>
          {(Object.keys(PALETTES) as PaletteKey[]).map((key) => (
            <label key={key} className={`palette-option${settings.palette === key ? " on" : ""}`}>
              <input type="radio" name="palette" checked={settings.palette === key} onChange={() => updateSettings({ palette: key })} />
              <span>{PALETTES[key].label}</span>
              <span className="swatches">
                {[0, 1, 2, 3, 4, 5].map((c) => (
                  <span key={c} className="mini-tile">
                    <TileFace tile={c * 6 + c} colors={PALETTES[key].colors} />
                  </span>
                ))}
              </span>
            </label>
          ))}
        </fieldset>
        <label className="toggle">
          <input type="checkbox" checked={settings.sound} onChange={(e) => updateSettings({ sound: e.target.checked })} />
          Play a sound when it's my turn
        </label>
        <label className="toggle">
          <input type="checkbox" checked={settings.hints} onChange={(e) => updateSettings({ hints: e.target.checked })} />
          Show where the selected tile can go
        </label>
        <button className="btn primary" onClick={onClose}>Done</button>
      </div>
    </div>
  );
}

/** A small lightbulb shown on the score card of anyone with hints on. */
function HintBulb() {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden>
      <path d="M8 1.5a4.5 4.5 0 0 0-2.7 8.1c.5.4.7.9.7 1.4V12h4v-1c0-.5.2-1 .7-1.4A4.5 4.5 0 0 0 8 1.5Z" fill="#ffd166" stroke="#b7791f" strokeWidth="1.2" />
      <path d="M6.2 13.6h3.6M6.8 15h2.4" stroke="#b7791f" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}
