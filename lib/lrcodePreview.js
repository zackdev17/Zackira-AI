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

const { createCanvas } = require('@napi-rs/canvas');
const { createRenderer, loadLogo } = require('./lrcodeRender.js');
const { buildScript } = require('./lrcodeScript.js');

const SIZE = 576;
const CROP_Y = 193;
const DURATION = 16;
const SAMPLE = [
    { from: 0.8, to: 3, text: 'contoh tampilan tema' },
    { from: 3, to: 5.5, text: 'lirik diketik jadi kode' },
    { from: 5.5, to: 8, text: 'baris demi baris' },
    { from: 8, to: 10.5, text: 'mengikuti irama lagu' },
    { from: 10.5, to: 13, text: 'pilih warna favoritmu' },
];

const cache = new Map();

async function draw(theme, lang) {
    const { fn, rows } = buildScript(SAMPLE, 'Contoh Lagu', 1, lang);
    const { frame } = createRenderer({
        rows,
        fn,
        lang,
        theme,
        title: 'Contoh Lagu',
        artist: 'Pratinjau',
        watermark: '',
        duration: DURATION,
        logo: await loadLogo(lang),
    });
    const full = frame(DURATION - 0.5);
    const out = createCanvas(SIZE, SIZE);
    out.getContext('2d').drawImage(full, 0, CROP_Y, SIZE, SIZE, 0, 0, SIZE, SIZE);
    return out.toBuffer('image/jpeg', 92);
}

function themePreview(theme, lang = 'ts') {
    const key = `${theme}:${lang}`;
    if (!cache.has(key)) {
        const job = draw(theme, lang);
        job.catch(() => cache.delete(key));
        cache.set(key, job);
    }
    return cache.get(key);
}

module.exports = { themePreview };
