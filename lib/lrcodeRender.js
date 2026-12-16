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


const fs = require('fs');
const path = require('path');
const { createCanvas, GlobalFonts, loadImage } = require('@napi-rs/canvas');
const { pipeToFfmpeg, forkRender, runWorker } = require('./videoPipe.js');
const { langInfo } = require('./lrcodeLang.js');
const { THEMES, hexToRgb, shade } = require('./lrcodeThemes.js');

const W = 576;
const H = 1024;
const FONT = 'LrcMono';
function colorize(row, SYN, BRACKETS) {
    const out = [];
    let depth = row.indent + (row.toks[0][0] === '}' ? 1 : 0);
    let paren = 0;
    row.toks.forEach(([str, type], n) => {
        const next = row.toks[n + 1]?.[0] || '';
        if (type === 'k') out.push([str, SYN.keyword, type]);
        else if (type === 'f') out.push([str, SYN.func, type]);
        else if (type === 'c') out.push([str, SYN.comment, type]);
        else if (type === 's') out.push([str, SYN.string, type]);
        else if (type === 'p') out.push([str, next.startsWith('(') || next === '++' ? SYN.func : SYN.property, type]);
        else if (type === 'i') out.push([str, paren > 0 && !/^[.=]| [=&]/.test(next) ? SYN.param : SYN.variable, type]);
        else {
            for (const c of str) {
                let color = '=&+-*/!<>|?'.includes(c) ? SYN.operator : SYN.punct;
                if ('({['.includes(c)) {
                    color = BRACKETS[depth++ % 3];
                    if (c === '(') paren++;
                } else if (')}]'.includes(c)) {
                    depth = Math.max(0, depth - 1);
                    color = BRACKETS[depth % 3];
                    if (c === ')') paren--;
                }
                out.push([c, color, type]);
            }
        }
    });
    return out;
}

const EW = 900;
const EH = 940;
const SIDE = 150;
const CODE_X = SIDE + 76;
const CODE_Y = 150;
const CODE_H = 440;
const FS = 24;
const CW = FS * 0.6;
const LH = 42;

