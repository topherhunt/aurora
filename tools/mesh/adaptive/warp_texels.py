# A generated mesh's texels (design/43-remesh.md "Static meshes"): charts cut by xatlas, then warped so texels
# gather where the picture changes and stretch along its grain, nested by shape, and solved so that the filtered map, not each
# texel, is nearest the dense mesh's colour.
import math
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import error_texels as E  # noqa: E402

A, R = E.A, E.R
REF = 2048
UNSEEN = 0.05   # what a surface nobody sees still counts for, on a mesh that does not move
PRICE = 0.6     # texels a texel of chart edge costs in gaps
POWER = 0.6     # error falls as (gradient energy a texel)^POWER, measured
FLOOR = 0.005   # share of the mean gradient energy every face is given
MAX_STRETCH = 4.0


def to_linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def to_srgb(c):
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - 0.055)


def edges_of(tri):
    return np.stack([tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]], 2).astype(np.float64)


def tri_areas(tri):
    return np.abs(np.linalg.det(edges_of(tri))) / 2


def inverses(M, least):
    # Of the 2x2s whose determinant is past least; the rest are zero and marked False.
    d = M[:, 0, 0] * M[:, 1, 1] - M[:, 0, 1] * M[:, 1, 0]
    ok = np.abs(d) > least
    out = np.zeros_like(M)
    out[ok] = np.linalg.inv(M[ok])
    return out, ok


def reference(dense, base, vis, size, unseen=UNSEEN, cage=None, shade=None):
    # The dense colour at REF on an even layout, as points on the surface: face, barycentrics, colour, and how much it is seen.
    # Baked through rays, or read straight off the map when base is the dense mesh itself. A texel no ray reached bakes
    # black: it counts for nothing and wears its reached neighbours' colour, or the map is fitted to black flecks. cage: how far out the
    # rays start. shade: what a point's colour is multiplied by.
    ref = R.copy_of(base, 'ref')
    R.unwrap(ref, REF, 8)
    reached = np.ones((REF, REF), bool)
    if base is not dense:
        _, reached = R.bake_tier(dense, ref, REF, cage, None, 0.25 * size)
        reached = reached.reshape(REF, REF)
        image = E.image_array(A.image_of(ref)).astype(np.float32)
        if not reached.any():
            raise RuntimeError(f'no ray from {base.name} reached the dense mesh')
        image = spread_into(image, reached)
    uv = A.loop_uvs(ref) * REF
    bpy.data.meshes.remove(ref.data)
    faces = E.face_ids(uv, REF, REF)
    y, x = np.nonzero(faces >= 0)
    f = faces[y, x]
    flat = lambda p: np.c_[p, np.zeros(len(p))]
    t = uv[f]
    bary = E.bary_of(flat(np.stack([x + 0.5, y + 0.5], 1)), *[flat(t[:, k]) for k in range(3)]).astype(np.float32)
    if base is dense:
        own = np.einsum('nk,nkd->nd', bary, A.loop_uvs(dense)[f])
        image = np.zeros((REF, REF, 3), np.float32)
        image[y, x] = E.sample_image(E.image_array(A.image_of(dense)), own)
    if shade:
        image[y, x] *= shade(np.einsum('nk,nkd->nd', bary, A.verts(base)[A.tris_of(base)[f]]))[:, None]
    seen = np.maximum(vis, unseen)
    r = {'image': image, 'uv': uv, 'faces': faces, 'y': y, 'x': x, 'f': f, 'bary': bary, 'colour': image[y, x],
         'weight': (seen[f] * reached[y, x]).astype(np.float32), 'area': A.face_areas(base) * seen,
         'reached': round(float(reached[y, x].mean()), 3)}
    r['fine'] = (image - window_mean(r, 8)(image.astype(np.float64)))[y, x]
    return r


def spread_into(img, have):
    # Texels outside `have` (square, a power of two) take the mean of those inside from the finest mip that holds any.
    levels = [(img * have[..., None], have.astype(np.float32))]
    while len(levels[-1][1]) > 1:
        c, w = levels[-1]
        n = len(w) // 2
        levels.append((c.reshape(n, 2, n, 2, -1).sum((1, 3)), w.reshape(n, 2, n, 2).sum((1, 3))))
    out = levels[-1][0] / levels[-1][1][..., None]
    for c, w in reversed(levels[:-1]):
        up = out.repeat(2, 0).repeat(2, 1)
        out = np.where(w[..., None] > 0, c / np.maximum(w, 1e-9)[..., None], up)
    return np.where(have[..., None], img, out).astype(img.dtype)


