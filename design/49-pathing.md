# 49 -- Pathing

One pather for every creature that has to get somewhere round things: `src/v2/pathing.js`, gated by `scripts/check-pathing.mjs`. Today only lured and tamed bone drakes use it (`render/bone-drakes.js`, design/48). Everything else still steers in straight lines (below).

## The walk it reads

It reads the same walk contract creatures already stand on:

- `heightAt(x, z, y)`: the floor at a spot.
- `obstacleAt(x, z, out, skip)`: a rock, trunk or stalagmite the spot is inside.
- `ceilingAt(x, z, y, top)` where there are roofs: the overworld's `WalkSurface`, and `CaveWalk` in caves.

`wet(x, z, y)` is optional and marks ground the creature may not wade.

A world hands its creatures one `Pather`:

- `overworld(..., walk)` in bone-drakes.js;
- the `pather` getter of `caveWorld` in cave-bones.js.

`CaveWalk.obstacleAt` reads stalagmites about its `hintY`, so the pather sets the hint to each probe's floor and puts it back after each slice of work.

## A gait

A route is made from a gait, its capsule and its will:

| key | what |
|---|---|
| `radius`, `height` | the capsule: it never plans a way its body does not fit |
| `step`, `slope` | the ledge it steps up or down (m), and the rise it climbs a metre |
| `giveUpM` | past this far off it gives up |
| `persistS`, `progressM` | it gives up after `persistS` without coming `progressM` nearer |

Both give-ups hold until the target moves `resetM` (2 m) or comes back within `giveUpM`.

The bone drake's gait:

- `radius` is half its shipped width times its scale, and `height` is its shipped height times its scale;
- `step` 0.05, `slope` 1;
- `giveUpM` = `leashM` 40;
- `persistS` 20 s.

## The algorithm

- **The grid.** A lazy grid of cells round where it stands. A cell is the radius over the fewest steps that keep it under `cellMax` 0.6 m, never under `cellMin` 0.5 m. A cell is read only when the search reaches it, and once a plan.
- **The capsule.** A cell is open when:
  - its floor is no wet ground, and its roof clears `height`;
  - every cell of a stencil out to `radius` + half a cell is open the same way, its floor within `step + slope · distance` of the middle's.

  Rock between the cells read is unseen, so a body can brush up to about half a cell (0.25 m) into a wall, and a gap must be about half a cell wider than the body before it is taken. A whole cell of margin closed a quarter of the caves' walkways to a 0.4 m-radius drake, through floors and walls that are rough but wide enough.
- **The search.** A* over 8 neighbours (a diagonal only where both cells beside it are open), with the heuristic weighted by `greed` 1.5 (a slightly longer way for far fewer cells read). It stops at `nodes` 2000. A search that runs out of nodes or cells returns a partial path to the cell nearest the target; `route.whole` says which.
- **The pull.** The cells are then string-pulled: each waypoint is the furthest the walk line clears from the one before. Open ground, where the only waypoint is the target, sets `direct`, and the creature heads straight for it.
- **Steering.** `steer(r, from, tx, tz, near, now, out)` answers the point to head for this frame, or null when given up. A waypoint counts as reached within half a cell.

## Budget

A Pather plans one route at a time. Its work (search, then pull) is spread over frames, `frameMs` (1 ms) a frame, checked against a timer between steps. Other routes wait their turn.

A route replans at most every `replanS` (1 s): when its target moves `resetM`, or when its path is used up. A route that stops steering for `replanS` loses its place in the queue.

Measured in check-pathing on desktop, on the walkways of four real caves (radius 0.4, height 1.2):

- 195 of 210 found whole; the rest are too far round or genuinely tight;
- the 99th-percentile frame spends about 1.2 ms;
- a plan takes 6 frames at the median and 9 at the 90th percentile.

The cave probe costs about 16 µs on desktop, and the probe cost on a Quest is about 3x. Most of it is `heightAt`'s SDF march. `ceilingAt` takes `top`, the creature's height above the floor, so it stops marching there instead of 60 m up.

An overworld detour round a 14 m wall is one plan of about 1.3 ms over 2 frames, reading about 600 cells.

## Sync

The pather runs on whichever client is the creature's authority (her client for her own drake), and its result reaches peers as the creature's anchors. Peers never path for it.

## Not yet on it

These still steer straight at their goal and should move onto a route each:

- the wildlife pets and snowmen (`keep-up.js` warps them when they stall);
- wild striders, crabs and frogs (their `keepUp` users);
- stalkers;
- Lithians, whose leash is the cave graph's ways rather than open floor.
