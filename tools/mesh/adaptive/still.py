# The LOD0 of a static generated mesh, a prop, a plant or a village building (design/43-remesh.md "Static meshes"): the dense mesh sealed
# with the ground standing in for a missing floor, snapped back to its surface, collapsed to --tris, and textured by
# warp_texels.py at --px. Run by tools/props/gen/make.mjs.
#
#   blender --background --factory-startup --python tools/mesh/adaptive/still.py -- --dense 0.glb --longest 2.5 --tris 1000 --px 256 --out dir
#
# Writes mesh.glb and metrics.json into --out. --building also drops what no player can see. --mirror builds one half of a sign and
# mirrors it, triangles and texels, onto the other.
import argparse
import json
import math
import os
import sys
import time

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import patches as P  # noqa: E402
import touchups as T  # noqa: E402
import warp_texels as W  # noqa: E402
from rays import CHUNK, Rays, morton  # noqa: E402

E, A, R = W.E, W.A, W.R
EYE_M = 1.6
SEAL_RES = 192
RUNGS = [(res, snap) for res in (SEAL_RES, 128, 96, 64) for snap in (1.5, 0.5)]   # seal cells along the longest side, and how many of them a vertex may snap
HIDDEN = 0.02          # a face seen from less than this share of the sky is hidden, unless glimpsed() or looked_at() finds it
MAX_CROSSINGS = 0.05   # of the triangles; opaque ones crossing at a seam do not show
DOOR_K = 2.0           # a building's doors and doorframes: their texel density over the rest's
RIM_M = 0.15           # an occluder's band at its open side, which may show through the opening
SKIN_M = 0.15          # past the seal's skin round an occluder's wall (2 to 3 cells), where its leak test starts


def grounded_grid(dense, res, close):
    # remesh.solid_grid for what stands on the ground: it stands in for a missing floor, so the hollow inside fills, and every slit
    # that leads into it fills flush with the wall. A gap that is not a way in (a dragon's jaws) stays open.
    co = A.verts(dense)
    lo, hi = co.min(0), co.max(0)
    cell = float((hi - lo).max()) / res
    pad = close + 2
    origin = lo - pad * cell
    dims = np.ceil((hi - lo) / cell).astype(int) + 2 * pad + 1
    shell = np.zeros(dims, bool)
    ijk = np.floor((R.surface_samples(dense.data, cell * 0.5) - origin) / cell).astype(int)
    shell[ijk[:, 0], ijk[:, 1], ijk[:, 2]] = True
    tight = ~R.flood_outside(~shell)
    floored = shell.copy()
    floored[pad:-pad, pad:-pad, pad:pad + 2] = True
    closed = ~R.repeat(R.dilate, R.flood_outside(~R.repeat(R.dilate, floored, close)), close)
    added = closed & ~tight
    added[:, :, :pad + 1] = False
    fat = R.repeat(R.erode, added, close)
    for _ in range(close + 4):   # a cell at a time inside `added`: grown freely it comes out through the walls and fills the nooks under sills and braces
        fat = R.dilate(fat) & added
    return tight | fat, origin, cell, int(added.sum()), int(fat.sum())


def sphere(n):
    i = np.arange(n) + 0.5
    z = 1 - 2 * i / n
    a = math.pi * (1 + 5 ** 0.5) * i
    r = np.sqrt(1 - z * z)
    return [Vector(v) for v in np.stack([r * np.cos(a), r * np.sin(a), z], 1)]


def normals_of(obj):
    n = np.empty(len(obj.data.polygons) * 3, np.float32)
    obj.data.polygons.foreach_get('normal', n)
    return n.reshape(-1, 3)


def points_on(obj, faces, lift, fine):
    # Face centres, lifted off along the normal; fine: seven points a face, so that one half under the snow still counts. And the normals.
    c, n = A.face_centres(obj)[faces], normals_of(obj)[faces]
    c = c + n * lift
    if not fine:
        return c[:, None], n
    v = A.verts(obj)[A.tris_of(obj)[faces]]
    to = np.concatenate([v, (v + v[:, [1, 2, 0]]) / 2], 1)
    return np.concatenate([c[:, None], c[:, None] + (to - c[:, None]) * 0.8], 1), n