def window_mean(r, k):
    # Mean of the covered reference texels within k of each.
    def total(img):
        c = np.cumsum(np.cumsum(np.pad(img, ((k, k), (k, k), (0, 0))), 0), 1)
        return c[2 * k:, 2 * k:] - c[:-2 * k, 2 * k:] - c[2 * k:, :-2 * k] + c[:-2 * k, :-2 * k]
    mask = (r['faces'] >= 0).astype(np.float64)[..., None]
    count = np.maximum(total(mask)[:REF, :REF], 1)
    return lambda img: total(img * mask)[:REF, :REF] / count


# --- the warp ---

def gradients(r, q, ix):
    # The picture's gradient at each reference texel inside a face, in chart coordinates: face, 2 x channels, weight.
    img, F, y, x = window_mean(r, 2)(r['image'].astype(np.float64)), r['faces'], r['y'], r['x']
    ok = (x > 0) & (y > 0) & (x < REF - 1) & (y < REF - 1)
    y, x, f, w = y[ok], x[ok], r['f'][ok], r['weight'][ok]
    ok = (F[y, x - 1] >= 0) & (F[y, x + 1] >= 0) & (F[y - 1, x] >= 0) & (F[y + 1, x] >= 0)
    y, x, f, w = y[ok], x[ok], f[ok], w[ok]
    g = np.stack([img[y, x + 1] - img[y, x - 1], img[y + 1, x] - img[y - 1, x]], 1) / 2
    back, _ = inverses(edges_of(q[ix]), 1e-9)
    return f, np.einsum('nji,njc->nic', (edges_of(r['uv']) @ back)[f], g), w


def along_grain(r, q, ix, fc, vc):
    # Each chart squeezed along the direction its picture changes least, its area kept.
    f, g, w = gradients(r, q, ix)
    C = np.zeros((fc.max() + 1, 2, 2))
    np.add.at(C, fc[f], np.einsum('nic,njc->nij', g, g) * w[:, None, None])
    e, V = np.linalg.eigh(C + (np.trace(C, axis1=1, axis2=2) * 1e-3 + 1e-12)[:, None, None] * np.eye(2))
    ratio = np.minimum(np.sqrt(e[:, 1] / e[:, 0]), MAX_STRETCH)
    M = np.einsum('nij,nj,nkj->nik', V, np.stack([ratio ** -0.5, ratio ** 0.5], 1), V)
    return np.einsum('nij,nj->ni', M[vc], q)


