# Repairs to a building's generated mesh before its adaptive build, from its villages-mesh.json entry, in game metres (still.py game_frame):
#   patches: [{cut: box}]                     removes what the generator drew there
#            [{from: box, to: box, turn?: 180, facing?: '+x', eaves?: true}]  copies that part of the house, or only its faces that look that way,
#                                              texture and all, over a hole or onto a bare wall; `eaves` pulls
#                                              what would rise past the roof down to just inside it
#   skirt: {depth, like: [x, y, z]}           carries the footprint's edge down and out below the ground, in the colour at `like`
# Every box reads the mesh as generated, so patches do not depend on their order.
import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

import warp_texels as W

A, R = W.A, W.R

CELL = 0.05                                # the footprint's grid, metres
SKIRT = [(0, 0), (0.35, 0.25), (1.1, 1)]   # the skirt's rings: metres out from the edge, share of its depth down
EAVES = 0.12                               # metres below the roof's outer surface that an `eaves` copy stops
LAP = 0.04                                 # metres the skirt starts above the ground, inside the bank's thin edge
BAY = 1.8                                  # a dip in the edge up to twice this wide, such as at a door, is bridged, so the rings never cross


def in_box(g, b):
    return np.all([(g[:, k] >= b[a][0]) & (g[:, k] <= b[a][1]) for k, a in enumerate('xyz')], 0)


def keep_faces(obj, keep):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i in np.flatnonzero(~keep)], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(obj.data)
    bm.free()


def join(dense, parts):
    bpy.ops.object.select_all(action='DESELECT')
    for o in [dense, *parts]:
        o.select_set(True)
    bpy.context.view_layer.objects.active = dense
    bpy.ops.object.join()


def copied(dense, centres, p, to_dense, to_game):
    src, dst = (np.array([p[k][a] for a in 'xyz'], float) for k in ('from', 'to'))
    if p.get('turn', 0) not in (0, 180):
        raise RuntimeError(f"a patch turns by 0 or 180, not {p['turn']}")
    faces = in_box(centres, p['from'])
    if 'facing' in p:
        k, sign = 'xyz'.index(p['facing'][1]), 1 if p['facing'][0] == '+' else -1
        way = to_dense(np.eye(3)[k] * sign) - to_dense(np.zeros(3))
        normals = np.empty(len(dense.data.polygons) * 3, np.float32)
        dense.data.polygons.foreach_get('normal', normals)
        faces &= normals.reshape(-1, 3) @ (way / np.linalg.norm(way)) > 0.5
    if not faces.any():
        raise RuntimeError(f"no face lies in the patch box {p['from']}")
    obj = R.copy_of(dense, 'patch')
    keep_faces(obj, faces)
    t = (to_game(A.verts(obj)) - src[:, 0]) / (src[:, 1] - src[:, 0])
    if p.get('turn'):
        t[:, [0, 2]] = 1 - t[:, [0, 2]]
    g = dst[:, 0] + t * (dst[:, 1] - dst[:, 0])
    if p.get('eaves'):
        bvh = BVHTree.FromObject(dense, bpy.context.evaluated_depsgraph_get())
        sky = Vector(to_dense(np.array([0.0, 100, 0])))
        for v in g:
            top = bvh.ray_cast(Vector((*to_dense(v)[:2], sky.z)), Vector((0, 0, -1)))[0]
            if top is None:
                raise RuntimeError(f'no roof over {v.round(2).tolist()}')
            v[1] = min(v[1], to_game(np.array(top))[1] - EAVES)
    obj.data.vertices.foreach_set('co', to_dense(g).astype(np.float32).ravel())
    obj.data.update()
    return obj


def spread(mask, cells):
    out = mask.copy()
    for i in range(-cells, cells + 1):
        for j in range(-cells, cells + 1):
            if i * i + j * j <= cells * cells:
                out |= np.roll(mask, (i, j), (0, 1))
    return out


def smoothed(q, times):
    for _ in range(times):
        q = (np.roll(q, 1, 0) + 2 * q + np.roll(q, -1, 0)) / 4
    return q


