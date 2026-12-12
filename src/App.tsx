import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../convex/_generated/api";
import { secret, useMe } from "./lib/identity";
import { goHome, useRoute } from "./lib/route";
import { errorMessage } from "./lib/errors";
import { NameForm } from "./screens/NameForm";
import { Home } from "./screens/Home";
import { Lobby } from "./screens/Lobby";
import { GameScreen } from "./screens/GameScreen";

export default function App() {
  const me = useMe();
  const route = useRoute();

  if (me === undefined) return <Splash />;
  if (route.name === "game") return <GameRoute key={route.code} code={route.code} hasName={me !== null} />;
  if (me === null) {
    return (
      <div className="page center">
        <Logo />
        <p className="tagline">Match colors. Match shapes. Make lines.</p>
        <NameForm submitLabel="Let's play" />
      </div>
    );
  }
  return <Home name={me.name} />;
}

/**
 * A game link. Before the game starts, opening it asks for your name (if needed) and joins you.
 * Once it has started, anyone who isn't playing just watches; no name needed.
 */
function GameRoute({ code, hasName }: { code: string; hasName: boolean }) {
  const game = useQuery(api.games.get, { code, secret });
  const join = useMutation(api.games.join);
  const [joinError, setJoinError] = useState<string | null>(null);
  const tried = useRef(false);

  // Opening an invite link joins you automatically while the game is still in its lobby.
  useEffect(() => {
    if (!game || !hasName || game.you || game.status !== "lobby" || tried.current) return;
    tried.current = true;
    join({ secret, code }).catch((e) => setJoinError(errorMessage(e)));
  }, [game, hasName, join, code]);

  if (game === undefined) return <Splash />;
  if (game === null) {
    return (
      <div className="page center">
        <Logo />
        <p className="tagline">No game found with code <b>{code}</b>.</p>
        <button className="btn primary" onClick={goHome}>Back to my games</button>
      </div>
    );
  }
  if (game.status === "lobby") {
    if (!hasName) {
      return (
        <div className="page center">
          <Logo />
          <p className="tagline">You've been invited to game {code}.</p>
          <NameForm submitLabel="Join game" />
        </div>
      );
    }
    if (!game.you) {
      return (
        <div className="page center">
          <Logo />
          <p className="tagline">{joinError ?? "Joining…"}</p>
          {joinError && <button className="btn" onClick={goHome}>Back to my games</button>}
        </div>
      );
    }
    return <Lobby game={game} />;
  }
  return <GameScreen game={game} />;
}

export function Logo({ small }: { small?: boolean }) {
  return (
    <h1 className={small ? "logo small" : "logo"} onClick={small ? goHome : undefined}>
      Tin<span>tile</span>
    </h1>
  );
}

function Splash() {
  return (
    <div className="page center">
      <Logo />
    </div>
  );
}
