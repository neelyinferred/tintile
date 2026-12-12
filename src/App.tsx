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
  if (me === null) {
    return (
      <div className="page center">
        <Logo />
        <p className="tagline">{route.name === "game" ? `You've been invited to game ${route.code}.` : "Match colors. Match shapes. Make lines."}</p>
        <NameForm submitLabel={route.name === "game" ? "Join game" : "Let's play"} />
      </div>
    );
  }
  return route.name === "home" ? <Home name={me.name} /> : <GameRoute key={route.code} code={route.code} />;
}

function GameRoute({ code }: { code: string }) {
  const game = useQuery(api.games.get, { code, secret });
  const join = useMutation(api.games.join);
  const [joinError, setJoinError] = useState<string | null>(null);
  const tried = useRef(false);

  // Opening an invite link joins you automatically while the game is still in its lobby.
  useEffect(() => {
    if (!game || game.you || game.status !== "lobby" || tried.current) return;
    tried.current = true;
    join({ secret, code }).catch((e) => setJoinError(errorMessage(e)));
  }, [game, join, code]);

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
