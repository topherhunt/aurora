# Texel layout by downscale loss: even charts, what each face loses at a coarser texture, and one density per chart bought with it
# (design/43-remesh.md "Static meshes"). The base that warp_texels.py bends; still.py runs it.

import json
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
import adaptive_lod as A  # noqa: E402

R = A.R


def log(stage, **kw):
    print('pilot: ' + json.dumps({'stage': stage, **kw}), flush=True)


def tri_verts(obj):
    t = np.empty(len(obj.data.polygons) * 3, np.int32)
    obj.data.polygons.foreach_get('vertices', t)
    return t.reshape(-1, 3)


def plain_smooth(obj):
    # The normals the adaptive build bakes with, before it splits them at 70
    # degrees for export. Bake rays leave along the normals, so baking with the
    # imported split normals changes the colour at every fold and skews the scores.
    R.activate(obj)
    if obj.data.has_custom_normals:
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    for name in ('sharp_edge', 'sharp_face'):
        if name in obj.data.attributes:
            obj.data.attributes.remove(obj.data.attributes[name])
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def image_array(img):
    w, h = img.size
    return R.pixels(img)[:, :3].reshape(h, w, 3)


# --- what each face loses at each density ---

def face_ids(uv_px, w, h):
    # Rasterise every face's UV triangle at texel centres; -1 is padding.
    F = np.full((h, w), -1, np.int32)
    for f, (a, b, c) in enumerate(uv_px):
        x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int)
        x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int)
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, w - 1), min(y1, h - 1)
        if x1 < x0 or y1 < y0:
            continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-12:
            continue
        u = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / d
        v = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / d
        inside = (u >= 0) & (v >= 0) & (u + v <= 1)
        F[y0:y1 + 1, x0:x1 + 1][inside] = f
    return F


def bilinear_up(L, f, size):
    # Texel centres of the full grid in the coarse grid's coordinates, clamped at the border.
    x = (np.arange(size) + 0.5) / f - 0.5
    i0 = np.clip(np.floor(x).astype(int), 0, L.shape[1] - 1)
    i1 = np.clip(i0 + 1, 0, L.shape[1] - 1)
    t = np.clip(x - np.floor(x), 0, 1)
    rows = L[:, i0] * (1 - t)[None, :, None] + L[:, i1] * t[None, :, None]
    return rows[i0] * (1 - t)[:, None, None] + rows[i1] * t[:, None, None]


def downscale_loss(H, F, factors):
    # Per face, the mean squared colour error of an area-average downscale by f
    # then a bilinear upscale: what a texture f times coarser cannot show. The
    # average skips padding, so one chart's colour does not bleed into another's.
    h, w = F.shape
    M = (F >= 0).astype(np.float32)
    n_faces = F.max() + 1
    inside = F >= 0
    count = np.bincount(F[inside], minlength=n_faces)
    out = []
    for f in factors:
        n = h // f
        S = (H * M[..., None]).reshape(n, f, n, f, 3).sum((1, 3))
        C = M.reshape(n, f, n, f).sum((1, 3))
        V = (C > 0).astype(np.float32)
        L = S / np.maximum(C, 1e-9)[..., None]
        num = bilinear_up(L * V[..., None], f, h)
        den = bilinear_up(V[..., None], f, h)
        U = num / np.maximum(den, 1e-9)
        e = ((H - U) ** 2).sum(-1)
        out.append(np.bincount(F[inside], weights=e[inside], minlength=n_faces) / np.maximum(count, 1))
    return np.stack(out, 1), count


# --- allocation ---

def even_charts(obj, px, padding, split, max_cost=2.0):
    # Even-density charts in texels, the faces where split is True charted apart
    # (a rig's head, as the shipped layout does) so a chart never spans both.
    co = A.verts(obj)
    tri = tri_verts(obj).astype(np.uint32)
    atlas = R.xatlas.Atlas()
    groups = [np.flatnonzero(split == g) for g in (False, True) if (split == g).any()]
    for faces in groups:
        used, local = np.unique(tri[faces], return_inverse=True)
        atlas.add_mesh(co[used], local.reshape(-1, 3).astype(np.uint32))
    options = R.xatlas.ChartOptions()
    options.max_cost = max_cost
    atlas.generate(options, pack_options(px, padding))
    ix, uvs, offset = np.empty_like(tri), [], 0
    for m, faces in enumerate(groups):
        vmap, ixm, uvm = atlas[m]
        used = np.unique(tri[faces])
        if not np.array_equal(used[vmap[ixm]], tri[faces]):
            raise RuntimeError('xatlas reordered faces or corners')
        ix[faces] = ixm + offset
        uvs.append(uvm)
        offset += len(uvm)
    uv = np.concatenate(uvs) * np.array([atlas.width, atlas.height], np.float32)
    parent = np.arange(len(uv))

    def root(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x
    for t in ix:
        for v in t[1:]:
            parent[root(v)] = root(t[0])
    _, vc = np.unique([root(v) for v in range(len(uv))], return_inverse=True)
    return uv, ix, vc[ix[:, 0]], vc


def chart_costs(uv, ix, fc, n):
    # UV area and boundary length per chart, in texels of the even layout.
    p, q, r = (uv[ix[:, k]] for k in range(3))
    d1, d2 = q - p, r - p
    uva = np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]) / 2
    count = {}
    for t in ix:
        for k in range(3):
            e = tuple(sorted((int(t[k]), int(t[(k + 1) % 3]))))
            count[e] = count.get(e, 0) + 1
    edges = np.array([e for e, c in count.items() if c == 1])
    vchart = np.empty(len(uv), np.int64)
    vchart[ix] = fc[:, None]
    blen = np.linalg.norm(uv[edges[:, 0]] - uv[edges[:, 1]], axis=1)
    return np.bincount(fc, uva, n), np.bincount(vchart[edges[:, 0]], blen, n)


