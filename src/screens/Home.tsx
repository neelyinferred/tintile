import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { secret } from "../lib/identity";
import { goToGame } from "../lib/route";
import { errorMessage } from "../lib/errors";
import { Logo } from "../App";
import { NameForm } from "./NameForm";
import { useNewKeyAlert } from "../lib/alerts";
import { formatAgo, useNow } from "../lib/time";

export function Home({ name }: { name: string }) {
  const games = useQuery(api.games.mine, { secret });
  const create = useMutation(api.games.create);
  const join = useMutation(api.games.join);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [renaming, setRenaming] = useState(false);

  async function run(action: () => Promise<string>) {
    setBusy(true);
    setError(null);
    try {
      goToGame(await action());
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  function submitJoin(e: FormEvent) {
    e.preventDefault();
    run(() => join({ secret, code }));
  }

  const myTurnCodes = useMemo(() => games?.filter((g) => g.yourTurn).map((g) => g.code), [games]);
  const fresh = useNewKeyAlert(myTurnCodes);

  const active = games?.filter((g) => g.status !== "finished") ?? [];
  const now = useNow(active.some((g) => g.status === "playing"), 30_000);
  const finished = games?.filter((g) => g.status === "finished").slice(0, 10) ?? [];

  return (
    <div className="page home">
      <Logo />
      <div className="hello">
        {renaming ? (
          <NameForm initial={name} submitLabel="Save" onDone={() => setRenaming(false)} />
        ) : (
          <p>
            Playing as <b>{name}</b>{" "}
            <button className="link" onClick={() => setRenaming(true)}>change</button>
          </p>
        )}
      </div>

      <div className="card actions">
        <button className="btn primary big" disabled={busy} onClick={() => run(() => create({ secret }))}>New game</button>
        <form className="join" onSubmit={submitJoin}>
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Game code" maxLength={8} aria-label="Game code" autoCapitalize="characters" />
          <button className="btn" disabled={busy || code.trim().length < 4}>Join</button>
        </form>
        {error && <p className="error">{error}</p>}
      </div>

      {active.length > 0 && (
        <section>
          <h2>Your games</h2>
          <ul className="game-list">
            {active.map((g) => (
              <li key={g.code}>
                <button onClick={() => goToGame(g.code)} className={`${g.yourTurn ? "your-turn" : ""}${g.yourTurn && fresh.has(g.code) ? " alerted" : ""}`}>
                  <span className="code">{g.code}</span>
                  <span className="who">{g.players.map((p) => p.name).join(", ")}</span>
                  <span className="state">{g.status === "lobby"
                      ? "Waiting to start"
                      : `${g.yourTurn ? "Your turn" : "Their turn"} · ${formatAgo(now - g.turnStartedAt)}`}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {finished.length > 0 && (
        <section>
          <h2>Finished</h2>
          <ul className="game-list">
            {finished.map((g) => (
              <li key={g.code}>
                <button onClick={() => goToGame(g.code)}>
                  <span className="code">{g.code}</span>
                  <span className="who">{g.players.map((p) => `${p.name} ${p.score}`).join(" · ")}</span>
                  <span className="state">{g.winners.includes(g.you) ? (g.winners.length > 1 ? "Tied" : "You won") : "Finished"}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <details className="rules">
        <summary>How to play</summary>
        <ul>
          <li>Each player holds 6 tiles. There are 6 colors and 6 shapes, with 3 copies of every tile.</li>
          <li>On your turn, place one or more tiles in a single row or column, or swap some of your tiles with the bag.</li>
          <li>Every line must share one color (all different shapes) or one shape (all different colors). No line can contain the same tile twice.</li>
          <li>Score 1 point per tile in every line you make or add to. Completing a line of 6 earns a 6-point bonus.</li>
          <li>When the bag is empty, the first player to use all their tiles gets 6 bonus points and ends the game.</li>
        </ul>
      </details>
    </div>
  );
}
