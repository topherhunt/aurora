# The head-weighted colour atlas behind head-atlas.mjs (design/27-creature-pipeline.md, "the head atlas").
#
#   Blender --background --factory-startup --python tools/creatures/head-atlas.py -- \
#     --glb anim-idle.glb --head Head,Jaw --px 512 --out <prefix> [--max-y Y] [--dense meshes/0.glb --tier meshes/0-lod1.glb [--far rig-far.glb --far-tier far.glb]]
#
# Keeps the rigged mesh's own UV islands, scales the head's by k about each island's centre, and repacks with
# xatlas. Without --dense the atlas is resampled from the GLB's own colour map through the old UVs; with it, it is
# baked from the dense TRELLIS source by remesh.py's bake. --far lays a second, ready-made tier of the same rig on
# the same map, its vertices and triangles after the first's. Writes <prefix>.png and <prefix>.json.

import argparse, json, os, struct, sys, tempfile, zlib
import numpy as np
import bpy

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..'))
sys.path.insert(0, os.path.join(ROOT, 'tools/mesh/.pydeps'))
sys.path.insert(0, os.path.join(ROOT, 'tools/mesh'))
import xatlas

DT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
K_MAX = 2.0  # the head's islands at most twice the side, four times the texels
HEAD_UV_MAX = 0.5  # and never more than half the atlas, so a big-headed rig keeps a body
K_MIN = 1.2  # below this the repack's gutters cost the body more than the head gains: the rig's layout stays
FAR_SHARE = 0.5  # the far tier's texels a metre, against the near tier's body
SS = 4  # resample: samples a texel side
PAD = 4  # texels between islands at the 2048 a resampled map packs at
PAD_DENSE = 1 / 128  # and as a share of a dense bake's side: 4 at 512, 2 at 256, whose islands 4 would starve


def args():
    p = argparse.ArgumentParser()
    p.add_argument('--glb', required=True)
    p.add_argument('--head', required=True, help='comma-separated joint names')
    p.add_argument('--px', type=int, required=True)
    p.add_argument('--out', required=True)
    p.add_argument('--max-y', type=float, help='head triangles whose bind-pose centroid is above this count as body')
    p.add_argument('--k', type=float, default=K_MAX, help='the most the head may grow; 1 for a tier whose own layout already favours it')
    p.add_argument('--dense')
    p.add_argument('--tier', help='the sealed tier the rig was built from, which places the rig in --dense')
    p.add_argument('--far', help='a coarser rig of the same skeleton to share the map; needs --dense')
    p.add_argument('--far-tier', help='the unrigged mesh --far was built from')
    return p.parse_args(sys.argv[sys.argv.index('--') + 1:])


def read_glb(path):
    b = open(path, 'rb').read()
    if struct.unpack_from('<I', b, 0)[0] != 0x46546C67:
        raise RuntimeError(f'{path} is not a GLB')
    off, j, binc = 12, None, None
    while off < len(b):
        n, t = struct.unpack_from('<II', b, off)
        d = b[off + 8: off + 8 + n]
        if t == 0x4E4F534A: j = json.loads(d)
        elif t == 0x004E4942: binc = d
        off += 8 + n + (-n % 4)
    return j, binc


def acc(j, b, i):
    a = j['accessors'][i]
    v = j['bufferViews'][a['bufferView']]
    dt, n = DT[a['componentType']], NC[a['type']]
    if v.get('byteStride') not in (None, np.dtype(dt).itemsize * n):
        raise RuntimeError('interleaved accessor')
    arr = np.frombuffer(b, dt, a['count'] * n, v.get('byteOffset', 0) + a.get('byteOffset', 0))
    return arr.reshape(a['count'], n) if n > 1 else arr.copy()


def colour_image(j, b):
    slot = j['materials'][0]['pbrMetallicRoughness']['baseColorTexture']
    tex = j['textures'][slot['index']]
    src = tex['source'] if 'source' in tex else tex['extensions']['EXT_texture_webp']['source']
    v = j['bufferViews'][j['images'][src]['bufferView']]
    data = b[v.get('byteOffset', 0): v.get('byteOffset', 0) + v['byteLength']]
    ext = 'png' if data[:4] == b'\x89PNG' else 'webp' if data[:4] == b'RIFF' else 'jpg'
    f = tempfile.NamedTemporaryFile(suffix='.' + ext, delete=False)
    f.write(data); f.close()
    img = bpy.data.images.load(f.name)
    w, h = img.size
    a = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(a)
    os.unlink(f.name)
    return a.reshape(h, w, 4)[::-1, :, :3].copy()  # top row first, as glTF UVs read it


