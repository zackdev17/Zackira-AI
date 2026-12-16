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
const crypto = require('crypto');
const { loadImage, createCanvas } = require('@napi-rs/canvas');
const yt = require('../lib/ytdlp.js');
const { renderVideo, fontPreview, ratioPreview, RATIOS, findRatio } = require('../lib/aestheticRender.js');
const { FONTS, findFont } = require('../lib/aestheticFonts.js');
const { findSong, fmt } = require('../lib/lyricSong.js');
const { estimateTempo } = require('../lib/lrcodeTempo.js');
const { getMessageImage } = require('../lib/imgEdit.js');
const lock = require('../lib/renderLock.js');
const ui = require('../lib/interactive.js');
const { parseInput } = require('./lrcode.js');

const MIN_SEC = 5;
const MAX_SEC = Number(process.env.LRCODE_MAX_SEC) || 90;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const SESSION_MS = 10 * 60 * 1000;
const MAX_SESSIONS = 30;
const sessions = new Map();

const say = (zack, jid, text) => zack.sendMessage(jid, { text }, { quoted: null });

function parse(raw) {
    const parts = String(raw || '').split('|').map((v) => v.trim());
    const extras = parts.slice(2);
    const fontText = extras.find((v) => findFont(v));
    const ratioText = extras.find((v) => findRatio(v));
    const rest = parts.filter((v, i) => i < 2 || (!findFont(v) && !findRatio(v)));
    const input = parseInput(rest.join(' | '));
    return input && { ...input, font: fontText ? findFont(fontText) : null, ratio: ratioText ? findRatio(ratioText) : null };
}

async function normalizeImage(buffer) {
    const img = await loadImage(buffer);
    const k = Math.min(1, 1600 / Math.max(img.width, img.height));
    const c = createCanvas(Math.max(1, Math.round(img.width * k)), Math.max(1, Math.round(img.height * k)));
    const g = c.getContext('2d');
    g.fillStyle = '#000';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    return c.toBuffer('image/jpeg', 92);
}

function saveSession(data) {
    const now = Date.now();
    for (const [id, s] of sessions) if (s.expires < now || (s.jid === data.jid && s.sender === data.sender)) sessions.delete(id);
    while (sessions.size >= MAX_SESSIONS) sessions.delete(sessions.keys().next().value);
    const token = crypto.randomBytes(5).toString('hex');
    sessions.set(token, { ...data, expires: now + SESSION_MS });
    return token;
}

async function sendFontPicker(zack, jid, prefix, token, { input, image }) {
    const id = (font) => `${prefix}lraesthetic font ${token} ${font}`;
    const text = `🔤 Pilih font untuk *${input.title}* (${fmt(input.start)}-${fmt(input.end)})\n\nContoh tiap font ada di gambar. Pilihan berlaku 10 menit, boleh coba beberapa font.`;
    try {
        const sample = input.title.split(/\s+/).slice(0, 3).join(' ').slice(0, 18);
        await ui.sendList(zack, jid, {
            text,
            imageUrl: fontPreview(await loadImage(image), sample),
            buttonLabel: '🔤 Pilih font',
            sections: [{ title: 'Font lirik', rows: Object.entries(FONTS).map(([font, f]) => ({ title: f.name, description: f.desc, id: id(font) })) }],
        });
    } catch (e) {
        console.log('[LRAESTHETIC] button list gagal:', e.message);
        await say(zack, jid, `${text}\n\nBalas dengan salah satu:\n${Object.keys(FONTS).map(id).join('\n')}`);
    }
}

const ratioName = (ratio) => (ratio === 'asli' ? 'Asli' : ratio);

async function sendRatioPicker(zack, jid, prefix, token, { input, image }, font) {
    const id = (ratio) => `${prefix}lraesthetic rasio ${token} ${font} ${ratio}`;
    const text = `📐 Font *${FONTS[font].name}* dipilih. Sekarang pilih rasio videonya.\n\n${Object.entries(RATIOS).map(([r, v]) => `• ${ratioName(r)}: ${v.desc}`).join('\n')}`;
    try {
        const sample = input.title.split(/\s+/).slice(0, 3).join(' ').slice(0, 18);
        await ui.sendButtons(zack, jid, {
            text,
            imageUrl: ratioPreview(await loadImage(image), font, sample),
            buttons: Object.keys(RATIOS).map((r) => ({ type: 'reply', label: `📐 ${ratioName(r)}`, value: id(r) })),
        });
    } catch (e) {
        console.log('[LRAESTHETIC] tombol rasio gagal:', e.message);
        await say(zack, jid, `${text}\n\nBalas dengan salah satu:\n${Object.keys(RATIOS).map(id).join('\n')}`);
    }
}

