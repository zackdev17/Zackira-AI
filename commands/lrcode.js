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

const path = require('path');
const crypto = require('crypto');
const yt = require('../lib/ytdlp.js');
const { findSong, fmt } = require('../lib/lyricSong.js');
const lock = require('../lib/renderLock.js');
const { buildScript } = require('../lib/lrcodeScript.js');
const { renderVideo } = require('../lib/lrcodeRender.js');
const { estimateTempo } = require('../lib/lrcodeTempo.js');
const { LANGS, findLang } = require('../lib/lrcodeLang.js');
const { THEMES, findTheme } = require('../lib/lrcodeThemes.js');
const { themePreview } = require('../lib/lrcodePreview.js');
const ui = require('../lib/interactive.js');

const MIN_SEC = 5;
const MAX_SEC = Number(process.env.LRCODE_MAX_SEC) || 90;

const THEME_INFO = {
    dark: 'Gelap kebiruan (default)',
    light: 'Putih bersih dan terang',
    dracula: 'Gelap ungu dengan aksen pink',
    cobalt: 'Biru laut dengan aksen kuning',
    monokai: 'Gelap hangat, hijau dan pink',
    nord: 'Abu kebiruan yang kalem',
    solarized: 'Hijau kebiruan gelap, lembut di mata',
    github: 'Terang ala GitHub',
    onedark: 'Gelap klasik ala Atom',
    tokyonight: 'Biru malam dengan ungu neon',
    catppuccin: 'Gelap pastel yang lembut',
    latte: 'Terang pastel yang lembut',
    gruvbox: 'Retro hangat, coklat dan kuning',
    rosepine: 'Gelap dengan nuansa mawar',
    synthwave: 'Neon ungu ala 80-an',
    matrix: 'Hijau hacker di latar hitam',
    ayu: 'Abu biru dengan aksen oranye',
    everforest: 'Hijau hutan yang teduh',
    kanagawa: 'Nuansa lukisan Jepang',
    solarizedlight: 'Krem terang, nyaman di mata',
};

const say = (zack, jid, text) => zack.sendMessage(jid, { text }, { quoted: null });

const toSec = (s) => {
    const p = s.split(':').map(Number);
    if (p.length > 1 && p.slice(1).some((n) => n >= 60)) return NaN;
    return p.reduce((a, n) => a * 60 + n, 0);
};

function parseInput(raw) {
    const [title = '', range = '', ...extra] = String(raw || '').split('|').map((v) => v.trim());
    const isSpeed = (v) => /^\d+([.,]\d+)?\s*x$/i.test(v);
    const speedText = extra.find(isSpeed);
    const langText = extra.find((v) => findLang(v));
    const lang = langText ? findLang(langText) : 'ts';
    const themeText = extra.find((v) => findTheme(v));
    const theme = themeText ? findTheme(themeText) : 'dark';
    const shift = extra.find((v) => v && !isSpeed(v) && !findLang(v) && !findTheme(v)) || '';
    const speed = speedText ? Number(speedText.replace(',', '.').replace(/\s*x$/i, '')) : 1;
    const m = range.match(/^(\d{1,3}(?::\d{1,2}){1,2})\s*(?:-|–|—|s\/d|sampai)\s*(\d{1,3}(?::\d{1,2}){1,2})$/i);
    if (!title || !m) return null;
    const start = toSec(m[1]);
    const end = toSec(m[2]);
    const offset = shift ? Number(shift.replace(',', '.').replace(/\s*(s|detik)$/i, '')) : 0;
    if (![start, end, offset].every(Number.isFinite) || Math.abs(offset) > 60 || speed < 0.5 || speed > 2) return null;
    return { title, start, end, offset, speed, lang, theme, themeChosen: !!themeText };
}

function themeCommand(prefix, { title, start, end, offset, speed, lang }, theme) {
    const tail = [`${fmt(start)}-${fmt(end)}`];
    if (offset) tail.push(`${offset > 0 ? '+' : ''}${offset}`);
    if (speed !== 1) tail.push(`${speed}x`);
    if (lang !== 'ts') tail.push(lang);
    tail.push(theme);
    const head = `${prefix}lrcode `;
    const rest = ` | ${tail.join(' | ')}`;
    return head + title.slice(0, ui.LIMITS.idLen - head.length - rest.length).trim() + rest;
}

