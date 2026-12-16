/*
 * ZACKIRA AI - Modern WhatsApp Bot
 * (c) 2026 ZACK.
 * LICENCE : NCL
 *
 * Contact : +62 896-0686-0329
 * GitHub  : https://github.com/zackdev17
 *
 * Do not sell, monetize, or re-upload this script to other sites or repositories without explicit permission from ZACK.
 *
 * You may modify or share this script as long as you keep this header intact, do not alter the watermark, and credit ZACK as the original author and developer.
 *
 * Please don't remove or change the watermark.
 */

'use strict';

const path = require('path');
const { createCanvas, GlobalFonts, loadImage } = require('@napi-rs/canvas');
const { FONTS, family, DIR } = require('./aestheticFonts.js');
const { pipeToFfmpeg, forkRender, runWorker } = require('./videoPipe.js');

const OVERSCAN = 1.25;

const RATIOS = {
    '9:16': { w: 576, h: 1024, desc: 'Status / Reels' },
    '4:5': { w: 720, h: 900, desc: 'Feed Instagram' },
    '1:1': { w: 720, h: 720, desc: 'Kotak' },
    '16:9': { w: 1024, h: 576, desc: 'Melebar' },
    asli: { desc: 'Ikut bentuk foto' },
};

function findRatio(text) {
    const key = String(text || '').trim().toLowerCase().replace(/\s+/g, '');
    const id = key === 'original' ? 'asli' : key;
    return Object.prototype.hasOwnProperty.call(RATIOS, id) ? id : null;
}

function sizeOf(ratio, image) {
    const r = RATIOS[ratio] || RATIOS['9:16'];
    if (r.w) return { W: r.w, H: r.h };
    const a = clamp(image.width / image.height, 0.5, 2);
    const even = (v) => Math.round(v / 2) * 2;
    return { W: even(Math.sqrt(576 * 1024 * a)), H: even(Math.sqrt((576 * 1024) / a)) };
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);

let registered = false;
function fonts() {
    if (registered) return;
    for (const [id, f] of Object.entries(FONTS)) GlobalFonts.registerFromPath(path.join(DIR, `${f.file}.woff`), family(id));
    try {
        const d = path.join(path.dirname(require.resolve('dejavu-fonts-ttf/package.json')), 'ttf');
        GlobalFonts.registerFromPath(path.join(d, 'DejaVuSans-Bold.ttf'), 'AesFallback');
    } catch {}
    registered = true;
}

const fontCss = (id, size) => {
    const f = FONTS[id];
    return `${f.style || 'normal'} ${f.weight} ${size}px "${family(id)}", AesFallback, sans-serif`;
};

function cover(g, img, w, h, zoom = 1) {
    const k = Math.max(w / img.width, h / img.height) * zoom;
    g.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k);
}

function buildScene(img, SW, SH) {
    const scene = createCanvas(SW, SH);
    const g = scene.getContext('2d');
    const diff = img.width / img.height / (SW / SH);
    const framed = diff > 1.51 || diff < 0.66;
    if (!framed) {
        const { focus } = analyze(img, SW, SH);
        const k = Math.max(SW / img.width, SH / img.height);
        const w = img.width * k;
        const h = img.height * k;
        g.drawImage(img, clamp(SW / 2 - (focus.x / SW) * w, SW - w, 0), clamp(SH / 2 - (focus.y / SH) * h, SH - h, 0), w, h);
    } else {
        g.filter = 'blur(28px)';
        cover(g, img, SW, SH, 1.15);
        g.filter = 'none';
        g.fillStyle = 'rgba(0,0,0,0.28)';
        g.fillRect(0, 0, SW, SH);
        const k = Math.min(SW / img.width, SH / img.height);
        g.drawImage(img, (SW - img.width * k) / 2, (SH - img.height * k) / 2, img.width * k, img.height * k);
    }
    return { scene, framed };
}

const GW = 72;
const GH = 128;

