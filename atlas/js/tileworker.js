// Unpacks terrain tiles off the main thread: heights, morph targets, normals with ambient occlusion, colour and material maps.
const N = 128, T = 256;
{ const F = self.fetch.bind(self); self.fetch = async (u, o) => { for (let k = 0; ; k++) try { return await F(u, o); } catch (e) { if (k > 3) throw e; await new Promise((r) => setTimeout(r, 250 * 2 ** k)); } }; }
onmessage = async (e) => {
  const { id, url, span, hmin, hstep, fine } = e.data;
  try {
    const r = await fetch(url); if (!r.ok) throw new Error(r.status); const b = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); const dv = new DataView(b.buffer);
    const W = 131, h = new Float32Array(W * W); let p = 0, mn = 1e9, mx = -1e9; for (let j = 0; j < W; j++) { let q = 0; for (let i = 0; i < W; i++, p += 2) { q = (q + dv.getUint16(p, true)) & 65535; const v = q * hstep + hmin; h[j * W + i] = v; if (v < mn) mn = v; if (v > mx) mx = v; } }
    const un = () => { const o = new Uint8Array(T * T * 4); for (let c = 0; c < 4; c++) for (let j = 0; j < T; j++) { let a = 0; for (let i = 0; i < T; i++) { a = (a + b[p++]) & 255; o[(j * T + i) * 4 + c] = a; } } return o; }; const col = un(), mat = un();
    const H = (i, j) => h[(j + 1) * W + i + 1]; const st = span / N;
    // blurred heights for occlusion (two radii)
    const blur = (R) => { const t = new Float32Array(W * W), o = new Float32Array(W * W); for (let j = 0; j < W; j++) { let s = 0; for (let i = -R; i <= R; i++) s += h[j * W + Math.min(W - 1, Math.max(0, i))]; for (let i = 0; i < W; i++) { t[j * W + i] = s / (2 * R + 1); s += h[j * W + Math.min(W - 1, i + R + 1)] - h[j * W + Math.max(0, i - R)]; } } for (let i = 0; i < W; i++) { let s = 0; for (let j = -R; j <= R; j++) s += t[Math.min(W - 1, Math.max(0, j)) * W + i]; for (let j = 0; j < W; j++) { o[j * W + i] = s / (2 * R + 1); s += t[Math.min(W - 1, j + R + 1) * W + i] - t[Math.max(0, j - R) * W + i]; } } return o; }; const b1 = blur(3), b2 = blur(9);
    const nrm = new Uint8Array((N + 1) * (N + 1) * 4); for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const nx = (H(i - 1, j) - H(i + 1, j)) / (2 * st), nz = (H(i, j - 1) - H(i, j + 1)) / (2 * st), l = 1 / Math.hypot(nx, 1, nz), o = (j * (N + 1) + i) * 4, q = (j + 1) * W + i + 1; const ao = 1 + Math.min(0, (h[q] - b1[q]) / (st * 2.2)) * 0.55 + Math.min(0, (h[q] - b2[q]) / (st * 6)) * 0.55; nrm[o] = nx * l * 127.5 + 127.5; nrm[o + 1] = nz * l * 127.5 + 127.5; nrm[o + 2] = Math.max(0.25, Math.min(1, ao)) * 255; nrm[o + 3] = 255; }
    const Q = fine ? N : N / 2, k = N / Q, V = Q + 1; const a = new Float32Array((V * V + V * 4) * 2); const hp = (i, j) => { const oi = i & 1, oj = j & 1; if (!oi && !oj) return H(i * k, j * k); if (oi && !oj) return (H((i - 1) * k, j * k) + H((i + 1) * k, j * k)) / 2; if (!oi) return (H(i * k, (j - 1) * k) + H(i * k, (j + 1) * k)) / 2; return (H((i - 1) * k, (j + 1) * k) + H((i + 1) * k, (j - 1) * k)) / 2; };
    let o = 0; for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) { a[o++] = H(i * k, j * k); a[o++] = hp(i, j); } const edge = [(t) => [t, 0], (t) => [t, Q], (t) => [0, t], (t) => [Q, t]]; for (const f of edge) for (let t = 0; t < V; t++) { const [i, j] = f(t); a[o++] = H(i * k, j * k); a[o++] = hp(i, j); }
    postMessage({ id, h, col, mat, nrm, a, mn, mx }, [h.buffer, col.buffer, mat.buffer, nrm.buffer, a.buffer]);
  } catch (err) { postMessage({ id, err: String(err) }); }
};