def write_png(path, rgb):
    h, w, _ = rgb.shape
    raw = b''.join(b'\x00' + rgb[y].tobytes() for y in range(h))
    chunk = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xFFFFFFFF)
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0))
                           + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))


def tri_area(p, t):
    a, b, c = p[t[:, 0]], p[t[:, 1]], p[t[:, 2]]
    u, v = b - a, c - a
    if p.shape[1] == 2: return 0.5 * np.abs(u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0])
    return 0.5 * np.linalg.norm(np.cross(u, v), axis=1)


def repack(UV, I, head_tri, k, px, pad):
    # Tripo's own islands pack far tighter than a fresh xatlas unwrap (0.68 of the image against 0.44), so they
    # are kept. A vertex used by head and body faces is split, so no island crosses the neck.
    N = len(UV)
    in_head = np.zeros(N, bool); in_head[I[head_tri].ravel()] = True
    ext = I.copy()
    body = ~head_tri
    ext[body] = np.where(in_head[I[body]], I[body] + N, I[body])
    uv = np.concatenate([UV, UV]).astype(np.float64)
    parent = np.arange(2 * N)
    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]; x = parent[x]
        return x
    for a, b, c in ext[head_tri]:
        ra = find(a); parent[find(b)] = ra; parent[find(c)] = ra
    hv = np.unique(ext[head_tri].ravel())
    roots = np.array([find(v) for v in hv])
    for r in np.unique(roots):
        vs = hv[roots == r]
        c = uv[vs].mean(0)
        uv[vs] = c + (uv[vs] - c) * k
    used, local = np.unique(ext.ravel(), return_inverse=True)
    local = local.reshape(-1, 3)
    atlas = xatlas.Atlas()
    atlas.add_uv_mesh(uv[used].astype(np.float32), local.astype(np.uint32), head_tri.astype(np.uint32).reshape(-1, 1))
    po = xatlas.PackOptions(); po.resolution = px; po.padding = pad; po.bruteForce = True
    atlas.generate(xatlas.ChartOptions(), po)
    if atlas.atlas_count != 1:
        raise RuntimeError(f'xatlas used {atlas.atlas_count} atlases')
    mv, mi, muv = atlas[0]
    if not np.array_equal(mv[mi], local):
        raise RuntimeError('xatlas reordered faces or corners')
    return used[mv] % N, muv.astype(np.float32), mi.astype(np.int64)


def resample(src, I, uv_old, index, uv_new, px):
    H, W, _ = src.shape
    acc_c = np.zeros((px, px, 3), np.float64); cnt = np.zeros((px, px), np.float64)
    offs = (np.arange(SS) + 0.5) / SS
    for t in range(len(I)):
        q = uv_new[index[t]] * px
        o = uv_old[I[t]]
        x0, y0 = np.floor(q.min(0)).astype(int); x1, y1 = np.ceil(q.max(0)).astype(int)
        x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, px), min(y1, px)
        if x1 <= x0 or y1 <= y0: continue
        X, Y = np.meshgrid((np.arange(x0, x1)[:, None] + offs[None, :]).ravel(), (np.arange(y0, y1)[:, None] + offs[None, :]).ravel())
        a, b, c = q
        d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(d) < 1e-12: continue
        l0 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / d
        l1 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / d
        l2 = 1 - l0 - l1
        ins = (l0 >= -1e-6) & (l1 >= -1e-6) & (l2 >= -1e-6)
        if not ins.any(): continue
        l0, l1, l2, X, Y = l0[ins], l1[ins], l2[ins], X[ins], Y[ins]
        u = l0 * o[0, 0] + l1 * o[1, 0] + l2 * o[2, 0]
        v = l0 * o[0, 1] + l1 * o[1, 1] + l2 * o[2, 1]
        fx = np.clip(u * W - 0.5, 0, W - 1.001); fy = np.clip(v * H - 0.5, 0, H - 1.001)
        ix, iy = fx.astype(int), fy.astype(int); tx, ty = (fx - ix)[:, None], (fy - iy)[:, None]
        col = (src[iy, ix] * (1 - tx) * (1 - ty) + src[iy, ix + 1] * tx * (1 - ty)
               + src[iy + 1, ix] * (1 - tx) * ty + src[iy + 1, ix + 1] * tx * ty)
        np.add.at(acc_c, (Y.astype(int), X.astype(int)), col); np.add.at(cnt, (Y.astype(int), X.astype(int)), 1)
    out = np.zeros((px, px, 3), np.float64)
    hit = cnt > 0
    out[hit] = acc_c[hit] / cnt[hit][:, None]
    return extend(out, hit)


