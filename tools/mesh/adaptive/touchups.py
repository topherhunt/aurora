# Changes a prop's spec asks of its mesh before the collapse, in game metres (still.py game_frame):
#   shaft:  {at: [x, y, z], r, top}     a well: a black floor of radius r at `at`, and the wall inside r darkened from its own colour at
#                                       height `top` to black at the floor
#   floors: [{at: [x, y, z], r, like: {at: [x, y, z], across: 'x', r}}]   a level floor where the generator left none, wearing the
#                                       picture within like.r of like.at, read across x or z and up y
#                                       with `upright`, a wall facing +z instead, the back of a niche: a thin hollow shell behind it then
#                                       fills solid, where its two sides would collapse through each other
#   smooth: [{at: [x, z], r, lip, low, blur, high?}]   what lies within r above height `low` (and below `high`), a heap of small round things, becomes one soft mound
#                                       that wears their picture: its height blurred over `blur`, run `lip` further out into the wall round it
import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

import patches as P
import warp_texels as W

A, R = W.A, W.R
CELLS = 28          # across a floor, one texel each
BLACK_ABOVE = 0.15  # of the way from a shaft's floor to its top, still black


def disc(at, r):
    # The level square cells whose middles lie within r of `at`: corners per cell in metres, and each middle's offset from `at`.
    step = 2 * r / CELLS
    mid = (np.arange(CELLS) + 0.5) * step - r
    x, z = (m.ravel() for m in np.meshgrid(mid, mid, indexing='ij'))
    inside = np.hypot(x, z) < r
    x, z = x[inside], z[inside]
    corner = [np.stack([at[0] + x + i * step / 2, np.full(len(x), float(at[1])), at[2] + z + j * step / 2], -1) for i, j in ((-1, -1), (-1, 1), (1, 1), (1, -1))]
    return np.stack(corner, 1), np.stack([x, z], 1)


def add_disc(dense, corners, to_dense, material, uv=None):
    n = len(corners)
    me = bpy.data.meshes.new('floor')
    me.from_pydata(to_dense(corners.reshape(-1, 3)).tolist(), [], np.arange(n * 4).reshape(n, 4).tolist())
    me.materials.append(material)
    if uv is not None:
        me.uv_layers.new(name=dense.data.uv_layers.active.name).data.foreach_set('uv', np.repeat(uv, 4, 0).astype(np.float32).ravel())
    obj = bpy.data.objects.new('floor', me)
    bpy.context.collection.objects.link(obj)
    R.triangulate(obj)
    P.join(dense, [obj])


def picture_at(dense, points):
    # The map coordinates and the material of the surface nearest each point.
    bvh = BVHTree.FromObject(dense, bpy.context.evaluated_depsgraph_get())
    co, uvs, uv, mats = A.verts(dense), dense.data.uv_layers.active.data, [], []
    for p in points:
        on, _, face, _ = bvh.find_nearest(Vector(p))
        poly = dense.data.polygons[face]
        a, b, c = co[list(poly.vertices)]
        t = np.linalg.lstsq(np.stack([b - a, c - a], 1), np.array(on) - a, rcond=None)[0]
        ua, ub, uc = (np.array(uvs[i].uv[:]) for i in poly.loop_indices)
        uv.append(ua + (ub - ua) * t[0] + (uc - ua) * t[1])
        mats.append(poly.material_index)
    if len(set(mats)) != 1:
        raise RuntimeError('the picture a floor copies spans two materials')
    return np.array(uv), dense.material_slots[mats[0]].material


def black():
    mat = bpy.data.materials.new('black')
    mat.use_nodes = True
    R.principled(mat).inputs['Base Color'].default_value = (0, 0, 0, 1)
    return mat


def apply(dense, shaft, floors, to_dense):
    # Before the seal, which then keeps each floor as part of the solid.
    for f in floors:
        corners, off = disc(f['at'], f['r'])
        if f.get('upright'):
            at = np.array(f['at'], float)
            corners = at + (corners - at)[..., [0, 2, 1]] * [1, -1, 1]
            off[:, 1] *= -1
        side, like = {'x': [1, 0, 0], 'z': [0, 0, 1]}[f['like']['across']], np.array(f['like']['at'], float)
        off *= f['like']['r'] / f['r']
        uv, mat = picture_at(dense, to_dense(like + off[:, :1] * side + off[:, 1:] * np.array([0, 1, 0])))
        add_disc(dense, corners, to_dense, mat, uv)
    if shaft:
        add_disc(dense, disc(shaft['at'], shaft['r'])[0], to_dense, black())