async function sendThemePicker(zack, jid, prefix, input) {
    try {
        const themes = Object.entries(THEMES);
        const per = ui.LIMITS.maxCards;
        const pages = Math.ceil(themes.length / per);
        for (let p = 0; p < pages; p++) {
            const cards = await Promise.all(
                themes.slice(p * per, (p + 1) * per).map(async ([id, t]) => ({
                    title: t.name,
                    body: `*${t.name}*\n${THEME_INFO[id] || `Tema ${t.name}`}`,
                    imageUrl: await themePreview(id, input.lang),
                    buttons: [{ type: 'reply', label: '🎨 Pilih tema', value: themeCommand(prefix, input, id) }],
                }))
            );
            await ui.sendCarousel(zack, jid, {
                text: `🎨 Pilih tema untuk *${input.title}* (${fmt(input.start)}-${fmt(input.end)})${pages > 1 ? ` — bagian ${p + 1}/${pages}` : ''}`,
                footer: 'Geser untuk lihat tema lain ➡️',
                cards,
            });
        }
    } catch (e) {
        console.log('[LRCODE] carousel tema gagal:', e.message);
        const lines = Object.entries(THEMES).map(([id, t]) => `• *${t.name}*\n  ${themeCommand(prefix, input, id)}`);
        await say(zack, jid, `🎨 Pilih tema dengan mengirim salah satu perintah ini:\n\n${lines.join('\n')}`);
    }
}

async function make(zack, z, jid, input) {
    const { title, speed, lang, theme } = input;
    await say(zack, jid, `🔎 Mencari lirik *${title}*...`);
    const song = await findSong(input, MIN_SEC);
    if (song.error) return say(zack, jid, song.error);
    const { track, video, lines, start, end } = song;
    await say(zack, jid, song.notice);

    const audio = await yt.download(video.url, 'audio');
    const out = path.join(yt.TMP_DIR, `lrcode-${crypto.randomBytes(6).toString('hex')}.mp4`);
    const tempo = await estimateTempo(audio.path, start, end - start).catch(() => ({ bpm: 100, beatOffset: 0 }));
    try {
        const { fn, rows } = buildScript(lines, track.trackName, speed, lang);
        await renderVideo({
            rows,
            fn,
            lang,
            theme,
            title: track.trackName,
            artist: track.artistName,
            watermark: global.botname || 'ZACKIRA AI',
            audio: audio.path,
            audioStart: start,
            duration: end - start,
            bpm: tempo.bpm,
            beatOffset: tempo.beatOffset,
            out,
        });
        await zack.sendMessage(jid, { video: { url: out }, mimetype: 'video/mp4', caption: `🎵 ${track.trackName} - ${track.artistName} (${fmt(start)}-${fmt(end)})` }, { quoted: z });
    } finally {
        yt.cleanup(audio.path);
        yt.cleanup(out);
    }
}

module.exports = {
    name: 'lrcode',
    aliases: ['lyriccode', 'lirikcode'],
    category: 'media',
    usage: 'lrcode <judul lagu> | 01:00-02:00 | bahasa | tema',
    description: 'Bikin video lirik bergaya ketik kode',
    ownerOnly: false,
    parseInput,
    async execute({ zack, z, jid, raw, prefix }) {
        const input = parseInput(raw);
        if (!input) {
            return say(zack, jid, `*${prefix}lrcode* bikin video lirik bergaya kode\n\nFormat:\n${prefix}lrcode <judul lagu> | <awal>-<akhir>\n\nContoh:\n${prefix}lrcode multo cup of joe | 01:00-02:00\n\nLirik kurang pas? Geser (detik):\n${prefix}lrcode multo | 01:00-02:00 | +1.5\n(+ = lirik lebih lambat, - = lebih cepat)\n\nKecepatan ketik (0.5x-2x):\n${prefix}lrcode multo | 01:00-02:00 | 0.8x\n\nBahasa pemrograman (default ts):\n${prefix}lrcode multo | 01:00-02:00 | python\nPilihan: ${Object.keys(LANGS).join(', ')}\n\nTema editor:\nKalau tema tidak ditulis, bot kirim pilihan bergambar.\nBisa juga langsung: ${prefix}lrcode multo | 01:00-02:00 | dracula\nPilihan: ${Object.keys(THEMES).join(', ')}\n\nDurasi ${MIN_SEC}-${MAX_SEC} detik.`);
        }
        const length = input.end - input.start;
        if (length < MIN_SEC || length > MAX_SEC) return say(zack, jid, `❌ Panjang potongan harus ${MIN_SEC}-${MAX_SEC} detik.`);
        if (!input.themeChosen) return sendThemePicker(zack, jid, prefix, input);
        if (!lock.acquire()) return say(zack, jid, '⏳ Bot masih merender video lain, coba lagi sebentar.');
        try {
            await make(zack, z, jid, input);
        } catch (e) {
            console.log('[LRCODE] error:', e.stack || e.message);
            await say(zack, jid, `❌ Gagal membuat video: ${String(e.message).slice(0, 200)}`);
        } finally {
            lock.release();
        }
    },
};