def extend(img, hit, n=16):
    # The bake's EXTEND margin: covered texels grown outward so mips do not pull in background.
    for _ in range(n):
        s = np.zeros_like(img); c = np.zeros(hit.shape)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            sh = np.roll(np.roll(hit, dy, 0), dx, 1)
            s += np.roll(np.roll(img, dy, 0), dx, 1) * sh[..., None]; c += sh
        grow = ~hit & (c > 0)
        img[grow] = s[grow] / c[grow][:, None]
        hit = hit | grow
    img[~hit] = img[hit].mean(0)
    return img


def dense_positions(tier_path, P, I):
    # The rig's vertices in the dense mesh's frame, through the sealed tier it was rigged from (which shares that
    # frame). A rig that kept the tier's triangles may have moved any vertex (the rumpus turned its head), so the
    # tier's own positions stand in; one that added geometry (the lithian's mouth) kept the tier's vertices first
    # under a rigid turn, which is fitted and applied to all of it.
    tj, tb = read_glb(tier_path)
    node = next(n for n in tj['nodes'] if 'mesh' in n)
    if any(k in node for k in ('matrix', 'translation', 'rotation', 'scale')):
        raise RuntimeError(f'{tier_path}: the mesh node carries a transform')
    prim = tj['meshes'][0]['primitives'][0]
    T = acc(tj, tb, prim['attributes']['POSITION']).astype(np.float64)
    if len(T) == len(P) and np.array_equal(acc(tj, tb, prim['indices']).astype(np.int64).reshape(-1, 3), I):
        return T
    A = P[:len(T)]
    ca, cb = A.mean(0), T.mean(0)
    U, _, Vt = np.linalg.svd((A - ca).T @ (T - cb))
    R = Vt.T @ np.diag([1, 1, np.sign(np.linalg.det(Vt.T @ U.T))]) @ U.T
    if np.abs((A - ca) @ R.T + cb - T).max() > 1e-4:
        raise RuntimeError(f'{tier_path} is not the mesh this rig was built from')
    return (P - ca) @ R.T + cb


def bake_dense(dense_path, P, index, uv_new, px):
    import remesh
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.samples = 1
    dense = remesh.import_dense(dense_path)
    # Welded and smooth, seams only in the UV layer, as remesh bakes it: split vertices bend the cage's extrusion
    # normals at every seam and pull dark slivers in from the wrong side.
    uniq, weld = np.unique(np.round(P, 7), axis=0, return_inverse=True)
    faces = weld.ravel()[index]
    co = np.stack([uniq[:, 0], -uniq[:, 2], uniq[:, 1]], 1)  # glTF (x, y, z) is Blender (x, -z, y)
    me = bpy.data.meshes.new('low')
    me.from_pydata(co.tolist(), [], faces.tolist())
    me.update()
    if len(me.polygons) != len(index): raise RuntimeError('Blender dropped faces')
    loops = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', loops)
    starts = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('loop_start', starts)
    luv = np.empty((len(me.loops), 2), np.float32)
    for c in range(3):
        if not np.array_equal(loops[starts + c], faces[:, c]): raise RuntimeError('Blender reordered corners')
        v = index[:, c]
        luv[starts + c] = np.stack([uv_new[v, 0], 1 - uv_new[v, 1]], 1)
    me.uv_layers.new(name='UVMap').data.foreach_set('uv', luv.ravel())
    for p in me.polygons: p.use_smooth = True
    low = bpy.data.objects.new('low', me); scene.collection.objects.link(low)
    remesh.bake_tier(dense, low, px, None, None, 0.2 * max(dense.dimensions))
    a = np.empty(px * px * 4, np.float32); bpy.data.images[f'{low.name}-color'].pixels.foreach_get(a)
    return a.reshape(px, px, 4)[::-1, :, :3]