async function make(zack, z, jid, { input, image, font, ratio }) {
    await say(zack, jid, `🔎 Mencari lirik *${input.title}*...`);
    const song = await findSong(input, MIN_SEC);
    if (song.error) return say(zack, jid, song.error);
    const { track, video, lines, start, end } = song;
    await say(zack, jid, `${song.notice}\n🔤 Font: ${FONTS[font].name}\n📐 Rasio: ${ratioName(ratio)}`);

    const id = crypto.randomBytes(6).toString('hex');
    const imagePath = path.join(yt.TMP_DIR, `lraes-${id}.jpg`);
    const out = path.join(yt.TMP_DIR, `lraes-${id}.mp4`);
    let audio;
    try {
        audio = await yt.download(video.url, 'audio');
        fs.writeFileSync(imagePath, image);
        const tempo = await estimateTempo(audio.path, start, end - start).catch(() => ({ bpm: 100, beatOffset: 0 }));
        await renderVideo({
            imagePath,
            lines,
            font,
            ratio,
            speed: input.speed,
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
        if (audio) yt.cleanup(audio.path);
        yt.cleanup(imagePath);
        yt.cleanup(out);
    }
}

async function render(zack, z, jid, job) {
    if (!lock.acquire()) return say(zack, jid, '⏳ Bot masih merender video lain, coba lagi sebentar.');
    try {
        await make(zack, z, jid, job);
    } catch (e) {
        console.log('[LRAESTHETIC] error:', e.stack || e.message);
        await say(zack, jid, `❌ Gagal membuat video: ${String(e.message).slice(0, 200)}`);
    } finally {
        lock.release();
    }
}

const help = (p) =>
    `*${p}lraesthetic* bikin video lirik aesthetic dari gambarmu\n\nKirim gambar dengan caption (atau reply gambar):\n${p}lraesthetic <judul lagu> | <awal>-<akhir>\n\nContoh:\n${p}lraesthetic multo cup of joe | 01:00-01:30\n\nNanti muncul tombol untuk memilih font lalu rasio video. Bisa juga langsung ditulis:\n${p}lraesthetic multo | 01:00-01:30 | sambung | 1:1\nFont: ${Object.keys(FONTS).join(', ')}\nRasio: ${Object.keys(RATIOS).join(', ')}\n\nOpsional: | +1.5 (geser lirik), | 0.8x (kecepatan munculnya kata)\nDurasi ${MIN_SEC}-${MAX_SEC} detik.`;

module.exports = {
    name: 'lraesthetic',
    aliases: ['lyricaesthetic', 'lirikaesthetic'],
    category: 'media',
    usage: 'lraesthetic <judul lagu> | 01:00-01:30 (kirim/reply gambar)',
    description: 'Bikin video lirik aesthetic dari gambar',
    ownerOnly: false,
    async execute({ zack, z, jid, raw, prefix }) {
        const sender = z.sender || jid;
        const pick = String(raw || '').trim().match(/^(font|rasio)\s+([a-f0-9]{10})\s+(\S+)(?:\s+(\S+))?$/i);
        if (pick) {
            const [, step, token] = pick;
            const s = sessions.get(token);
            const font = findFont(pick[3]);
            const ratio = step.toLowerCase() === 'rasio' ? findRatio(pick[4]) : s?.input.ratio;
            if (!s || s.expires < Date.now() || !font || (step.toLowerCase() === 'rasio' && !ratio)) {
                return say(zack, jid, `⌛ Pilihan sudah kedaluwarsa. Kirim ulang gambar dengan *${prefix}lraesthetic*.`);
            }
            if (s.sender !== sender || s.jid !== jid) return say(zack, jid, `Menu ini milik orang lain. Kirim gambarmu sendiri dengan *${prefix}lraesthetic*.`);
            if (!ratio) return sendRatioPicker(zack, jid, prefix, token, s, font);
            return render(zack, z, jid, { ...s, font, ratio });
        }

        const input = parse(raw);
        if (!input) return say(zack, jid, help(prefix));
        const length = input.end - input.start;
        if (length < MIN_SEC || length > MAX_SEC) return say(zack, jid, `❌ Panjang potongan harus ${MIN_SEC}-${MAX_SEC} detik.`);

        let image;
        try {
            const buffer = await getMessageImage(zack, z);
            if (!buffer) return say(zack, jid, `🖼️ Gambarnya belum ada.\n\n${help(prefix)}`);
            if (buffer.length > MAX_IMAGE_BYTES) return say(zack, jid, '❌ Gambar terlalu besar (maks 10MB).');
            image = await normalizeImage(buffer);
        } catch (e) {
            console.log('[LRAESTHETIC] gambar gagal:', e.message);
            return say(zack, jid, '❌ Gambar tidak bisa dibaca. Coba kirim ulang sebagai foto JPG/PNG.');
        }

        const job = { input, image, jid, sender };
        const token = saveSession(job);
        if (input.font && input.ratio) return render(zack, z, jid, { ...job, font: input.font, ratio: input.ratio });
        if (input.font) return sendRatioPicker(zack, jid, prefix, token, job, input.font);
        return sendFontPicker(zack, jid, prefix, token, job);
    },
};