function analyze(scene, SW, SH) {
    const small = createCanvas(GW, GH);
    const g = small.getContext('2d');
    g.drawImage(scene, 0, 0, GW, GH);
    const px = g.getImageData(0, 0, GW, GH).data;
    const lum = new Float32Array(GW * GH);
    const sat = new Float32Array(GW * GH);
    for (let i = 0; i < GW * GH; i++) {
        const [r, gr, b] = [px[i * 4], px[i * 4 + 1], px[i * 4 + 2]];
        lum[i] = (0.2126 * r + 0.7152 * gr + 0.0722 * b) / 255;
        sat[i] = (Math.max(r, gr, b) - Math.min(r, gr, b)) / 255;
    }
    const energy = new Float32Array(GW * GH);
    let sx = 0;
    let sy = 0;
    let sum = 0;
    for (let y = 0; y < GH; y++) {
        for (let x = 0; x < GW; x++) {
            const i = y * GW + x;
            const dx = lum[y * GW + Math.min(GW - 1, x + 1)] - lum[y * GW + Math.max(0, x - 1)];
            const dy = lum[Math.min(GH - 1, y + 1) * GW + x] - lum[Math.max(0, y - 1) * GW + x];
            energy[i] = Math.min(1, Math.hypot(dx, dy) * 2.2 + sat[i] * 0.25);
            const center = 1 - 0.6 * Math.hypot(x / GW - 0.5, y / GH - 0.45);
            const weight = energy[i] ** 2 * center;
            sx += x * weight;
            sy += y * weight;
            sum += weight;
        }
    }
    const focus = sum > 1e-4 ? { x: ((sx / sum + 0.5) / GW) * SW, y: ((sy / sum + 0.5) / GH) * SH } : { x: SW / 2, y: SH * 0.45 };
    return { energy, lum, focus };
}

function clampCam({ x, y, z }, SW, SH) {
    const hw = SW / z / 2;
    const hh = SH / z / 2;
    return { x: clamp(x, hw, SW - hw), y: clamp(y, hh, SH - hh), z };
}

function planCamera(lines, duration, focus, framed, SW, SH) {
    const amp = framed ? 0.55 : 1;
    const cuts = [0];
    for (const l of lines) if (l.from - cuts[cuts.length - 1] >= 2.5 && duration - l.from >= 1.5) cuts.push(l.from);
    cuts.push(duration);
    const fx = lerp(SW / 2, focus.x, 0.8);
    const fy = lerp(SH / 2, focus.y, 0.8);
    const side = SW * 0.097 * amp;
    const moves = [
        { x: fx, y: fy, z: 1 + 0.14 * amp },
        { x: SW / 2, y: SH / 2, z: 1 + 0.02 * amp },
        { x: fx - side, y: fy, z: 1 + 0.12 * amp },
        { x: fx + side, y: fy - 30 * amp, z: 1 + 0.12 * amp },
        { x: fx, y: fy - 20 * amp, z: 1 + 0.2 * amp },
        { x: SW / 2, y: SH / 2, z: 1 + 0.08 * amp },
    ];
    let prev = clampCam({ x: SW / 2, y: SH / 2, z: 1 + 0.02 * amp }, SW, SH);
    return cuts.slice(0, -1).map((from, i) => {
        const to = clampCam(moves[i % moves.length], SW, SH);
        const shot = { from, to: cuts[i + 1], a: prev, b: to };
        prev = to;
        return shot;
    });
}

const SMOOTH_SEC = 1.6;
const SMOOTH_STEPS = 48;

function pathAt(shots, t) {
    let s = shots[0];
    for (const shot of shots) if (shot.from <= t) s = shot;
    const k = clamp((t - s.from) / Math.max(0.01, s.to - s.from), 0, 1);
    return { x: lerp(s.a.x, s.b.x, k), y: lerp(s.a.y, s.b.y, k), z: lerp(s.a.z, s.b.z, k) };
}

