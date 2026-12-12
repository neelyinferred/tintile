# Tintile

An online tile-laying game about matching colors and shapes. Players open a link, pick a name and play together from their own devices. You can play live or come back later to take your turn.

## Running locally

```sh
npm install
npm run dev     # starts the Convex backend (locally, no account needed) and the Vite dev server
npm test        # rules and engine tests
```

Then open http://localhost:5173. To play against yourself, open a second browser profile or a private window. Each one acts as a separate player.

## How it's built

- **shared/**: the game rules (`rules.ts`) and turn engine (`engine.ts`), written as pure TypeScript and covered by `rules.test.ts`. The browser uses them for score previews and hints. The server uses the same code to check every move.
- **convex/**: the backend (database layout, guest identity, lobby and turn functions). The bag and every player's hand stay on the server. Each player only receives their own hand.
- **src/**: the React app (home and lobby screens, the board with pan and zoom, the hand with tap or drag to place, and settings).
- Players don't need accounts. Each browser keeps a random secret in localStorage, which identifies it to the server.

## How to play

- The bag holds 108 tiles: 6 colors × 6 shapes, with 3 copies of each.
- Each player keeps a hand of 6 tiles.
- On your turn, either place one or more tiles in a single line, or swap tiles with the bag.
- Every line must share one attribute (all the same color or all the same shape), with no duplicate tiles.
- You score 1 point per tile in each line you add to or create.
- Completing a line of all 6 earns a +6 bonus.
- Once the bag is empty, the first player to use all their tiles earns a +6 bonus. Then every other player gets one last turn.
- The game also ends if no one can play.
- You can add computer players (Easy, Medium or Hard) to any open seat in the lobby.
- Tap **?** during a game to see the rules without leaving the board.

## Tile design

The tile design lives in [design/tile-design.json](design/tile-design.json). To preview or adjust it, open the interactive designer at [design/tiles.html](design/tiles.html).

- **Shapes:** crescent, drop, mountain, leaf, sun, flower
- **Tiles:** ivory, with a 10% corner radius
- **Palettes:** Standard (the default) and Colorblind-friendly. Each player chooses a palette for their own screen, so different players can see different colors. The game logic only tracks colors as positions 0–5.
