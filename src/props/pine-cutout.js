// The pine's LOD2 card: its silhouette as 40 triangles, in the far card's own frame (u across the card, v = 0 at its top).
//
// FITTED OFFLINE by tmp/pine-cutout.mjs from the baked pine card's alpha, and the triangles follow that alpha closely enough (1.2% of the silhouette's area added, 1.9% lost) that the tier draws with no alpha test. A changed pine silhouette or card frame makes this a picture of another tree: `card` is the frame it was fitted in, and tree-bank.js throws when the bank's own card no longer matches it. Refit and paste the `tris: 40, mode: 'free'` entry.
//
// NOT symmetric about u = 0.5, so the spin's per-instance mirror has to move the geometry with the picture (material.js `billboardMirror`).
export const PINE_CUTOUT = {
  card: { width: 6.9722, height: 11.66, sink: 0 },
  uv: [
    0.5332, 0.1641, 0.5088, 0.207, 0.6328, 0.2676, 0.5752, 0.2949, 0.5781, 0.3731, 0.7188, 0.4727,
    0.6279, 0.4688, 0.668, 0.5205, 0.7959, 0.5859, 0.6309, 0.5977, 0.7539, 0.6934, 0.7422, 0.707,
    0.8809, 0.7754, 0.7471, 0.7793, 0.6436, 0.7383, 0.6152, 0.7451, 0.5107, 0.6943, 0.5322, 0.9678,
    0.5518, 0.999, 0.4346, 1, 0.4658, 0.9316, 0.4609, 0.7295, 0.4395, 0.7481, 0.1406, 0.6973,
    0.2168, 0.668, 0.1504, 0.6475, 0.2842, 0.5898, 0.3164, 0.5293, 0.2178, 0.5195, 0.3359, 0.4492,
    0.3037, 0.4365, 0.3926, 0.3457, 0.3174, 0.375, 0.2568, 0.3604, 0.3691, 0.3027, 0.3125, 0.2969,
    0.3955, 0.2363, 0.416, 0.1729, 0.3418, 0.1973, 0.4297, 0.1211, 0.4092, 0.1035, 0.4609, 0.0547,
  ],
  index: [
    41, 1, 0, 1, 3, 2, 1, 4, 3, 4, 6, 5, 7, 9, 8, 6, 9, 7, 4, 9, 6, 1, 9, 4,
    41, 9, 1, 9, 11, 10, 11, 13, 12, 9, 13, 11, 9, 14, 13, 41, 14, 9, 41, 15, 14, 41, 16, 15,
    17, 19, 18, 17, 20, 19, 16, 20, 17, 41, 20, 16, 41, 21, 20, 41, 22, 21, 22, 24, 23, 24, 26, 25,
    22, 26, 24, 22, 27, 26, 27, 29, 28, 22, 29, 27, 29, 31, 30, 22, 31, 29, 41, 31, 22, 31, 33, 32,
    31, 34, 33, 34, 36, 35, 31, 36, 34, 41, 36, 31, 41, 37, 36, 37, 39, 38, 41, 39, 37, 39, 41, 40,
  ],
}
