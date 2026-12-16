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


const { templatesFor, langInfo } = require('./lrcodeLang.js');

function parseLrc(lrc) {
    const out = [];
    for (const line of String(lrc || '').split(/\r?\n/)) {
        const stamps = [...line.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
        if (!stamps.length) continue;
        const text = line.replace(/\[[^\]]*\]|<[^>]*>/g, '').trim();
        for (const m of stamps) out.push({ t: Number(m[1]) * 60 + Number(m[2]), text });
    }
    return out.sort((a, b) => a.t - b.t);
}

function sliceLines(lrc, start, end, offset = 0) {
    const all = parseLrc(lrc).map((l) => ({ ...l, t: l.t + offset }));
    const out = [];
    for (let i = 0; i < all.length; i++) {
        const t = all[i].t;
        const next = all[i + 1] ? all[i + 1].t : t + 5;
        if (!all[i].text || next <= start + 0.4 || t >= end - 0.3) continue;
        const from = Math.max(0, t - start);
        const to = Math.min(end, next) - start;
        if (to - from >= 0.3) out.push({ from, to, text: all[i].text });
    }
    return out;
}

const wordsOf = (text) =>
    String(text)
        .normalize('NFC')
        .replace(/[’']/g, '')
        .split(/[^\p{L}\p{M}\p{N}]+/u)
        .filter(Boolean)
        .map((w) => (w.length > 1 && w === w.toUpperCase() ? w.toLowerCase() : w[0].toLowerCase() + w.slice(1)));

const isLatin = (text) => {
    const letters = String(text).match(/\p{L}/gu) || [];
    return !letters.length || letters.filter((c) => /\p{Script=Latin}/u.test(c)).length / letters.length > 0.9;
};

function chunks(words) {
    const out = [];
    let cur = [];
    for (const w of words) {
        if (cur.length && (cur.length >= 4 || cur.join(' ').length + w.length > 18)) {
            out.push(cur);
            cur = [];
        }
        cur.push(w);
    }
    if (cur.length) out.push(cur);
    return out;
}

function buildScript(lines, songTitle, speed = 1, lang = 'ts') {
    const L = langInfo(lang);
    const TEMPLATES = templatesFor(lang);
    const fn = wordsOf(songTitle).slice(0, 3).map((w, i) => (i ? w[0].toUpperCase() + w.slice(1) : w)).join('') || 'lagu';
    const rows = [];
    let depth = 0;
    const push = (toks, from, to, extra = {}) => rows.push({ indent: depth, toks, from, to, ...extra });

    const close = (at) => {
        if (L.block !== 'indent') push([L.block === 'end' ? ['end', 'k'] : ['}', 'x']], at, at);
    };
    const first = lines[0].from;
    const headEnd = first > 0.6 ? Math.min(first - 0.1, 2.2) : 0;
    push(L.header(fn), 0, headEnd);
    depth = 1;

    const counter = {};
    const seed = [...String(songTitle)].reduce((n, c) => (n * 31 + c.codePointAt(0)) % 997, 7);
    const age = [];
    let lineNo = 0;
    const waiting = [];
    for (const line of lines) {
        const parts = chunks(wordsOf(line.text));
        if (!parts.length) continue;
        const total = parts.reduce((s, p) => s + p.join('').length + p.length, 0);
        const sing = Math.max(0.3, ((line.to - line.from) * 0.92) / speed);
        let t = line.from;
        for (const words of parts) {
            const span = (sing * (words.join('').length + words.length)) / total;
            const list = TEMPLATES[words.length];
            const pick = (counter[words.length] = (counter[words.length] ?? seed % list.length) + 1) % list.length;
            let made = list[pick](words);
            for (let k = 1; made.open && depth >= 3 && k < list.length; k++) made = list[(pick + k) % list.length](words);
            const { toks, open, log } = made;
            lineNo++;
            if (lineNo % 11 === 7) waiting.push('WARNING');
            if (lineNo % 17 === 13) waiting.push('ERROR');
            const width = depth * 2 + toks.reduce((n, tok) => n + tok[0].length, 0);
            const marked = toks.find((tok) => tok[1] === 'p');
            const badge = width <= 24 && marked ? waiting.shift() : null;
            push(toks, t, t + span, { log, ...(badge && { badge, word: marked[0] }) });
            t += span;
            if (open) {
                depth++;
                age.push(0);
            }
            for (let i = 0; i < age.length; i++) age[i]++;
            while (age.length && (age[age.length - 1] > 2 || depth > 3)) {
                age.pop();
                depth--;
                close(t);
            }
        }
    }
    const end = rows[rows.length - 1].to;
    while (depth > 0) {
        depth--;
        close(end);
    }
    rows.forEach((r, i) => (r.n = i + 1));
    return { fn, rows, lang };
}

module.exports = { parseLrc, sliceLines, buildScript, wordsOf, isLatin };