function fonts() {
    const dir = path.join(__dirname, '..', 'assets', 'fonts');
    for (const f of fs.readdirSync(dir)) if (/^jetbrains.*\.woff$/.test(f)) GlobalFonts.registerFromPath(path.join(dir, f), FONT);
    try {
        const d = path.join(path.dirname(require.resolve('dejavu-fonts-ttf/package.json')), 'ttf');
        GlobalFonts.registerFromPath(path.join(d, 'DejaVuSansMono-Bold.ttf'), 'LrcFallback');
    } catch {}
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const font = (size, weight = 700) => `${weight} ${size}px ${FONT}, LrcFallback, monospace`;

function rng(seed) {
    let s = seed;
    return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

async function loadLogo(lang) {
    const file = path.join(__dirname, '..', 'assets', 'lang', `${langInfo(lang).icon}.svg`);
    const svg = fs.readFileSync(file, 'utf8').replace(/<svg\b([^>]*)>/, (m, attrs) => `<svg width="256" height="256"${attrs.replace(/\s(width|height)="[^"]*"/g, '')}>`);
    return loadImage(Buffer.from(svg));
}

function createRenderer({ rows, fn, title, artist, watermark, duration, lang = 'ts', logo, bpm = 100, beatOffset = 0, theme = 'dark' }) {
    const T = THEMES[theme] || THEMES.dark;
    const C = { bg: T.bg, panel: T.panel, line: T.line, dim: T.dim, mute: T.mute, gold: T.accent, i: T.text };
    const SYN = T.syn;
    const BRACKETS = T.brackets;
    const KIND = { ok: SYN.string, info: SYN.func, out: C.i, dim: C.mute, ERROR: T.error, WARNING: T.warning };
    const TAGS = { json: SYN.property, md: SYN.func, toml: SYN.param, txt: SYN.punct, yaml: SYN.keyword, xml: SYN.param };
    const accentRgb = hexToRgb(T.accent);
    const accentRgba = (a) => `rgba(${accentRgb},${a})`;
    const L = langInfo(lang);
    fonts();
    const canvas = createCanvas(W, H);
    const g = canvas.getContext('2d');
    const r = rng(20261212);
    const dots = Array.from({ length: 70 }, () => ({ x: r() * W, y: r() * H, s: 1 + r() * r() * 7, v: 4 + r() * 14, a: 0.08 + r() * 0.3, c: r() > 0.4 ? accentRgb : shade(T.accent, 0.55) }));
    const len = rows.map((row) => row.toks.reduce((n, t) => n + [...t[0]].length, 0));
    const slug = `${fn}.${L.ext}`;

    const colored = rows.map((row) => colorize(row, SYN, BRACKETS));

    const feed = [];
    for (const row of rows) {
        if (row.log) feed.push({ at: row.to, text: row.log[0], kind: row.log[1] });
        if (row.badge) {
            const message = row.badge === 'ERROR' ? `'${row.word}' tak terdefinisi` : `'${row.word}' tak pernah dibaca`;
            feed.push({ at: row.to + 0.15, text: `${row.badge} baris ${row.n}: ${message}`, kind: row.badge });
        }
    }
    feed.sort((a, b) => a.at - b.at);
    const count = (kind, t) => feed.filter((e) => e.kind === kind && e.at <= t).length;

    function text(str, x, y, color, size = 16, weight = 700) {
        g.font = font(size, weight);
        g.fillStyle = color;
        g.fillText(str, x, y);
        return g.measureText(str).width;
    }
    const box = (x, y, w, h, color) => {
        g.fillStyle = color;
        g.fillRect(x, y, w, h);
    };

    function icon(x, y, size) {
        if (!logo) return;
        if (lang === 'rust') {
            g.fillStyle = '#e8ecf4';
            g.beginPath();
            g.arc(x + size / 2, y + size / 2, size / 2 + 1, 0, Math.PI * 2);
            g.fill();
        }
        g.drawImage(logo, x, y, size, size);
    }

    function state(t) {
        let cur = 0;
        for (let i = 0; i < rows.length; i++) if (rows[i].from <= t) cur = i;
        const row = rows[cur];
        const p = row.to > row.from ? clamp((t - row.from) / (row.to - row.from), 0, 1) : 1;
        return { cur, chars: Math.floor(p * len[cur] + 1e-6), typing: p < 1 };
    }

    const manifest = {
        ts: ['package.json', 'tsconfig.json'], js: ['package.json'], python: ['requirements.txt'], java: ['pom.xml'],
        kotlin: ['build.gradle.kts'], go: ['go.mod'], rust: ['Cargo.toml'], php: ['composer.json'], ruby: ['Gemfile'],
        c: ['Makefile'], cpp: ['CMakeLists.txt'], csharp: ['app.csproj'], swift: ['Package.swift'], dart: ['pubspec.yaml'], lua: ['init.lua'],
    }[lang];
    const tree = [
        [0, 'src', 'open'],
        [1, 'lyrics', 'open'],
        [2, slug, 'active'],
        [2, `intro.${L.ext}`, 'file'],
        [2, `chorus.${L.ext}`, 'file'],
        [2, `outro.${L.ext}`, 'file'],
        [1, 'utils', 'open'],
        [2, `timing.${L.ext}`, 'file'],
        [2, `typing.${L.ext}`, 'file'],
        [1, 'assets', 'closed'],
        [1, `main.${L.ext}`, 'file'],
        [0, 'tests', 'closed'],
        [0, '.gitignore', 'file'],
        ...manifest.map((name) => [0, name, 'file']),
        [0, 'README.md', 'file'],
    ];

    function explorer() {
        tree.forEach(([level, name, kind], i) => {
            const y = 104 + i * 27;
            const x = 8 + level * 11;
            const folder = kind === 'open' || kind === 'closed';
            if (kind === 'active') box(4, y - 18, SIDE - 8, 25, accentRgba(0.16));
            for (let d = 0; d < level; d++) box(13 + d * 11, y - 20, 1, 27, C.line);
            if (folder) {
                text(kind === 'open' ? '▾' : '▸', x, y, C.mute, 12);
                text(name, x + 13, y, C.mute, 13, 500);
                return;
            }
            const ext = name.split('.').pop();
            if (ext === L.ext) icon(x, y - 11, 12);
            else box(x + 2, y - 9, 8, 8, TAGS[ext] || C.dim);
            const max = Math.floor((SIDE - x - 22) / 7.2);
            const label = name.length > max ? name.slice(0, max - 1) + '…' : name;
            text(label, x + 16, y, kind === 'active' ? C.i : C.mute, 12, kind === 'active' ? 700 : 500);
        });
    }

    function editor(t, st, scroll) {
        const { cur, chars, typing } = st;
        box(0, 0, EW, EH, C.bg);
        box(0, 0, EW, 44, C.panel);
        g.textAlign = 'center';
        text(`${slug} — ${(artist || title).toUpperCase().slice(0, 30)}`, EW / 2, 28, C.mute, 16, 500);
        g.textAlign = 'left';
        box(0, 44, SIDE, EH - 84, C.panel);
        text('PENJELAJAH', 14, 72, C.dim, 12);
        explorer();
        box(SIDE, 44, 220, 3, C.gold);
        icon(SIDE + 14, 59, 24);
        text(`${slug.length > 17 ? slug.slice(0, 16) + '…' : slug} ●`, SIDE + 48, 77, C.i, 17);
        text(`src  ›  lyrics  ›  ${title.length > 36 ? title.slice(0, 35) + '…' : title}`, SIDE + 16, 118, C.mute, 14, 500);

        g.save();
        g.beginPath();
        g.rect(SIDE, CODE_Y - 10, EW - SIDE, CODE_H + 14);
        g.clip();
        let col = 0;
        let cy = 0;
        const from = Math.max(0, Math.floor(scroll / LH) - 1);
        for (let i = from; i <= cur; i++) {
            const row = rows[i];
            const y = CODE_Y + i * LH - scroll;
            const active = i === cur;
            if (row.badge === 'ERROR' && !active) box(SIDE, y, EW - SIDE, LH, 'rgba(200,40,60,0.18)');
            if (active) {
                box(CODE_X - 10, y, EW - CODE_X + 10, LH, accentRgba(0.09));
                box(CODE_X - 10, y, EW - CODE_X + 10, 1.5, accentRgba(0.55));
                box(CODE_X - 10, y + LH - 1.5, EW - CODE_X + 10, 1.5, accentRgba(0.55));
            }
            text(String(row.n).padStart(3, ' '), SIDE + 14, y + 28, active ? C.i : C.dim, 15, 500);
            box(SIDE + 4, y + 6, 3, LH - 12, '#2ea043');
            for (let d = 0; d < row.indent; d++) box(CODE_X + d * CW * 2, y, 1, LH, C.line);
            let x = CODE_X + row.indent * CW * 2;
            let left = active ? chars : len[i];
            for (const [str, color, type] of colored[i]) {
                if (left <= 0) break;
                const part = [...str].slice(0, left).join('');
                left -= [...str].length;
                if (active) {
                    g.shadowColor = color;
                    g.shadowBlur = 10;
                }
                const width = text(part, x, y + 29, color, FS);
                g.shadowBlur = 0;
                if (row.badge && type === 'p' && !active) {
                    g.strokeStyle = row.badge === 'ERROR' ? T.error : T.warning;
                    g.lineWidth = 1.5;
                    g.beginPath();
                    for (let k = 0; k <= width; k += 4) g.lineTo(x + k, y + 35 + (k % 8 ? 3 : 0));
                    g.stroke();
                }
                x += width;
            }
            if (row.badge && !active) {
                const color = row.badge === 'ERROR' ? T.error : T.warning;
                g.strokeStyle = color;
                g.lineWidth = 1;
                g.font = font(13);
                g.strokeRect(x + 18, y + 11, g.measureText(row.badge).width + 18, 21);
                text(row.badge, x + 27, y + 26, color, 13);
            }
            if (active) {
                col = Math.round((x - CODE_X) / CW);
                cy = y + LH / 2;
                if (typing || Math.floor(t * 2) % 2 === 0) {
                    g.shadowColor = C.gold;
                    g.shadowBlur = 14;
                    box(x + 2, y + 7, 3, LH - 14, C.gold);
                    g.shadowBlur = 0;
                }
            }
        }
        g.restore();

        const ty = CODE_Y + CODE_H + 16;
        box(SIDE, ty, EW - SIDE, 1, C.line);
        ['MASALAH', 'KELUARAN', 'TERMINAL', 'KONSOL'].forEach((label, i) => text(label, SIDE + 20 + i * 108, ty + 28, i === 2 ? C.i : C.dim, 13));
        box(SIDE + 236, ty + 38, 70, 2, C.gold);
        const lines = [];
        if (t > 0.3) lines.push({ at: 0.3, text: `➜  ${L.run(slug)}`, kind: 'out' });
        for (const e of feed) if (e.at <= t) lines.push(e);
        if (t > duration - 2) lines.push({ at: duration - 2, text: `✓ selesai - ${count('ERROR', t)} ERROR, ${count('WARNING', t)} WARNING`, kind: 'ok' });
        const ROW = 27;
        const fit = Math.floor((EH - 40 - ty - 50) / ROW);
        const newest = lines[lines.length - 1];
        const enter = newest ? clamp((t - newest.at) / 0.22, 0, 1) : 1;
        g.save();
        g.beginPath();
        g.rect(SIDE, ty + 46, EW - SIDE, EH - 40 - ty - 46);
        g.clip();
        const shown = lines.slice(-(fit + 1));
        const shift = lines.length > fit ? (1 - enter) * ROW : 0;
        const offset = Math.max(0, shown.length - fit);
        shown.forEach((e, i) => {
            const latest = i === shown.length - 1;
            const str = latest ? [...e.text].slice(0, Math.ceil([...e.text].length * enter)).join('') : e.text;
            text(str, SIDE + 20, ty + 68 + (i - offset) * ROW + shift, KIND[e.kind], 17, latest ? 700 : 500);
        });
        g.restore();
        box(0, EH - 40, EW, 40, T.statusBg);
        text(`⊘ ${count('ERROR', t)} ERROR   △ ${count('WARNING', t)} WARNING`, 16, EH - 15, T.statusText, 14);
        text(`Baris ${cur + 1}, Kolom ${col + 1}     UTF-8     ${L.name}`, EW - 390, EH - 15, T.statusText, 14);
        icon(EW - 30, EH - 30, 20);
        return { x: CODE_X + col * CW, y: cy };
    }

    const beatDur = 60 / clamp(bpm, 60, 180);
    const beatPulse = (t) => Math.cos((2 * Math.PI * (t - beatOffset)) / beatDur);

    const RATE = 60;
    const envNum = (name, def, lo, hi) => {
        const v = Number(process.env[name]);
        return Number.isFinite(v) ? clamp(v, lo, hi) : def;
    };
    const ZOOM_MIN = envNum('LRCODE_ZOOM_MIN', 0.86, 0.3, 3);
    const ZOOM_MAX = envNum('LRCODE_ZOOM_MAX', 1.7, ZOOM_MIN, 4);
    const ZOOM_WIDE = envNum('LRCODE_ZOOM_WIDE', 0.61, 0.2, 2);
    const ZOOM_PULSE = envNum('LRCODE_ZOOM_PULSE', 0.012, 0, 0.1);
    function buildPath() {
        const n = Math.ceil(duration * RATE) + 1;
        const keys = ['x', 'y', 'z', 'scroll', 'wide'];
        const raw = Object.fromEntries(keys.map((k) => [k, new Float64Array(n)]));
        const widthOf = (i) => rows[i].indent * CW * 2 + len[i] * CW + (rows[i].badge ? 90 : 0);
        for (let f = 0; f < n; f++) {
            const t = f / RATE;
            const { cur } = state(t);
            const next = rows.find((row) => row.from > t);
            const gap = t - rows[cur].to > 1.2 && (!next || next.from - rows[cur].to > 3);
            const wide = t > duration - 3.5 || gap;
            const width = widthOf(cur);
            const scroll = Math.max(0, (cur + 1) * LH - CODE_H * 0.7);
            raw.scroll[f] = scroll;
            raw.wide[f] = wide ? 1 : 0;
            raw.x[f] = CODE_X + clamp(width * 0.52, 90, 330);
            raw.y[f] = CODE_Y + cur * LH - scroll - 25;
            raw.z[f] = clamp((W * 0.88) / (width + 90), ZOOM_MIN, ZOOM_MAX);
        }
        const causal = (src, tau) => {
            const alpha = 1 - Math.exp(-(1 / RATE) / Math.max(tau, 1e-3));
            const out = new Float64Array(src.length);
            out[0] = src[0];
            for (let f = 1; f < src.length; f++) out[f] = out[f - 1] + alpha * (src[f] - out[f - 1]);
            return out;
        };
        const tau = clamp(beatDur * 0.35, 0.12, 0.4);
        const wide = causal(raw.wide, tau * 0.7);
        const out = { scroll: causal(raw.scroll, 0.2) };
        const x = causal(raw.x, tau);
        const y = causal(raw.y, tau * 0.8);
        const z = causal(raw.z, tau * 1.1);
        out.x = x.map((v, f) => v + (EW / 2 - v) * wide[f]);
        out.y = y.map((v, f) => v + (EH / 2 - v) * wide[f]);
        out.z = z.map((v, f) => v * (ZOOM_WIDE / v) ** wide[f]);
        out.pulse = out.z.map((_, f) => beatPulse(f / RATE));
        return out;
    }
    const track = buildPath();
    const at = (arr, t) => {
        const i = clamp(t * RATE, 0, arr.length - 1);
        const lo = Math.floor(i);
        const hi = Math.min(lo + 1, arr.length - 1);
        return arr[lo] + (arr[hi] - arr[lo]) * (i - lo);
    };

    function frame(t) {
        const st = state(t);
        const wideNow = 1 - clamp((at(track.z, t) - ZOOM_WIDE) / 0.4, 0, 1);
        const pulse = 1 + at(track.pulse, t) * ZOOM_PULSE * (0.3 + wideNow * 0.7);
        const cam = { x: at(track.x, t), y: at(track.y, t), z: at(track.z, t) * pulse, rot: Math.sin(t * 0.23) * 0.045 - 0.015 };
        const scroll = at(track.scroll, t);
        box(0, 0, W, H, '#030408');
        for (const d of dots) {
            const y = (((d.y - d.v * t) % H) + H) % H;
            for (const [k, a] of [[2.6, d.a * 0.18], [1, d.a]]) {
                g.fillStyle = `rgba(${d.c},${a})`;
                g.beginPath();
                g.arc(d.x + Math.sin(t * 0.4 + d.s) * 8, y, (d.s * k) / 2, 0, Math.PI * 2);
                g.fill();
            }
        }

        g.save();
        g.translate(W / 2, H * 0.47);
        g.rotate(cam.rot);
        g.transform(1, 0, Math.sin(t * 0.17) * 0.025, 1, 0, 0);
        g.scale(cam.z, cam.z);
        g.translate(-cam.x, -cam.y);
        editor(t, st, scroll);
        g.restore();

        const v = g.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.68);
        v.addColorStop(0, 'rgba(0,0,0,0)');
        v.addColorStop(1, 'rgba(0,0,0,0.75)');
        box(0, 0, W, H, v);
        g.textAlign = 'center';
        g.font = font(18, 500);
        const wm = g.measureText(watermark).width + 28;
        box((W - wm) / 2, H - 50, wm, 28, 'rgba(3,4,8,0.75)');
        text(watermark, W / 2, H - 30, 'rgba(160,165,180,0.6)', 18, 500);
        g.textAlign = 'left';
        return canvas;
    }

    return { frame };
}

async function encode(job) {
    const { frame } = createRenderer({ ...job, logo: await loadLogo(job.lang || 'ts') });
    await pipeToFfmpeg(frame, job, W, H);
}

const renderVideo = (job) => forkRender(__filename, '--lrcode-worker', job);

if (require.main === module) runWorker('--lrcode-worker', encode);

module.exports = { renderVideo, createRenderer, loadLogo };