def warp(r, q, ix, fc, vc, px, steps=3000):
    # Moves every chart's vertices to minimise the sum over faces of area x (gradient energy per texel)^POWER plus a price on
    # the texels they take, one step size a chart; a step that flips a face is refused. The price settles where the map is full.
    q, n, charts = q.astype(np.float64), len(ix), fc.max() + 1
    f, g, _ = gradients(r, q, ix)
    G = np.zeros((n, 2, 2))
    outer = np.einsum('nic,njc->nij', g, g)
    for i in range(2):
        for j in range(2):
            G[:, i, j] = np.bincount(f, outer[:, i, j], n) / np.maximum(np.bincount(f, minlength=n), 1)
    wt = r['area'] / r['area'].sum()
    G += FLOOR * (np.trace(G, axis1=1, axis2=2) @ wt) * np.eye(2)
    back, live = inverses(edges_of(q[ix]), 1e-4)
    rest = np.where(live, tri_areas(q[ix]), 0)
    e = np.sort(np.concatenate([ix[:, [0, 1]], ix[:, [1, 2]], ix[:, [2, 0]]]), axis=1)
    e, count = np.unique(e, axis=0, return_counts=True)
    rim = e[count == 1]

    def energy(u, price):
        J = edges_of(u[ix]) @ back
        d = J[:, 0, 0] * J[:, 1, 1] - J[:, 0, 1] * J[:, 1, 0]
        flipped = live & (d <= 0.004)
        d = np.where(flipped | ~live, 1.0, d)
        adj = np.stack([np.stack([J[:, 1, 1], -J[:, 0, 1]], 1), np.stack([-J[:, 1, 0], J[:, 0, 0]], 1)], 1)
        Ji = adj / d[:, None, None]
        S = Ji.transpose(0, 2, 1) @ G @ Ji
        tr = np.maximum(np.trace(S, axis1=1, axis2=2), 1e-12)
        err, taken = np.where(live, wt * tr ** POWER, 0), rest * d
        by_J = (wt * POWER * tr ** (POWER - 1))[:, None, None] * -2 * (Ji @ S).transpose(0, 2, 1) + (price * rest)[:, None, None] * adj.transpose(0, 2, 1)
        by_edge = np.where(live[:, None, None], by_J, 0) @ back.transpose(0, 2, 1)
        along = u[rim[:, 1]] - u[rim[:, 0]]
        length = np.linalg.norm(along, axis=1) + 1e-9
        grad = np.empty_like(u)
        for k in range(2):
            at = lambda i, v: np.bincount(i, v, len(u))
            pull = price * PRICE * along[:, k] / length
            grad[:, k] = at(ix[:, 1], by_edge[:, k, 0]) + at(ix[:, 2], by_edge[:, k, 1]) - at(ix[:, 0], by_edge[:, k].sum(1)) + at(rim[:, 1], pull) - at(rim[:, 0], pull)
        cost = np.bincount(fc, err + price * taken, charts) + np.bincount(vc[rim[:, 0]], price * PRICE * length, charts)
        cost[np.unique(fc[flipped])] = np.inf
        return cost, grad, err.sum(), taken.sum() + PRICE * length.sum()

    u, step, m1, m2 = q.copy(), np.full(charts, 0.05), np.zeros_like(q), np.zeros(len(q))
    _, _, err, texels = energy(u, 0.0)
    price = POWER * err / texels
    cost, grad, _, texels = energy(u, price)
    for it in range(1, steps + 1):
        m1, m2 = 0.9 * m1 + 0.1 * grad, 0.99 * m2 + 0.01 * (grad ** 2).sum(1)
        tried = u - step[vc][:, None] * m1 / (np.sqrt(m2)[:, None] + 1e-12)
        cost2, grad2, _, texels = energy(tried, price)
        ok = cost2 < cost * 1.001
        took = ok[vc][:, None]
        u, grad, m1 = np.where(took, tried, u), np.where(took, grad2, grad), np.where(took, m1, 0)
        cost, step = np.where(ok, cost2, cost), np.where(ok, np.minimum(step * 1.05, 0.5), step * 0.5)
        if it % 50 == 0:
            price *= (texels / px ** 2) ** 0.8
            cost, grad, _, texels = energy(u, price)
            step = np.maximum(step, 0.01)
    return u


def lapped(u, ix, fc, res=4):
    # Share of each chart that lies over another part of itself, at res samples a texel; small charts count as 0.
    out = np.zeros(fc.max() + 1)
    for c in range(len(out)):
        t = u[ix[fc == c]]
        t = (t - t.reshape(-1, 2).min(0)) * res
        area = tri_areas(t).sum()
        if area > 60:
            w, h = np.ceil(t.reshape(-1, 2).max(0)).astype(int) + 1
            out[c] = max(0, 1 - (E.face_ids(t, w, h) >= 0).sum() / area)
    return out


def unlapped(u, q, ix, fc, vc):
    # A warped chart that lies over itself goes back toward its plain shape, at the same area, until it does not.
    n = fc.max() + 1
    size = lambda v: np.bincount(fc, tri_areas(v[ix]), n)
    centred = lambda v: v - np.stack([np.bincount(vc, v[:, k], n) / np.bincount(vc, minlength=n) for k in range(2)], 1)[vc]
    plain, u = centred(q) * np.sqrt(size(u) / np.maximum(size(q), 1e-9))[vc][:, None], centred(u)
    for c in range(n):
        m = vc == c
        a, _, b = np.linalg.svd(plain[m].T @ u[m])
        plain[m] = plain[m] @ a @ b
    allowed, out, keep = lapped(plain, ix, fc) + 0.01, u.copy(), np.ones(n)
    first = None
    while (bad := lapped(out, ix, fc) > allowed).any() and keep[bad].max() > 0:
        first = int(bad.sum()) if first is None else first
        keep[bad] = np.where(keep[bad] > 0.3, keep[bad] - 0.2, 0)
        out = plain + keep[vc][:, None] * (u - plain)
    return out, first or 0


