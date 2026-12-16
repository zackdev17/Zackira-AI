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

const DIR = path.join(__dirname, '..', 'assets', 'fonts', 'aesthetic');

const FONTS = {
    elegan: { name: 'Elegan', desc: 'Playfair Display miring, klasik mewah', file: 'playfair-display-latin-500-italic', weight: 500, style: 'italic', scale: 1 },
    sambung: { name: 'Sambung', desc: 'Dancing Script, tulisan sambung manis', file: 'dancing-script-latin-700-normal', weight: 700, scale: 1.12 },
    kaligrafi: { name: 'Kaligrafi', desc: 'Great Vibes, halus dan romantis', file: 'great-vibes-latin-400-normal', weight: 400, scale: 1.2 },
    catatan: { name: 'Catatan', desc: 'Caveat, seperti tulisan tangan', file: 'caveat-latin-700-normal', weight: 700, scale: 1.2 },
    poster: { name: 'Poster', desc: 'Bebas Neue, kapital tinggi dan tegas', file: 'bebas-neue-latin-400-normal', weight: 400, scale: 1.25, upper: true },
    modern: { name: 'Modern', desc: 'Poppins, bersih dan mudah dibaca', file: 'poppins-latin-600-normal', weight: 600, scale: 0.88 },
    puitis: { name: 'Puitis', desc: 'Cormorant miring, lembut seperti puisi', file: 'cormorant-garamond-latin-600-italic', weight: 600, style: 'italic', scale: 1.12 },
    retro: { name: 'Retro', desc: 'Pacifico, gaya vintage membulat', file: 'pacifico-latin-400-normal', weight: 400, scale: 0.95 },
    mesinketik: { name: 'Mesin Ketik', desc: 'Special Elite, nuansa surat lama', file: 'special-elite-latin-400-normal', weight: 400, scale: 0.9 },
    pixel: { name: 'Pixel', desc: 'Press Start 2P, gaya game jadul', file: 'press-start-2p-latin-400-normal', weight: 400, scale: 0.56 },
};

const ALIASES = { elegant: 'elegan', script: 'sambung', tulisan: 'catatan', 'mesin ketik': 'mesinketik', 'mesin-ketik': 'mesinketik', typewriter: 'mesinketik', game: 'pixel' };

function findFont(text) {
    const key = String(text || '').trim().toLowerCase();
    const id = ALIASES[key] || key;
    return Object.prototype.hasOwnProperty.call(FONTS, id) ? id : null;
}

const family = (id) => `Aes-${id}`;

module.exports = { FONTS, findFont, family, DIR };