def footprint(g):
    # The outline of what stands within 0.3 m of the ground, its bays bridged, counterclockwise in x and -z, a point every CELL.
    g = g[g[:, 1] < 0.3]
    p = np.stack([g[:, 0], -g[:, 2]], 1)
    bay = round(BAY / CELL)
    lo = p.min(0) - (bay + 3) * CELL
    ij = np.floor((p - lo) / CELL).astype(int)
    solid = np.zeros(ij.max(0) + bay + 4, bool)
    solid[ij[:, 0], ij[:, 1]] = True
    solid = ~spread(~spread(solid, bay), bay)
    free = np.zeros((*solid.shape, 3), bool)
    free[:, :, 1] = ~solid
    solid = ~R.flood_outside(free)[:, :, 1]
    nxt = {}
    for i, j in np.argwhere(solid):
        for (di, dj), a, b in (((0, -1), (i, j), (i + 1, j)), ((1, 0), (i + 1, j), (i + 1, j + 1)), ((0, 1), (i + 1, j + 1), (i, j + 1)), ((-1, 0), (i, j + 1), (i, j))):
            if not solid[i + di, j + dj]:
                nxt.setdefault(a, []).append(b)
    loops = []
    while nxt:
        start = at = next(iter(nxt))
        loop = []
        while True:
            loop.append(at)
            to = nxt[at].pop()
            if not nxt[at]:
                del nxt[at]
            at = to
            if at == start:
                break
        loops.append(loop)
    return smoothed(np.array(max(loops, key=len), float) * CELL + lo, 20)


def skirted(dense, skirt, to_dense, to_game):
    s = float(np.linalg.norm(to_dense(np.array([1.0, 0, 0])) - to_dense(np.zeros(3))))
    edge = footprint(to_game(R.surface_samples(dense.data, CELL * s / 2)))
    along = np.roll(edge, -3, 0) - np.roll(edge, 3, 0)
    out = smoothed(np.stack([along[:, 1], -along[:, 0]], 1) / np.linalg.norm(along, axis=1, keepdims=True), 200)
    out /= np.linalg.norm(out, axis=1, keepdims=True)
    step = lambda q: np.roll(q, -1, 0) - q
    if (step(edge) * step(edge + out * SKIRT[-1][0])).sum(1).min() <= 0:
        raise RuntimeError("the skirt's rings cross, which folds it")
    rings = []
    for far, down in SKIRT:
        q = edge + out * far
        rings.append(np.stack([q[:, 0], np.full(len(q), LAP - down * (LAP + skirt['depth'])), -q[:, 1]], 1))
    n, k = len(edge), len(SKIRT)
    quads = [(r * n + i, (r + 1) * n + i, (r + 1) * n + (i + 1) % n, r * n + (i + 1) % n) for r in range(k - 1) for i in range(n)]
    me = bpy.data.meshes.new('skirt')
    me.from_pydata(to_dense(np.concatenate(rings)).tolist(), [], [list(range(n)), *quads, [(k - 1) * n + i for i in reversed(range(n))]])   # closed top and bottom, or the seal's own floor folds onto the rim
    # One texel of the mesh's own map colours it all.
    like = Vector(to_dense(np.array(skirt['like'], float)))
    _, _, face, _ = BVHTree.FromObject(dense, bpy.context.evaluated_depsgraph_get()).find_nearest(like)
    poly = dense.data.polygons[face]
    uv = np.mean([dense.data.uv_layers.active.data[i].uv[:] for i in poly.loop_indices], 0)
    me.uv_layers.new(name=dense.data.uv_layers.active.name).data.foreach_set('uv', np.tile(uv, len(me.loops)).astype(np.float32))
    me.materials.append(dense.material_slots[poly.material_index].material)
    obj = bpy.data.objects.new('skirt', me)
    bpy.context.collection.objects.link(obj)
    R.triangulate(obj)
    return obj


def settled(base, dense, to_game):
    # The sealed skirt, evened out and laid on the surface. The seal's snap leaves about 1% of so smooth a slope a cell off, and the
    # collapse keeps each one as a dark sliver.
    co = A.verts(base)
    below = np.flatnonzero(to_game(co)[:, 1] < 0)
    ends = np.empty(len(base.data.edges) * 2, np.int32)
    base.data.edges.foreach_get('vertices', ends)
    a, b = ends.reshape(-1, 2).T
    to, by = np.r_[a, b], np.r_[b, a]
    count = np.bincount(to, minlength=len(co))[:, None]
    bvh = BVHTree.FromObject(dense, bpy.context.evaluated_depsgraph_get())
    for _ in range(3):
        for _ in range(5):
            mean = np.stack([np.bincount(to, co[by, k], len(co)) for k in range(3)], 1) / count
            co[below] = mean[below]
        for i in below:
            co[i] = bvh.find_nearest(Vector(co[i]))[0]
    base.data.vertices.foreach_set('co', co.astype(np.float32).ravel())
    base.data.update()


def apply(dense, patches, skirt, to_dense, to_game):
    centres = to_game(A.face_centres(dense))
    parts = [copied(dense, centres, p, to_dense, to_game) for p in patches if 'from' in p]
    if skirt:
        parts.append(skirted(dense, skirt, to_dense, to_game))
    gone = np.any([in_box(centres, p['cut']) for p in patches if 'cut' in p] or [np.zeros(len(centres), bool)], 0)
    if gone.any():
        keep_faces(dense, ~gone)
    if parts:
        join(dense, parts)