def seen(rays, size, eye, n, fine, ground=None, faces=None):
    # Per face, the share of directions a player's eye could be in. A level or rising ray must leave the building; a falling one
    # must reach eye height (the player under the eaves, looking up) at a spot open to the outside. fine: the best of points_on()'s
    # seven. ground: its height, where the mesh goes on below it (a skirt). faces: a mask of those to test; the rest are 0.
    obj, far = rays.obj, 10 * size
    floor = (A.verts(obj)[:, 2].min() if ground is None else ground) + eye
    level = np.stack([np.cos(np.arange(8) * math.pi / 4), np.sin(np.arange(8) * math.pi / 4), np.full(8, 0.05)], 1) / math.sqrt(1.0025)

    def outside(q):
        # By cells of a fortieth of its size: most ways out of one are blocked, or it lies outside.
        cells, at = np.unique(np.round(q[:, :2] / size * 40), axis=0, return_inverse=True)
        o = np.c_[cells * size / 40, np.full(len(cells), floor)]
        free = rays.cast(np.repeat(o, 8, 0), np.tile(level, (len(o), 1)), far)[0] < 0
        return (free.reshape(-1, 8).sum(1) >= 3)[at]

    which = np.arange(len(obj.data.polygons)) if faces is None else np.flatnonzero(faces)
    P, normal = points_on(obj, which, size * 1e-3, fine)
    k = P.shape[1]
    got, of = np.zeros((len(which), k), np.float32), np.zeros(len(which), np.float32)
    for d in np.array(sphere(n), np.float32):
        c = normal @ d
        facing = np.flatnonzero(c > 0.05)
        of[facing] += c[facing]
        q, at = P[facing].reshape(-1, 3), np.repeat(facing, k) * k + np.tile(np.arange(k), len(facing))
        reach = np.full(len(q), far, np.float32)
        if d[2] < 0:
            drop = q[:, 2] - floor
            live = (drop > 0) | (d[2] > -0.2)
            q, at, drop = q[live], at[live], drop[live]
            reach = np.where(drop > 0, drop / -d[2], far)
        clear = rays.cast(q, np.broadcast_to(d, q.shape), reach)[0] < 0
        if d[2] < 0:
            lands = np.flatnonzero(clear & (drop > 0))
            clear[lands] = outside(q[lands] + d * reach[lands, None])
        got.ravel()[at[clear]] += c[at[clear] // k]
    out = np.zeros(len(obj.data.polygons), np.float32)
    out[which] = got.max(1) / of
    return out


def glimpsed(rays, faces, size, eye, fine, ground):
    # Which of `faces` show from a spot a player could look from: rings round the walls at eye height and above. It finds what
    # shows only through a hatch or a gap, which the sky rays of seen() miss.
    obj = rays.obj
    co = A.verts(obj)
    lo, hi = co.min(0), co.max(0)
    mid, half = (lo + hi) / 2, (hi - lo) / 2
    eyes = []
    for out, up, n in ((0.6, 1, 32), (1.5, 1, 32), (4, 1, 24), (12, 1, 16), (4, 3, 16), (8, 7, 12)):
        for a in np.arange(n) * 2 * math.pi / n:
            c, s = math.cos(a), math.sin(a)
            reach = min(half[0] / max(abs(c), 1e-6), half[1] / max(abs(s), 1e-6)) + out * eye
            eyes.append((mid[0] + c * reach, mid[1] + s * reach, ground + up * eye))
    show, left = np.zeros(len(obj.data.polygons), bool), np.flatnonzero(faces)
    P, normal = points_on(obj, left, size * 1e-4, fine)
    for e in np.array(eyes, np.float32):
        d = e - P
        i, k = np.nonzero(np.einsum('nkd,nd->nk', d, normal) > 0)
        d = d[i, k]
        far = np.linalg.norm(d, axis=1)
        found = np.zeros(len(left), bool)
        found[i[rays.cast(P[i, k], d / far[:, None], far)[0] < 0]] = True
        show[left[found]] = True
        left, P, normal = left[~found], P[~found], normal[~found]
    return show


def looked_at(rays, size, eye, ground, count=8000000, spots=800):
    # Which faces rays meet first from random spots a player could look from. It finds what shows only from a narrow angle, such as
    # the inside of a pocket under the eaves, which glimpsed() has too few eyes for. Back faces are culled, so a ray passes them.
    obj = rays.obj
    co, normal, rng = A.verts(obj), normals_of(obj), np.random.default_rng(11)
    lo, hi = co.min(0), co.max(0)
    lo[2] = max(lo[2], ground)
    mid, half = (lo + hi) / 2, (hi - lo) / 2
    a, far, up = rng.random(spots) * 2 * math.pi, 0.5 * 24 ** rng.random(spots), rng.choice([1, 1, 1, 2, 4], spots)
    way = np.stack([np.cos(a), np.sin(a)], 1)
    reach = (half[:2] / np.maximum(np.abs(way), 1e-6)).min(1) + far * eye
    eyes = np.c_[mid[:2] + way * reach[:, None], ground + up * eye].astype(np.float32)
    show = np.zeros(len(obj.data.polygons), bool)
    for some in np.array_split(eyes, math.ceil(count / CHUNK)):
        o = np.repeat(some, count // spots, 0)
        d = lo + rng.random((len(o), 3), np.float32) * (hi - lo) - o
        d /= np.linalg.norm(d, axis=1)[:, None]
        for e in d.reshape(len(some), -1, 3):
            e[:] = e[np.argsort(morton(e))]
        for _ in range(4):
            hit, dist = rays.cast(o, d, 100 * size)
            back = np.einsum('nd,nd->n', normal[hit], d) >= 0
            show[hit[(hit >= 0) & ~back]] = True
            on = (hit >= 0) & back
            o, d = o[on] + d[on] * (dist[on, None] + size * 1e-5), d[on]
    return show


def visible(obj, size, eye, n, fine, ground, least):
    # The faces any of the three tests finds, cheapest first.
    with Rays(obj) as rays:
        show = looked_at(rays, size, eye, ground)
        show |= seen(rays, size, eye, n, fine, ground, ~show) > least
        return show | glimpsed(rays, ~show, size, eye, fine, ground)


def with_neighbours(obj, faces, rings):
    tri = A.tris_of(obj)
    for _ in range(rings):
        v = np.zeros(len(obj.data.vertices), bool)
        v[tri[faces].ravel()] = True
        faces = v[tri].any(1)
    return faces


def all_round(obj, size, n):
    # Per face, the share of directions open to the air, for what is seen any way up: in the hand, or rolled on the ground.
    bvh = BVHTree.FromObject(obj, bpy.context.evaluated_depsgraph_get())
    dirs, out = sphere(n), np.zeros(len(obj.data.polygons), np.float32)
    for p in obj.data.polygons:
        facing = [(d, d.dot(p.normal)) for d in dirs if d.dot(p.normal) > 0.05]
        o = p.center + p.normal * size * 1e-3
        out[p.index] = sum(c for d, c in facing if bvh.ray_cast(o, d)[0] is None) / sum(c for _, c in facing)
    return out


def sealed(dense, size, res=SEAL_RES, snap=1.5):
    R.solid_grid = grounded_grid
    base, info = R.seal(dense, res, 0.002, res // 32)
    A.snap(base, BVHTree.FromObject(dense, bpy.context.evaluated_depsgraph_get()), snap * size / res)
    R.drop_small_parts(base, 0.0001)
    return base, {**info, 'res': res, 'snap': snap}


def collapsed(base, faces):
    low = R.copy_of(base, 'low')
    mod = low.modifiers.new('collapse', 'DECIMATE')
    mod.ratio = min(1, faces / len(low.data.polygons))
    bpy.ops.object.modifier_apply(modifier=mod.name)
    return low


def prop_mesh(dense, tris, size, plane=None, seal=SEAL_RES):
    # plane: a sign's (mirror_plane); the sealed mesh is cut there and one half collapsed, to half the triangles.
    tris = tris // 2 if plane else tris
    # From the rung at `seal`: the first if it collapses cleanly. Nets, cloth and heaps fold or stall there, and take the clean rung nearest the finest seal.
    finest, best, tried = None, None, []
    for res, snap in [r for r in RUNGS if r[0] <= seal]:
        base, info = sealed(dense, size, res, snap)
        if plane:
            keep_half(base, plane)
        finest = finest or base
        low = collapsed(base, tris)
        if plane:
            info['cutDrift'] = flatten_cut(low, plane, size)
        n, crossings = len(low.data.polygons), R.self_intersections(low)
        clean = abs(n - tris) <= 0.02 * tris and crossings <= MAX_CROSSINGS * tris
        off = distance(finest, low, size)
        tried.append(f'{res}/{snap}: {n} triangles, {crossings} crossing, off {off["mean"]}%')
        if clean and (best is None or off['mean'] < best[0]):
            best = off['mean'], low, {**info, 'crossings': crossings, 'distance': off}
        if clean and base is finest:
            break
    if best is None:
        raise RuntimeError(f'no seal collapses cleanly to {tris} triangles: {"; ".join(tried)}')
    return best[1], finest, best[2]


def building_mesh(dense, tris, *args):
    # The first rung that collapses cleanly.
    tried = []
    for res, snap in RUNGS:
        low, base, info = building_rung(dense, tris, res, snap, *args)
        if info['crossings'] <= MAX_CROSSINGS * tris:
            return low, base, info
        tried.append(f'{res}/{snap}: {info["crossings"]} crossing')
        E.log('folded', res=res, snap=snap, crossings=info['crossings'])
        for o in (low, base):
            bpy.data.meshes.remove(o.data)
    raise RuntimeError(f'no seal collapses cleanly to {tris} triangles: {"; ".join(tried)}')


def building_rung(dense, tris, res, snap, eye, size, ground, check=None, settle=None):
    # Rid of what nobody sees, before the collapse and after it, at --tris triangles that show. check, settle: run on the sealed mesh.
    base, info = sealed(dense, size, res, snap)
    if settle:
        settle(base)
    if check:
        check(base)
    keep = visible(base, size, eye, 48, False, ground, HIDDEN)
    area = A.face_areas(base)
    # The collapse draws a cut edge back by up to one of its own, far larger triangles, so the cut is made that far out of sight.
    edge = math.sqrt(float(area.mean()) * 4 / math.sqrt(3))
    keep = with_neighbours(base, keep, math.ceil(math.sqrt(float(area[keep].sum()) / tris * 4 / math.sqrt(3)) / edge))
    info['hiddenArea'] = round(float(area[~keep].sum() / area.sum()), 3)
    P.keep_faces(base, keep)
    R.drop_small_parts(base, 0.0001)
    total = tris * 1.15
    for _ in range(6):
        low = collapsed(base, total)
        shown = visible(low, size, eye, 96, True, ground, HIDDEN / 2)
        if abs(shown.sum() - tris) <= 0.02 * tris:
            break
        total *= tris / shown.sum()
        bpy.data.meshes.remove(low.data)
    else:
        raise RuntimeError(f'no collapse leaves {tris} visible triangles')
    P.keep_faces(low, shown)
    info['crossings'] = R.self_intersections(low)
    info['distance'] = distance(base, low, size)
    return low, base, info


def distance(base, obj, size):
    # Mean and 95th percentile of how far the full surface lies from obj, in percent of the longest side.
    P = A.verts(base)
    bvh = BVHTree.FromObject(obj, bpy.context.evaluated_depsgraph_get())
    pick = np.random.default_rng(7).choice(len(P), min(20000, len(P)), replace=False)
    d = np.array([bvh.find_nearest(Vector(p))[3] for p in P[pick]]) / size * 100
    return {'mean': round(float(d.mean()), 3), 'p95': round(float(np.percentile(d, 95)), 3)}


def corner_normals(obj):
    n = np.empty(len(obj.data.loops) * 3, np.float32)
    obj.data.corner_normals.foreach_get('vector', n)
    return n.reshape(-1, 3)


def corners(obj):
    return A.verts(obj)[A.tris_of(obj)]


def game_frame(dense, height):
    # Between the dense mesh's units and the manifest's game metres: x right, y up from its lowest point, z toward its front, x and z
    # from the middle of its footprint.
    co = A.verts(dense)
    lo, hi = co.min(0), co.max(0)
    s, mid = float(hi[2] - lo[2]) / height, (lo + hi) / 2
    to_dense = lambda g: np.stack([mid[0] + g[..., 0] * s, mid[1] - g[..., 2] * s, lo[2] + g[..., 1] * s], -1)
    to_game = lambda p: np.stack([(p[..., 0] - mid[0]) / s, (p[..., 2] - lo[2]) / s, (mid[1] - p[..., 1]) / s], -1)
    return to_dense, to_game


def mirror_plane(dense, s, spec):
    # A sign's board plane in the dense mesh's units, from {keep: '+z', at: metres} in game_frame: (axis, position, the kept side's sign).
    if spec['keep'] not in ('+x', '-x', '+z', '-z'):
        raise ValueError(f"mirror keep {spec['keep']!r} is not one of +x -x +z -z")
    co = A.verts(dense)
    mid = (co.min(0) + co.max(0)) / 2
    side = 1 if spec['keep'][0] == '+' else -1
    if spec['keep'][1] == 'x':
        return 0, float(mid[0] + spec['at'] * s), side
    return 1, float(mid[1] - spec['at'] * s), -side


def keep_half(obj, plane):
    axis, at, side = plane
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    co, no = [0.0] * 3, [0.0] * 3
    co[axis], no[axis] = at, float(side)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-7, plane_co=co, plane_no=no, clear_inner=True)
    bm.to_mesh(obj.data)
    bm.free()
    R.triangulate(obj)


def flatten_cut(obj, plane, size):
    # The collapse lets the cut's edge wander: back onto the plane, or the halves would not meet. Returns the furthest it had gone, % of size.
    axis, at, _ = plane
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    cut = [v for v in bm.verts if v.is_boundary]
    drift = max(abs(v.co[axis] - at) for v in cut)
    for v in cut:
        v.co[axis] = at
    bm.to_mesh(obj.data)
    bm.free()
    return round(100 * drift / size, 3)


def mirror_half(obj, plane, size):
    # The half and its reflection share every UV, so the back shows the front's paint; the cut's vertices are joined to their reflections.
    axis, at, _ = plane
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    geom = bmesh.ops.duplicate(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:])['geom']
    for v in geom:
        if isinstance(v, bmesh.types.BMVert):
            v.co[axis] = 2 * at - v.co[axis]
    bmesh.ops.reverse_faces(bm, faces=[f for f in geom if isinstance(f, bmesh.types.BMFace)])
    eps = size * 1e-5
    bmesh.ops.remove_doubles(bm, verts=[v for v in bm.verts if abs(v.co[axis] - at) < eps], dist=eps)
    bm.to_mesh(obj.data)
    bm.free()


def in_boxes(g, boxes):
    return np.any([P.in_box(g, b) for b in boxes] or [np.zeros(len(g), bool)], 0)


# An occluder's faces as corners (bit 4 x, 2 y, 1 z) by the side they close.
BOX_SIDES = {'-x': (0, 1, 3, 2), '+x': (4, 6, 7, 5), '-y': (0, 4, 5, 1), '+y': (2, 3, 7, 6), '-z': (0, 2, 6, 4), '+z': (1, 5, 7, 3)}


def add_occluders(dense, boxes, to_dense):
    # Black boxes, open toward a see-through opening, joined into the dense mesh before the seal: the seal then closes the building
    # behind them, and the bake gives them black texels.
    verts, faces = [], []
    for b in boxes:
        corners = np.array([[b['x'][i >> 2 & 1], b['y'][i >> 1 & 1], b['z'][i & 1]] for i in range(8)], float)
        faces += [[len(verts) + c for c in BOX_SIDES[side]] for side in BOX_SIDES if side != b['open']]
        verts += to_dense(corners).tolist()
    me = bpy.data.meshes.new('occluders')
    me.from_pydata(verts, [], faces)
    mat = bpy.data.materials.new('occluder')
    mat.use_nodes = True
    R.principled(mat).inputs['Base Color'].default_value = (0, 0, 0, 1)
    me.materials.append(mat)
    obj = bpy.data.objects.new('occluders', me)
    bpy.context.collection.objects.link(obj)
    R.triangulate(obj)
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    dense.select_set(True)
    bpy.context.view_layer.objects.active = dense
    bpy.ops.object.join()


def check_enclosed(base, boxes, to_dense):
    # Every occluder stays inside the sealed building: no ray from just past the seal's skin round its walls, away from its open side's
    # band, may reach the sky or the ground beyond the footprint. Points inside a box stacked on it are that box's to test. Run on the dense mesh it would fail on cracks the seal closes.
    bvh = BVHTree.FromObject(base, bpy.context.evaluated_depsgraph_get())
    co = A.verts(base)
    ground, foot_lo, foot_hi = co[:, 2].min(), co.min(0)[:2], co.max(0)[:2]
    dirs = sphere(96)
    for n, b in enumerate(boxes):
        lo, hi = np.array([b[a][0] for a in 'xyz']), np.array([b[a][1] for a in 'xyz'])
        open_axis, open_end = 'xyz'.index(b['open'][1]), (hi if b['open'][0] == '+' else lo)['xyz'.index(b['open'][1])]
        for side in BOX_SIDES:
            if side == b['open']:
                continue
            k = 'xyz'.index(side[1])
            axes = [np.arange(lo[a] + 0.05, hi[a], 0.1) for a in range(3)]
            axes[k] = np.array([(hi if side[0] == '+' else lo)[k] + (SKIN_M if side[0] == '+' else -SKIN_M)])
            g = np.stack(np.meshgrid(*axes, indexing='ij'), -1).reshape(-1, 3)
            g = g[(np.abs(g[:, open_axis] - open_end) > RIM_M) & ~in_boxes(g, boxes[:n] + boxes[n + 1:])]
            out = Vector(to_dense(np.eye(3)[k] * (1 if side[0] == '+' else -1)) - to_dense(np.zeros(3))).normalized()
            for q, p in zip(g, to_dense(g)):
                p = Vector(p)
                for d in dirs:
                    if d.dot(out) <= 0.05:
                        continue
                    if d.z < 0:
                        reach = (p.z - ground) / -d.z
                        land = np.array((p + d * reach)[:2])
                        if bvh.ray_cast(p, d, reach)[0] is not None or np.all((land > foot_lo) & (land < foot_hi)):
                            continue
                    elif bvh.ray_cast(p, d)[0] is not None:
                        continue
                    raise RuntimeError(f'occluder {n} shows outside the building: a ray from its {side} wall at {np.round(q, 2).tolist()} m '
                                       f'along {[round(c, 2) for c in d]} gets out')


def door_ratio(uv, low, door):
    area = A.face_areas(low)
    return W.density(uv, area, door) / W.density(uv, area, ~door)


def door_layout(low, r, px, door, pages):
    # W.layout with the doors' floor raised until they come out at DOOR_K times the rest's density: unlapping a folded chart after the
    # floor is met can take back up to a tenth of it. A floor k / sqrt(1 + (k^2 - 1) f) over the whole mesh, f the doors' share of the
    # area, is exactly k times the rest's.
    area = A.face_areas(low)
    f = float(area[door].sum() / area.sum())
    k = DOOR_K * 1.02
    for _ in range(4):
        uv, info = W.layout(low, r, px, (door, k / math.sqrt(1 + (k ** 2 - 1) * f)), pages)
        got = door_ratio(uv, low, door)
        if got >= DOOR_K:
            return uv, info
        k *= DOOR_K / got * 1.02
    raise RuntimeError(f'the doors come out at {got:.2f} times the rest\'s texel density, short of {DOOR_K}')


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--dense', required=True)
    p.add_argument('--out', required=True)
    metres = p.add_mutually_exclusive_group(required=True)
    metres.add_argument('--height', type=float, help='metres tall in the game')
    metres.add_argument('--longest', type=float, help='metres along its longest side in the game')
    p.add_argument('--tris', type=int, help='absent: the mesh is low already and keeps its triangles and normals')
    p.add_argument('--px', type=int, required=True)
    p.add_argument('--any-way-up', action='store_true', help='seen from below too: held, or lying rolled')
    p.add_argument('--building', action='store_true')
    p.add_argument('--doors', type=json.loads, default=[], help='a building: boxes in game metres (game_frame) round its doors and doorframes')
    p.add_argument('--patches', type=json.loads, default=[], help='a building: repairs to its source mesh (patches.py)')
    p.add_argument('--skirt', type=json.loads, help='a building: its snowbank carried down below the ground (patches.py)')
    p.add_argument('--occluders', type=json.loads, default=[], help="a building: boxes in game metres to close behind its see-through openings, each with the side it is open on ('+z')")
    p.add_argument('--pages', type=int, default=1, help='its map ships as pages x pages texture-array layers, as a plant or building does (warp_texels.nest)')
    p.add_argument('--against', help='the shipped GLB, scored the same way')
    p.add_argument('--mirror', type=json.loads, help="a sign: {keep: '+z', at: metres}, its board's plane in game_frame and the side whose half is built")
    p.add_argument('--shaft', type=json.loads, help='a well: its black floor and darkening wall (touchups.py)')
    p.add_argument('--floors', type=json.loads, default=[], help='floors the generator left out (touchups.py)')
    p.add_argument('--seal', type=int, default=SEAL_RES, choices=sorted({r for r, _ in RUNGS}), help='a prop: the finest seal to try; a coarser one closes a pinhole the collapse would tear open')
    p.add_argument('--smooth', type=json.loads, default=[], help='heaps to even out into a mound (touchups.py)')
    a = p.parse_args(sys.argv[sys.argv.index('--') + 1:])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    cycles = bpy.context.scene
    cycles.render.engine, cycles.cycles.device, cycles.cycles.samples = 'CYCLES', 'CPU', 1
    t0 = time.time()

    dense = A.import_mesh(a.dense, 'dense', merge=True)
    span = np.ptp(A.verts(dense), axis=0)
    size = float(span.max())
    per_m = float(span[2]) / a.height if a.height else size / a.longest
    eye = EYE_M * per_m
    ground = float(A.verts(dense)[:, 2].min())
    to_dense, to_game = game_frame(dense, float(span[2]) / per_m)
    T.apply(dense, a.shaft, a.floors, to_dense)
    if a.building:
        P.apply(dense, a.patches, a.skirt, to_dense, to_game)
    if a.occluders:
        add_occluders(dense, a.occluders, to_dense)
    plane = mirror_plane(dense, per_m, a.mirror) if a.mirror else None
    if a.tris is None:
        low, base, mesh = dense, None, {'kept': True}
    else:
        check = (lambda base: check_enclosed(base, a.occluders, to_dense)) if a.occluders else None
        settle = (lambda base: P.settled(base, dense, to_game)) if a.skirt else None
        low, base, mesh = building_mesh(dense, a.tris, eye, size, ground, check, settle) if a.building else prop_mesh(T.smoothed(dense, a.smooth, to_dense, to_game) if a.smooth else dense, a.tris, size, plane, a.seal)
        for f in low.data.polygons:
            f.use_smooth = True
    mesh['tris'] = len(low.data.polygons)

    def shares(obj):
        with Rays(obj) as rays:
            return all_round(obj, size, 96) if a.any_way_up else seen(rays, size, eye, 96, True, ground if a.building else None)

    vis = shares(low)
    E.log('mesh', seconds=round(time.time() - t0, 1), **mesh)
    # Rays start outside whatever bulges through the coarse mesh, or they start inside it and read its lining.
    cage = 0.15 if a.smooth else max(0.03, 0.02 * mesh['distance']['p95']) if 'distance' in mesh else 0.03
    r = W.reference(dense, low, vis, size, cage=cage * size, shade=T.shade(a.shaft, to_game) if a.shaft else None)
    E.log('reference', reached=r['reached'])

    metrics = {'mesh': mesh, 'reached': r['reached'], 'textures': {}}
    door = None
    if a.doors:
        door = in_boxes(to_game(A.face_centres(low)), a.doors)
        if not door.any():
            raise RuntimeError(f'no face lies in the door boxes {a.doors}')
        area = A.face_areas(low)
        metrics['doorShare'] = round(float(area[door].sum() / area.sum()), 3)
    if a.against:
        old = A.import_mesh(a.against, 'old', merge=True)
        image = E.image_array(A.image_of(old))
        if low is dense and not np.allclose(corners(old), corners(low), atol=1e-4):
            raise RuntimeError('the shipped mesh is not the source mesh')
        rold = r if low is dense else W.reference(dense, old, shares(old), size)
        metrics['before'] = {'px': len(image), 'tris': len(old.data.polygons), **({} if low is dense else {'distance': distance(base, old, size)}),
                             **W.score(rold, image, A.loop_uvs(old) * len(image))}
        E.log('before', **metrics['before'])
    t = time.time()
    uv, info = door_layout(low, r, a.px, door, a.pages) if door is not None else W.layout(low, r, a.px, None, a.pages)
    if door is not None:
        info['doorDensity'] = round(door_ratio(uv, low, door), 2)
    obj = R.copy_of(low, 'mesh')
    W.apply(obj, uv, W.solve(r, uv, a.px, steps=40), 'mesh')
    if plane:
        mirror_half(obj, plane, size)
        metrics['mirror'] = a.mirror
        mesh['tris'] = len(obj.data.polygons)
    if a.tris is not None:
        R.set_normals(obj, dense, 'angle:70')
    else:
        obj.data.materials[0].use_backface_culling = dense.material_slots[0].material.use_backface_culling
        if not np.allclose(corner_normals(obj), corner_normals(dense), atol=1e-3):
            raise RuntimeError('the copy lost its source normals')
    path = os.path.join(a.out, 'mesh.glb')
    # 100 is lossless: make.mjs ships this file as it is.
    R.export(obj, path, quality=100)
    # Scored as it ships, read back from its file.
    image = E.image_array(A.image_of(A.import_mesh(path, 'shipped')))
    if a.shaft:
        T.check_shaft(obj, image, a.shaft, to_dense)
    metrics['textures']['mesh'] = {'px': a.px, **info, **W.score(r, image, uv)}
    E.log('texture', seconds=round(time.time() - t, 1), **metrics['textures']['mesh'])
    metrics['seconds'] = round(time.time() - t0, 1)
    json.dump(metrics, open(os.path.join(a.out, 'metrics.json'), 'w'), indent=1)


if __name__ == '__main__':
    main()
    # Blender 5.2 can crash while freeing its data at quit, after every output is written.
    sys.stdout.flush()
    os._exit(0)
