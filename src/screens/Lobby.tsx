import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { secret } from "../lib/identity";
import { gameLink, goHome } from "../lib/route";
import { errorMessage } from "../lib/errors";
import { MAX_PLAYERS, MIN_PLAYERS } from "../../shared/tiles";
import { BotIcon, BOT_LEVEL_LABEL } from "../components/BotIcon";
import { Logo } from "../App";

export type GameView = NonNullable<FunctionReturnType<typeof api.games.get>>;

export function Lobby({ game }: { game: GameView }) {
  const start = useMutation(api.games.start);
  const leave = useMutation(api.games.leave);
  const addBot = useMutation(api.games.addBot);
  const removeBot = useMutation(api.games.removeBot);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const link = gameLink(game.code);

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title: "Play Tintile with me", text: `Join my Tintile game (code ${game.code})`, url: link });
        return;
      } catch {
        // Fall through to copying if the share sheet was dismissed or failed.
      }
    }
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function act(fn: () => Promise<unknown>) {
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  const enough = game.players.length >= MIN_PLAYERS;

  return (
    <div className="page lobby">
      <Logo small />
      <div className="card">
        <p className="muted">Game code</p>
        <p className="big-code">{game.code}</p>
        <button className="btn" onClick={share}>{copied ? "Link copied!" : "Share invite link"}</button>
        <p className="muted small">Friends can open the link, or enter the code on the Tintile home page.</p>
      </div>

      <div className="card">
        <h2>Players ({game.players.length}/{MAX_PLAYERS})</h2>
        <ul className="players">
          {game.players.map((p, i) => (
            <li key={p.guestId}>
              {p.bot && <BotIcon level={p.bot} size={28} title="" />}
              {p.name}
              {p.bot && <span className="tag bot-tag">{BOT_LEVEL_LABEL[p.bot]} computer</span>}
              {i === game.you?.seat && <span className="tag">you</span>}
              {p.isHost && <span className="tag">host</span>}
              {p.bot && game.isHost && (
                <button className="remove" aria-label={`Remove ${p.name}`} onClick={() => act(() => removeBot({ secret, gameId: game.id, guestId: p.guestId }))}>
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
        {game.isHost && game.players.length < MAX_PLAYERS && (
          <div className="add-bot">
            <span className="muted small">Add a computer player:</span>
            <div className="row">
              {(["easy", "medium", "hard"] as const).map((level) => (
                <button key={level} className="btn" onClick={() => act(() => addBot({ secret, gameId: game.id, level }))}>
                  <BotIcon level={level} size={22} title="" /> + {BOT_LEVEL_LABEL[level]}
                </button>
              ))}
            </div>
          </div>
        )}
        {game.isHost ? (
          <button className="btn primary big" disabled={!enough} onClick={() => act(() => start({ secret, gameId: game.id }))}>
            {enough ? "Start game" : "Invite a friend or add a computer player"}
          </button>
        ) : (
          <p className="muted">Waiting for the host to start the game…</p>
        )}
        {error && <p className="error">{error}</p>}
      </div>

      <button
        className="link"
        onClick={() =>
          act(async () => {
            await leave({ secret, gameId: game.id });
            goHome();
          })
        }
      >
        Leave game
      </button>
    </div>
  );
}