function cameraAt(shots, t) {
    let x = 0;
    let y = 0;
    let z = 0;
    let sum = 0;
    for (let i = 1; i < SMOOTH_STEPS; i++) {
        const o = (i / SMOOTH_STEPS) * 2 - 1;
        const weight = Math.cos((o * Math.PI) / 2) ** 2;
        const p = pathAt(shots, t + o * SMOOTH_SEC);
        x += p.x * weight;
        y += p.y * weight;
        z += p.z * weight;
        sum += weight;
    }
    return { x: x / sum, y: y / sum, z: z / sum };
}

const toScene = (cam, v, x, y) => ({ x: cam.x + (x - v.W / 2) * (OVERSCAN / cam.z), y: cam.y + (y - v.H / 2) * (OVERSCAN / cam.z) });

function measureArea(info, cam, v, rect) {
    let energy = 0;
    let lum = 0;
    const NX = 14;
    const NY = 8;
    for (let j = 0; j < NY; j++) {
        for (let i = 0; i < NX; i++) {
            const p = toScene(cam, v, rect.x + ((i + 0.5) / NX) * rect.w, rect.y + ((j + 0.5) / NY) * rect.h);
            const c = clamp(Math.floor((p.y / v.SH) * GH), 0, GH - 1) * GW + clamp(Math.floor((p.x / v.SW) * GW), 0, GW - 1);
            energy += info.energy[c];
            lum += info.lum[c];
        }
    }
    return { energy: energy / (NX * NY), lum: lum / (NX * NY) };
}

function wrap(g, words, maxW) {
    const out = [[]];
    for (const w of words) {
        const cur = out[out.length - 1];
        if (cur.length && g.measureText([...cur, w].join(' ')).width > maxW) out.push([w]);
        else cur.push(w);
    }
    return out;
}

function layoutText(g, text, fontId, maxW, v) {
    const f = FONTS[fontId];
    const words = (f.upper ? text.toUpperCase() : text).split(/\s+/).filter(Boolean);
    let size = Math.round(60 * f.scale * v.u);
    for (;;) {
        g.font = fontCss(fontId, size);
        const rows = wrap(g, words, maxW);
        const widest = Math.max(...rows.map((r) => g.measureText(r.join(' ')).width));
        if ((rows.length <= 3 && widest <= maxW && rows.length * size * 1.38 <= v.H * 0.55) || size <= 14) {
            return { rows, size, lh: Math.round(size * 1.38), width: Math.min(widest, maxW), words: words.length };
        }
        size -= 2;
    }
}

const SLOTS_Y = [0.18, 0.31, 0.5, 0.69, 0.8];
const slotsX = ({ W, H }) => {
    const side = W > H ? 0.44 : 0.62;
    return [
        { align: 'center', maxW: W * 0.84, cx: W / 2, cost: 0 },
        { align: 'left', maxW: W * side, cx: W * 0.08, cost: 0.025 },
        { align: 'right', maxW: W * side, cx: W * 0.92, cost: 0.025 },
    ];
};

function placeLine(g, info, cam, v, text, fontId, prev) {
    const { W, H, u } = v;
    const focus = {
        x: (info.focus.x - cam.x) * (cam.z / OVERSCAN) + W / 2,
        y: (info.focus.y - cam.y) * (cam.z / OVERSCAN) + H / 2,
    };
    let best = null;
    for (const sx of slotsX(v)) {
        const box = layoutText(g, text, fontId, sx.maxW, v);
        const h = box.rows.length * box.lh;
        for (const [j, fy] of SLOTS_Y.entries()) {
            const top = Math.max(H * 0.107, 96 * u);
            const y = clamp(H * fy - h / 2, top, Math.max(top, H - Math.max(H * 0.127, 74 * u) - h));
            const x = sx.align === 'left' ? sx.cx : sx.align === 'right' ? sx.cx - box.width : sx.cx - box.width / 2;
            const rect = { x: x - 16, y: y - 12, w: box.width + 32, h: h + 24 };
            const area = measureArea(info, cam, v, rect);
            const covers = focus.x > rect.x - 40 && focus.x < rect.x + rect.w + 40 && focus.y > rect.y - 60 && focus.y < rect.y + rect.h + 60;
            const key = `${sx.align}:${j}`;
            const score = area.energy + sx.cost + (covers ? 0.22 : 0) + (prev === key ? 0.03 : 0);
            if (!best || score < best.score) best = { ...box, key, score, align: sx.align, ax: sx.cx, y, rect, lum: area.lum, energy: area.energy };
        }
    }
    return best;
}

