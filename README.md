# Tintile

An online tile-laying game about matching colors and shapes.

## How to play

- The bag holds 108 tiles: 6 colors × 6 shapes, with 3 copies of each.
- Each player keeps a hand of 6 tiles.
- On your turn, either place one or more tiles in a single line, or swap tiles with the bag.
- Every line must share one attribute (all the same color or all the same shape), with no duplicate tiles.
- You score 1 point per tile in each line you add to or create.
- Completing a line of all 6 earns a +6 bonus.

## Tile design

The tile design lives in [design/tile-design.json](design/tile-design.json). To preview or adjust it, open the interactive designer at [design/tiles.html](design/tiles.html).

- **Shapes:** crescent, drop, mountain, leaf, sun, flower
- **Tiles:** ivory, with a 10% corner radius
- **Palettes:** Standard (the default) and Colorblind-friendly. Each player chooses a palette for their own screen, so different players can see different colors. The game logic only tracks colors as positions 0–5.