# --- nesting ---

CELL = 2   # raster samples a texel


def grown(m):
    o = m.copy()
    o[1:] |= m[:-1]
    o[:-1] |= m[1:]
    p = o.copy()
    p[:, 1:] |= o[:, :-1]
    p[:, :-1] |= o[:, 1:]
    return p


def footprint(t, gap):
    # Samples a chart's triangles touch, edges included so that slivers count, grown by gap.
    t = t * CELL * 2
    w, h = np.ceil(t.reshape(-1, 2).max(0)).astype(int) + 2
    w, h = w + w % 2, h + h % 2
    m = E.face_ids(t, w, h) >= 0
    for k in range(3):
        a, b = t[:, k], t[:, (k + 1) % 3]
        s = np.linspace(0, 1, int(np.ceil(np.linalg.norm(b - a, axis=1).max())) + 2)[:, None, None]
        p = (a + (b - a) * s).reshape(-1, 2).astype(int)
        m[np.clip(p[:, 1], 0, h - 1), np.clip(p[:, 0], 0, w - 1)] = True
    m = np.pad(m.reshape(h // 2, 2, w // 2, 2).any((1, 3)), gap + 1)
    for _ in range(gap):
        m = grown(m)
    return m


def bits(a):
    # A mask as one integer, a bit a sample, which shifts and combines far faster than the array.
    return int.from_bytes(np.packbits(a, bitorder='little').tobytes(), 'little')


def rows_of(row, S, n):
    # row (bits) repeated n times, S bits apart.
    out, have, unit, size = 0, 0, row, 1
    while n:
        if n & 1:
            out |= unit << have * S
            have += size
        n >>= 1
        if n:
            unit |= unit << size * S
            size *= 2
    return out


def runs(m):
    # Each row's unbroken stretches: row, start, length.
    d = np.diff(np.pad(m, ((0, 0), (1, 1))).astype(np.int8), axis=1)
    y, a = np.nonzero(d == 1)
    return y, a, np.nonzero(d == -1)[1] - a


def nest(tri, fc, px, gap, pages=1, angles=16):
    # Largest chart first, each turned and put at the free spot that touches most of what is down. None when one has no room.
    # pages: the map is cut into pages x pages textures that wrap, so a chart stays inside one, as far from its edges as from the map's.
    # The pages lie one under another here, S samples wide.
    S, n = px * CELL // pages, fc.max() + 1
    tall = pages * pages * S
    used, touch = np.zeros((tall, S), bool), np.zeros((tall, S), np.uint8)
    touch[:, [0, -1]] = touch[::S] = touch[S - 1::S] = 1
    size = np.bincount(fc, tri_areas(tri), n)
    span = np.array([np.ptp(tri[fc == c].reshape(-1, 2), axis=0).max() for c in range(n)])
    out = np.zeros_like(tri)
    wide = [0]     # wide[k], bit p: something lies within 2^k samples on from p, along its row
    for c in np.argsort(-(size + span * 2)):
        pts = tri[fc == c].reshape(-1, 2)
        d = pts - pts.mean(0)
        axis = np.linalg.eigh(d.T @ d)[1][:, 1]
        best, turns = None, angles if size[c] > 12 else angles // 2
        for i in range(turns):
            th = 2 * math.pi * i / turns - math.atan2(axis[1], axis[0])
            z = pts @ np.array([[math.cos(th), math.sin(th)], [-math.sin(th), math.cos(th)]])
            z -= z.min(0)
            m = footprint(z.reshape(-1, 3, 2), gap)
            h, w = m.shape
            if max(h, w) > S:
                continue
            hit = 0
            for y, a, L in zip(*(v.tolist() for v in runs(m))):
                k = L.bit_length() - 1
                while len(wide) <= k:
                    wide.append(wide[-1] | wide[-1] >> (1 << len(wide) - 1))
                hit |= wide[k] >> y * S + a
                if L > 1 << k:
                    hit |= wide[k] >> y * S + a + L - (1 << k)
            fits = rows_of(rows_of((1 << S - w + 1) - 1, S, S - h + 1), S * S, pages * pages)
            free = fits & ~hit
            if not free:
                continue
            # Only a spot beside a taken one can touch anything.
            near = ~free & (1 << tall * S) - 1
            near |= near >> 1 | near << 1
            free &= near | near >> S | near << S | (1 << S) - 1 | (1 << S) - 1 << (tall - 1) * S
            b = np.frombuffer(free.to_bytes(tall * S // 8, 'little'), np.uint8)
            at = np.flatnonzero(b)
            r, q = np.nonzero(np.unpackbits(b[at, None], axis=1, bitorder='little'))
            at = at[r] * 8 + q
            ry, rx = np.nonzero(grown(m) & ~m)
            contact, flat = np.zeros(len(at), np.int32), touch.ravel()
            for o in (ry * S + rx).tolist():
                contact += flat[at + o]
            j = contact.argmax()
            share = contact[j] / len(ry)
            if best is None or share > best[0]:
                best = (share, *divmod(int(at[j]), S), z.reshape(-1, 3, 2), (h, w))
        if best is None:
            return None
        _, y, x, z, (h, w) = best
        p = y // S
        out[fc == c] = z + (np.array([x, y - p * S]) + np.array([p % pages, p // pages]) * S + gap + 1) / CELL
        # Laid down without its gap: the next chart brings its own.
        used[y:y + h, x:x + w] |= np.pad(footprint(z, 0), gap)
        touch[y:y + h, x:x + w] |= used[y:y + h, x:x + w]
        wide = [bits(used)]
    return out


def nested(u, ix, fc, px, gap=1, pages=1):
    # At the largest scale that fits, gap samples (half texels) between charts.
    scale = 1.1
    while scale > 0.4:
        out = nest(u[ix] * scale, fc, px, gap, pages)
        if out is not None:
            return out, scale
        scale *= 0.985
    raise RuntimeError('the charts do not fit at any scale')


# --- the texels ---

def stencil(r, uv, px):
    # The four texels bilinear filtering reads at each reference point, and their weights.
    p = np.einsum('nk,nkd->nd', r['bary'], uv[r['f']].astype(np.float32)) - 0.5
    i = np.floor(p).astype(np.int32)
    t = p - i
    x, y = np.clip(i, 0, px - 1).T
    x1, y1 = np.minimum(x + 1, px - 1), np.minimum(y + 1, px - 1)
    tx, ty = t.T
    return np.stack([y * px + x, y * px + x1, y1 * px + x, y1 * px + x1], 1), np.stack([(1 - tx) * (1 - ty), tx * (1 - ty), (1 - tx) * ty, tx * ty], 1)


def solve(r, uv, px, steps=40, hold=0.02):
    # The map whose filtered colour is nearest the reference's (weighted least squares, conjugate gradients), held a little
    # toward each texel's own average; steps 0 is that average. Unread texels take their neighbours' colour, for the mips.
    at, W = stencil(r, uv, px)
    spread = lambda v: np.bincount(at.ravel(), (W * (v * r['weight'])[:, None]).ravel(), px * px)
    share = spread(np.ones(len(W), np.float32))
    read, share = share > 1e-9, np.maximum(share, 1e-9)
    hold *= share[read].mean()
    apply = lambda t: spread((W * t[at]).sum(1)) + hold * t
    out = np.full((px * px, 3), np.nan)
    for c in range(3):
        mean = np.where(read, spread(r['colour'][:, c]) / share, 0)
        t = mean.copy()
        left = spread(r['colour'][:, c]) + hold * mean - apply(t)
        z = left / (share + hold)
        p, rz = z.copy(), left @ z
        for _ in range(steps):
            ap = apply(p)
            a = rz / (p @ ap)
            t += a * p
            left -= a * ap
            z = left / (share + hold)
            rz, last = left @ z, rz
            p = z + rz / last * p
        out[read, c] = np.clip(t[read], 0, 1)
    out = out.reshape(px, px, 3)
    have = read.reshape(px, px)
    while not have.all():
        known = np.where(have[..., None], out, 0)
        turns = [(d, a) for a in (0, 1) for d in (1, -1)]
        count = sum(np.roll(have, d, a).astype(int) for d, a in turns)
        new = ~have & (count > 0)
        out[new] = (sum(np.roll(known, d, a) for d, a in turns)[new] / count[new][:, None])
        have = have | new
    return np.round(out * 255) / 255


def score(r, T, uv, faces=None):
    # As the GPU reads it, filtered in linear light. rms: 8-bit sRGB steps over what is seen. detail: share kept of the colour
    # variation finer than 8 reference texels. half: rms one mip down. faces: of those alone.
    out, weight = {}, r['weight'] if faces is None else r['weight'] * faces[r['f']]
    M = to_linear(T)
    for key in ('rms', 'half'):
        px = len(M)
        at, W = stencil(r, uv * px / len(T), px)
        v = np.clip(to_srgb((W[..., None] * M.reshape(-1, 3)[at]).sum(1)), 0, 1)
        w = weight / weight.sum()
        out[key] = round(255 * float(np.sqrt(((v - r['colour']) ** 2).mean(1) @ w)), 2)
        if key == 'rms':
            img = np.zeros((REF, REF, 3))
            img[r['y'], r['x']] = v
            fine = (img - window_mean(r, 8)(img))[r['y'], r['x']]
            out['detail'] = round(float(np.sqrt((fine ** 2).mean(1) @ w / ((r['fine'] ** 2).mean(1) @ w))), 2)
        M = M.reshape(px // 2, 2, px // 2, 2, 3).mean((1, 3))
    return out


def density(tri, area, faces):
    # Texels a unit of length on `faces`, over the whole mesh's.
    t = tri_areas(tri)
    return math.sqrt(t[faces].sum() / area[faces].sum() / (t.sum() / area.sum()))


def layout(base, r, px, least=None, pages=1):
    # least: (faces, the least density() they may have); their weight rises until they do. pages: as nest().
    uv, ix, fc, vc = E.even_charts(base, px, 1, np.zeros(len(base.data.polygons), bool), max_cost=4.0)
    q = along_grain(r, uv, ix, fc, vc)
    u = warp(r, q, ix, fc, vc, px)
    if least:
        faces, floor = least
        area, r = A.face_areas(base), {**r, 'area': r['area'].copy()}
        for _ in range(16):
            short = floor / density(u[ix], area, faces)
            if short <= 1.01:
                break
            r['area'][faces] *= (short * 1.02) ** (2 * (1 + POWER))
            u = warp(r, q, ix, fc, vc, px)
        else:
            raise RuntimeError(f'no weight gives the faces {floor:.2f} of even density: the last fell {short:.3f}x short')
    u, laps = unlapped(u, q, ix, fc, vc)
    out, scale = nested(u, ix, fc, px, pages=pages)
    return out, {'charts': int(fc.max() + 1), 'fill': round(float(tri_areas(out).sum() / px ** 2), 3), 'scale': round(scale, 3), 'unlapped': laps}


def apply(obj, uv, T, name):
    # The layout (texels) and map on the mesh, as its one material.
    px, me = len(T), obj.data
    while me.uv_layers:
        me.uv_layers.remove(me.uv_layers[0])
    starts = np.empty(len(me.polygons), np.int32)
    me.polygons.foreach_get('loop_start', starts)
    loops = np.empty((len(me.loops), 2), np.float32)
    loops[starts[:, None] + np.arange(3)] = uv / px
    me.uv_layers.new(name='UVMap').data.foreach_set('uv', loops.ravel())
    image = R.new_image(name, px, (0, 0, 0, 1))
    image.pixels.foreach_set(np.dstack([T, np.ones((px, px))]).astype(np.float32).ravel())
    image.pack()
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    node = mat.node_tree.nodes.new('ShaderNodeTexImage')
    node.image = image
    bsdf = R.principled(mat)
    mat.node_tree.links.new(node.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Metallic'].default_value, bsdf.inputs['Roughness'].default_value = 0.0, 1.0
    me.materials.clear()
    me.materials.append(mat)