function createRenderer({ image, lines, title, artist, watermark, duration, font = 'elegan', speed = 1, ratio = '9:16' }) {
    fonts();
    const fontId = FONTS[font] ? font : 'elegan';
    const { W, H } = sizeOf(ratio, image);
    const SW = Math.round(W * OVERSCAN);
    const SH = Math.round(H * OVERSCAN);
    const u = Math.min(W, H) / 576;
    const view = { W, H, SW, SH, u };
    const { scene, framed } = buildScene(image, SW, SH);
    const info = analyze(scene, SW, SH);
    const shots = planCamera(lines, duration, info.focus, framed, SW, SH);
    const canvas = createCanvas(W, H);
    const g = canvas.getContext('2d');

    let prev = null;
    const placed = lines.map((line) => {
        const cam = cameraAt(shots, (line.from + line.to) / 2);
        const p = placeLine(g, info, cam, view, line.text, fontId, prev);
        prev = p.key;
        const dark = p.lum > 0.64;
        return { ...p, from: line.from, to: line.to, dark };
    });

    function drawLine(line, t) {
        const out = clamp((line.to - t) / 0.25, 0, 1);
        if (t < line.from || out <= 0) return;
        const ink = line.dark ? '#141418' : '#ffffff';
        const glow = line.dark ? '255,255,255' : '0,0,0';

        const { x, y, w, h } = line.rect;
        const strength = clamp(0.22 + line.energy * 1.2, 0.22, 0.55) * out * clamp((t - line.from) / 0.3, 0, 1);
        g.save();
        g.translate(x + w / 2, y + h / 2);
        g.scale(1, clamp(h / w, 0.25, 1.2));
        const grad = g.createRadialGradient(0, 0, 0, 0, 0, w * 0.62);
        grad.addColorStop(0, `rgba(${glow},${strength})`);
        grad.addColorStop(1, `rgba(${glow},0)`);
        g.fillStyle = grad;
        g.fillRect(-w, -w, w * 2, w * 2);
        g.restore();

        g.font = fontCss(fontId, line.size);
        g.textBaseline = 'middle';
        g.textAlign = 'left';
        g.shadowColor = `rgba(${glow},0.75)`;
        g.shadowBlur = 12;
        g.fillStyle = ink;
        const reveal = Math.max(0.3, ((line.to - line.from) * 0.7) / speed);
        const space = g.measureText(' ').width;
        let n = 0;
        line.rows.forEach((row, r) => {
            const width = g.measureText(row.join(' ')).width;
            let cx = line.align === 'left' ? line.ax : line.align === 'right' ? line.ax - width : line.ax - width / 2;
            for (const word of row) {
                const at = line.from + (reveal * n++) / line.words;
                const k = clamp((t - at) / 0.28, 0, 1);
                if (k > 0) {
                    g.globalAlpha = k * out;
                    g.fillText(word, cx, line.y + r * line.lh + line.lh / 2 + (1 - ease(k)) * 16);
                }
                cx += g.measureText(word).width + space;
            }
        });
        g.globalAlpha = 1;
        g.shadowBlur = 0;
    }

    function label(str, y, size, alpha) {
        g.font = `600 ${size}px "${family('modern')}", AesFallback, sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'alphabetic';
        g.shadowColor = 'rgba(0,0,0,0.9)';
        g.shadowBlur = 8;
        g.fillStyle = `rgba(255,255,255,${alpha})`;
        g.fillText(str, W / 2, y);
        g.shadowBlur = 0;
    }

    function frame(t) {
        const cam = cameraAt(shots, t);
        const k = cam.z / OVERSCAN;
        g.save();
        g.imageSmoothingQuality = 'high';
        g.translate(W / 2, H / 2);
        g.scale(k, k);
        g.translate(-cam.x, -cam.y);
        g.drawImage(scene, 0, 0);
        g.restore();

        const radius = Math.hypot(W, H) / 2;
        const v = g.createRadialGradient(W / 2, H / 2, radius * 0.52, W / 2, H / 2, radius * 1.12);
        v.addColorStop(0, 'rgba(0,0,0,0)');
        v.addColorStop(1, 'rgba(0,0,0,0.5)');
        g.fillStyle = v;
        g.fillRect(0, 0, W, H);

        for (const line of placed) drawLine(line, t);

        const name = `${title}${artist ? ` · ${artist}` : ''}`;
        label(name.length > 46 ? `${name.slice(0, 45)}…` : name, 64 * u, 17 * u, 0.8);
        label(watermark || '', H - 36 * u, 16 * u, 0.6);
        return canvas;
    }

    return { frame, placed, shots, framed, focus: info.focus, width: W, height: H };
}

function fontPreview(image, sample) {
    fonts();
    const S = 1080;
    const canvas = createCanvas(S, S);
    const g = canvas.getContext('2d');
    cover(g, image, S, S);
    g.fillStyle = 'rgba(0,0,0,0.6)';
    g.fillRect(0, 0, S, S);
    const ids = Object.keys(FONTS);
    const rows = Math.ceil(ids.length / 2);
    const cw = S / 2;
    const ch = S / rows;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    ids.forEach((id, i) => {
        const cx = (i % 2) * cw + cw / 2;
        const top = Math.floor(i / 2) * ch;
        const f = FONTS[id];
        const text = f.upper ? sample.toUpperCase() : sample;
        let size = Math.round(58 * f.scale);
        g.font = fontCss(id, size);
        while (size > 14 && g.measureText(text).width > cw - 50) g.font = fontCss(id, (size -= 2));
        g.fillStyle = '#ffffff';
        g.fillText(text, cx, top + ch * 0.43);
        g.font = `600 22px "${family('modern')}", AesFallback, sans-serif`;
        g.fillStyle = 'rgba(255,255,255,0.65)';
        g.fillText(f.name, cx, top + ch * 0.8);
        g.fillStyle = 'rgba(255,255,255,0.15)';
        g.fillRect((i % 2) * cw + 30, top + ch - 1, cw - 60, 1);
    });
    return canvas.toBuffer('image/jpeg', 90);
}

function ratioPreview(image, font, sample) {
    const S = 1080;
    const canvas = createCanvas(S, S);
    const g = canvas.getContext('2d');
    g.fillStyle = '#14141a';
    g.fillRect(0, 0, S, S);
    g.textAlign = 'center';
    Object.keys(RATIOS).forEach((ratio, i) => {
        const r = createRenderer({ image, font, ratio, title: ' ', watermark: '', duration: 4, lines: [{ from: 0, to: 4, text: sample }] });
        const cw = S / 3;
        const ch = S / 2;
        const left = (i % 3) * cw + (i >= 3 ? cw / 2 : 0);
        const top = Math.floor(i / 3) * ch;
        const k = Math.min((cw - 30) / r.width, (ch - 90) / r.height);
        const w = r.width * k;
        const h = r.height * k;
        g.drawImage(r.frame(3.5), left + (cw - w) / 2, top + 16 + (ch - 90 - h) / 2, w, h);
        g.font = `600 30px "${family('modern')}", AesFallback, sans-serif`;
        g.fillStyle = '#ffffff';
        g.fillText(ratio === 'asli' ? 'Asli' : ratio, left + cw / 2, top + ch - 30);
    });
    return canvas.toBuffer('image/jpeg', 90);
}

async function encode(job) {
    const image = await loadImage(job.imagePath);
    const { frame, width, height } = createRenderer({ ...job, image });
    await pipeToFfmpeg(frame, { ...job, fps: process.env.LRAESTHETIC_FPS }, width, height);
}

const renderVideo = (job) => forkRender(__filename, '--aesthetic-worker', job);

if (require.main === module) runWorker('--aesthetic-worker', encode);

module.exports = { renderVideo, createRenderer, fontPreview, ratioPreview, RATIOS, findRatio };