def main():
    a = args()
    j, b = read_glb(a.glb)
    if len(j['meshes']) != 1 or len(j['meshes'][0]['primitives']) != 1:
        raise RuntimeError('expected one primitive')
    prim = j['meshes'][0]['primitives'][0]
    P = acc(j, b, prim['attributes']['POSITION']).astype(np.float64)
    UV = acc(j, b, prim['attributes']['TEXCOORD_0']).astype(np.float64)
    J = acc(j, b, prim['attributes']['JOINTS_0']).astype(np.int64)
    Wt = acc(j, b, prim['attributes']['WEIGHTS_0']).astype(np.float64)
    I = acc(j, b, prim['indices']).astype(np.int64).reshape(-1, 3)
    names = [j['nodes'][n]['name'] for n in j['skins'][0]['joints']]
    want = a.head.split(',')
    missing = [n for n in want if n not in names]
    if missing: raise RuntimeError(f'no joints {missing}')
    is_head = np.isin(np.arange(len(names)), [names.index(n) for n in want])
    head_tri = (Wt * is_head[J]).sum(1)[I].mean(1) >= 0.5
    if a.max_y is not None:
        head_tri &= P[I][:, :, 1].mean(1) <= a.max_y
    if not head_tri.any(): raise RuntimeError(f'no triangle is weighted to {want}')

    uv_area = tri_area(UV, I)
    h = uv_area[head_tri].sum() / uv_area.sum()
    near = len(I)
    if a.far:
        if not a.dense: raise RuntimeError('--far is baked from --dense')
        fj, fb = read_glb(a.far)
        fp = fj['meshes'][0]['primitives'][0]
        FP = acc(fj, fb, fp['attributes']['POSITION']).astype(np.float64)
        FUV = acc(fj, fb, fp['attributes']['TEXCOORD_0']).astype(np.float64)
        FI = acc(fj, fb, fp['indices']).astype(np.int64).reshape(-1, 3)
        density = lambda uv, p, i: np.sqrt(tri_area(uv, i).sum() / tri_area(p, i).sum())
        FUV *= FAR_SHARE * density(UV, P, I[~head_tri]) / density(FUV, FP, FI)
        dense_P = np.concatenate([dense_positions(a.tier, P, I), dense_positions(a.far_tier, FP, FI)])
        I = np.concatenate([I, FI + len(P)])
        P, UV = np.concatenate([P, FP]), np.concatenate([UV, FUV])
        head_tri = np.concatenate([head_tri, np.zeros(len(FI), bool)])
    elif a.dense:
        dense_P = dense_positions(a.tier, P, I)
    k = min(a.k, float(np.sqrt(HEAD_UV_MAX / (1 - HEAD_UV_MAX) * (1 - h) / h)))
    # A remesh's islands were packed for its own map; Tripo's for the 2048 it hands back.
    if k < K_MIN and not a.far:
        vmap, uv_new, index = np.arange(len(P)), UV.astype(np.float32), I
        img = colour_image(j, b)
    elif a.dense:
        vmap, uv_new, index = repack(UV, I, head_tri, k, a.px, round(a.px * PAD_DENSE))
        img = bake_dense(a.dense, dense_P[vmap], index, uv_new, a.px)
    else:
        vmap, uv_new, index = repack(UV, I, head_tri, k, 2048, PAD)
        img = resample(colour_image(j, b), I, UV, index, uv_new, a.px)
    write_png(a.out + '.png', (np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8))

    # Texels per model unit at px, head and body, before and after.
    A3 = tri_area(P, I)
    is_near = np.arange(len(I)) < near
    dens = lambda uvs, idx, sel: round(float(np.sqrt(tri_area(uvs * a.px, idx)[sel].sum() / A3[sel].sum())), 1)
    new_area = tri_area(uv_new, index)
    stats = {
        'k': round(k, 2), 'kept': bool(k < K_MIN and not a.far), 'headSurface': round(float(A3[head_tri].sum() / A3[is_near].sum()), 3),
        'headUv': round(float(new_area[head_tri].sum() / new_area.sum()), 3),
        'head': [dens(UV, I, head_tri), dens(uv_new, index, head_tri)],
        'body': [dens(UV, I, ~head_tri & is_near), dens(uv_new, index, ~head_tri & is_near)],
        'far': dens(uv_new, index, ~is_near) if a.far else None,
        'verts': [int(len(P)), int(len(vmap))],
    }
    json.dump({'vmap': vmap.tolist(), 'uv': uv_new.ravel().tolist(), 'index': index.ravel().tolist(), 'stats': stats},
              open(a.out + '.json', 'w'))


main()