def allocate(E, measured, area, fc, uv_area, perimeter, padding, floor):
    # One density s per chart, minimising sum(area * loss(s)) with the
    # texture spent held at the even layout's. A chart spends area * s^2 plus its
    # padding band, perimeter * padding * s: the band does not shrink with the
    # chart, so making a small chart coarser frees less than its area suggests.
    # floor is each chart's least density.
    n = len(uv_area)
    grid = np.linspace(-1.0, 2.0, 49)
    loss = np.stack([np.interp(grid, measured, row) for row in E]) * area[:, None]
    chart_loss = np.zeros((n, len(grid)))
    np.add.at(chart_loss, fc, loss)
    chart_loss[2.0 ** grid[None, :] < floor[:, None] - 1e-9] = np.inf
    s = 2.0 ** grid
    tex = uv_area[:, None] * s[None, :] ** 2 + (perimeter * padding)[:, None] * s[None, :]
    budget = (uv_area + perimeter * padding).sum()
    lo, hi = -12.0, 12.0
    for _ in range(60):
        lam = 10 ** ((lo + hi) / 2)
        pick = np.argmin(chart_loss + lam * tex, 1)
        used = tex[np.arange(n), pick].sum()
        lo, hi = ((lo + hi) / 2, hi) if used > budget else (lo, (lo + hi) / 2)
    return s[pick]


def repack(obj, uv, ix, vc, scale, px, padding):
    # Each even chart scaled about its centre, then packed again as UV charts.
    centre = np.stack([np.bincount(vc, uv[:, k]) / np.bincount(vc) for k in range(2)], 1)
    U = ((uv - centre[vc]) * scale[vc][:, None]).astype(np.float32)
    atlas = R.xatlas.Atlas()
    atlas.add_uv_mesh(U, ix.astype(np.uint32))
    atlas.generate(R.xatlas.ChartOptions(), pack_options(px, padding))
    if atlas.atlas_count != 1:
        raise RuntimeError(f'xatlas split {obj.name} over {atlas.atlas_count} atlases')
    vmap, ix2, uv2 = atlas[0]
    if not np.array_equal(vmap[ix2], ix):
        raise RuntimeError('xatlas reordered faces or corners')
    me = obj.data
    starts = np.empty(len(me.polygons), np.int32)
    me.polygons.foreach_get('loop_start', starts)
    loop_uv = np.empty((len(me.loops), 2), np.float32)
    loop_uv[starts[:, None] + np.arange(3)] = uv2[ix2]
    while me.uv_layers:
        me.uv_layers.remove(me.uv_layers[0])
    me.uv_layers.new(name='UVMap').data.foreach_set('uv', loop_uv.ravel())
    return atlas.chart_count


def pack_options(px, padding):
    pack = R.xatlas.PackOptions()
    pack.resolution = px
    pack.padding = padding
    pack.bruteForce = True
    return pack


# --- sampling ---

def bary_of(p, a, b, c):
    v0, v1, v2 = b - a, c - a, p - a
    d00, d01, d11 = (v0 * v0).sum(1), (v0 * v1).sum(1), (v1 * v1).sum(1)
    d20, d21 = (v2 * v0).sum(1), (v2 * v1).sum(1)
    den = np.where(np.abs(d00 * d11 - d01 * d01) < 1e-30, 1e-30, d00 * d11 - d01 * d01)
    v = (d11 * d20 - d01 * d21) / den
    w = (d00 * d21 - d01 * d20) / den
    return np.clip(np.stack([1 - v - w, v, w], 1), 0, 1)


def sample_image(I, uv):
    h, w, _ = I.shape
    x, y = uv[:, 0] * w - 0.5, uv[:, 1] * h - 0.5
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    tx, ty = (x - x0)[:, None], (y - y0)[:, None]
    g = lambda yy, xx: I[np.clip(yy, 0, h - 1), np.clip(xx, 0, w - 1)]
    return (g(y0, x0) * (1 - tx) + g(y0, x0 + 1) * tx) * (1 - ty) + (g(y0 + 1, x0) * (1 - tx) + g(y0 + 1, x0 + 1) * tx) * ty