def shade(shaft, to_game):
    # What a point's colour is multiplied by.
    def factor(points):
        g = to_game(points)
        floor = shaft['at'][1]
        t = np.clip(((g[:, 1] - floor) / (shaft['top'] - floor) - BLACK_ABOVE) / (1 - BLACK_ABOVE), 0, 1)
        inside = np.hypot(g[:, 0] - shaft['at'][0], g[:, 2] - shaft['at'][2]) < shaft['r']
        return np.where(inside, t * t * (3 - 2 * t), 1)
    return factor


def check_shaft(obj, image, shaft, to_dense):
    # The finished well, looked at straight down from just over its floor, under any bucket: the floor is there, and black.
    from_y = shaft['at'][1] + 0.2 * (shaft['top'] - shaft['at'][1])
    down = BVHTree.FromObject(obj, bpy.context.evaluated_depsgraph_get()).ray_cast(Vector(to_dense(np.array([shaft['at'][0], from_y, shaft['at'][2]]))), Vector((0, 0, -1)))
    if down[0] is None:
        raise RuntimeError('the well has no floor')
    uv = np.mean([obj.data.uv_layers.active.data[i].uv[:] for i in obj.data.polygons[down[2]].loop_indices], 0)
    colour = W.E.sample_image(image, uv[None] * 1.0)[0]
    if colour.max() > 0.04:
        raise RuntimeError(f"the well's floor is not black: {colour.round(3).tolist()}")


def smoothed(dense, heaps, to_dense, to_game):
    # A copy of the source mesh with each heap's faces replaced by a level-blurred sheet of its own tops, for the seal to close. The sheet runs
    # `lip` past the heap, into the wall round it, or the seal floods the inside. A heap under a roof gives `high`, which the rays start from and
    # what lies above is kept.
    shape = R.copy_of(dense, 'shape')
    bvh = BVHTree.FromObject(dense, bpy.context.evaluated_depsgraph_get())
    for heap in heaps:
        (cx, cz), r, step = heap['at'], heap['r'], heap['blur'] / 8
        top, down = heap.get('high', to_game(A.verts(dense))[:, 1].max() + step), Vector((0, 0, -1))
        n = int(np.ceil((r + heap['lip']) / step))
        u = np.arange(-n, n + 1) * step
        x, z = np.meshgrid(u, u, indexing='ij')
        high, on = np.zeros(x.shape), np.hypot(x, z) < r
        for i, j in np.argwhere(on):
            high[i, j] = to_game(np.array(bvh.ray_cast(Vector(to_dense(np.array([cx + x[i, j], top, cz + z[i, j]]))), down)[0])[None])[0, 1]
        g = np.exp(-(u[:, None] - u[None]) ** 2 / (2 * heap['blur'] ** 2))
        high = (g @ (high * on) @ g) / (g @ on @ g)
        bm = bmesh.new()
        bm.from_mesh(shape.data)
        c = to_game(np.array([f.calc_center_median() for f in bm.faces]))
        gone = (np.hypot(c[:, 0] - cx, c[:, 2] - cz) < r) & (c[:, 1] > heap['low']) & (c[:, 1] < top)
        bmesh.ops.delete(bm, geom=[f for f, d in zip(list(bm.faces), gone) if d], context='FACES')
        bm.to_mesh(shape.data)
        bm.free()
        sheet = np.stack([cx + x, high, cz + z], -1)
        cells = np.stack([sheet[:-1, :-1], sheet[:-1, 1:], sheet[1:, 1:], sheet[1:, :-1]], 2).reshape(-1, 4, 3)
        mid = cells.mean(1)
        add_disc(shape, cells[np.hypot(mid[:, 0] - cx, mid[:, 2] - cz) < r + heap['lip']], to_dense, black())
    return shape
