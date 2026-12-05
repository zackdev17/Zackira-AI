/*
 * ZACKIRA AI - WhatsApp bot with AI, made by ZACK
 * (c) 2026 ZACK. Free and open source.
 *
 * Don't sell this script or re-upload it without my permission.
 * If you modify or share it, keep this header and credit me as the original author.
 * Please don't remove or change the watermark.
 */

/*
 * Stiker biasa (tanpa audio) dan kebalikannya, dipakai bersama oleh command
 * .sticker / .tomedia, tool AI (create_sticker, sticker_to_media), dan hook di botCore.
 *
 *   mode 'sticker' : foto / video           -> stiker
 *   mode 'media'   : stiker diam / animasi  -> foto / video (tanpa suara)
 *
 * Alurnya sama dengan stiker bersuara: bahan dicari dari pesan ini, pesan yang di-reply,
 * lalu media terbaru user di chat ini. Kalau belum ada, sesi dibuka dan media berikutnya
 * otomatis diproses.
 */

const { randomBytes } = require('crypto');
const { execFile } = require('child_process');
const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const { normalizeMessageContent, getContentType } = require('@whiskeysockets/baileys');
const as = require('./audioSticker.js');
const audioAuto = require('./audioStickerAuto.js');
const { current, getVar } = require('./botContext.js');

const SESSION_SEC = Math.max(15, parseInt(process.env.STICKER_SESSION_SEC) || 60);
const RECENT_SEC = Math.max(30, parseInt(process.env.STICKER_RECENT_SEC) || 180);
const VIDEO_MAX_SEC = 10; // durasi video yang dijadikan stiker
const MIN_VIDEO_MS = 3000; // stiker animasi pendek diulang sampai kira-kira segini
const MAX_FRAMES = 600;
const MAX_SIDE = 1024;
const MAX_SESSIONS = 50;
const MAX_RECENT = 300;

const sessions = new Map(); // key -> { mode, pack, author, prefix, timer }
const recent = new Map(); // key -> { source?: { media, at }, sticker?: { media, at } }
const busy = new Set();

const clip = (s, n) => String(s || '').slice(0, n);
const say = (zack, jid, text) => zack.sendMessage(jid, { text }, { quoted: null });
const react = (zack, jid, z, emoji) => zack.sendMessage(jid, { react: { text: emoji, key: z.key } }).catch(() => {});

// Jenis bahan yang diterima tiap mode, sekaligus nama slot media terbaru
const slotOf = (mode) => (mode === 'media' ? 'sticker' : 'source');
const fits = (mode, m) => !!m && (mode === 'media' ? m.kind === 'sticker' : m.kind === 'image' || m.kind === 'video');

// Stiker bersuara dibungkus audioStickerMessage; ambil isi stikernya.
function unwrap(message) {
    const c = normalizeMessageContent(message);
    return c?.audioStickerMessage?.message || c;
}

function getSources(zack, z) {
    const content = unwrap(z.message);
    const own = as.mediaOf(zack, { key: z.key, message: content });
    const type = content ? getContentType(content) : null;
    const info = type ? content[type]?.contextInfo : null;
    const quoted = info?.quotedMessage
        ? as.mediaOf(zack, {
              key: { remoteJid: z.key.remoteJid, id: info.stanzaId, participant: info.participant },
              message: unwrap(info.quotedMessage),
          })
        : null;
    return { own, quoted };
}

// ---------------------------------------------------------------- konversi

function ffmpeg(args) {
    return new Promise((resolve, reject) => {
        execFile('ffmpeg', ['-hide_banner', '-y', ...args], { maxBuffer: 32 * 1024 * 1024, timeout: 90000 }, (err, _o, stderr) => {
            if (!err) return resolve();
            if (err.code === 'ENOENT') return reject(new as.StickerError('ffmpeg belum terpasang di server ini.'));
            if (err.killed) return reject(new as.StickerError('Proses konversi terlalu lama.'));
            console.log('[STIKER] ffmpeg gagal:', String(stderr).trim().split('\n').slice(-3).join(' | '));
            reject(new as.StickerError('Gagal memproses media.'));
        });
    });
}

function canvasSize(w, h) {
    const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
    const even = (n) => Math.max(2, Math.round((n * scale) / 2) * 2);
    return { width: even(w), height: even(h), scale };
}

/*
 * Stiker webp -> { type: 'image' | 'video', buffer }.
 * ffmpeg umumnya tidak bisa membaca webp animasi, jadi frame-nya dibongkar dengan
 * node-webpmux, disusun di canvas, baru dijadikan mp4. Latar transparan jadi putih.
 */
async function stickerToMedia(buffer) {
    const webp = require('node-webpmux');
    const { createCanvas, loadImage } = require('@napi-rs/canvas');

    const img = new webp.Image();
    try {
        await img.load(buffer);
    } catch {
        throw new as.StickerError('Stiker itu tidak bisa dibaca (stiker Lottie belum didukung).');
    }

    if (!img.hasAnim) {
        const pic = await loadImage(buffer);
        const { width, height } = canvasSize(pic.width, pic.height);
        const canvas = createCanvas(width, height);
        const g = canvas.getContext('2d');
        g.fillStyle = '#fff';
        g.fillRect(0, 0, width, height);
        g.drawImage(pic, 0, 0, width, height);
        return { type: 'image', buffer: await canvas.encode('jpeg', 92) };
    }

    const frames = img.frames.slice(0, MAX_FRAMES);
    const { width, height, scale } = canvasSize(img.width, img.height);
    // layer menyimpan transparansi antar frame, out adalah hasil di atas latar putih
    const layer = createCanvas(width, height);
    const lg = layer.getContext('2d');
    const out = createCanvas(width, height);
    const og = out.getContext('2d');

    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tomedia_'));
    try {
        await img.initLib();
        const list = [];
        let totalMs = 0;
        for (let i = 0; i < frames.length; i++) {
            const f = frames[i];
            const [one] = await img.demux({ buffers: true, frame: i });
            const pic = await loadImage(one);
            const rect = [f.x * scale, f.y * scale, f.width * scale, f.height * scale];
            // blend false = frame menimpa area lama, bukan ditumpuk
            if (!f.blend) lg.clearRect(...rect);
            lg.drawImage(pic, ...rect);

            og.fillStyle = '#fff';
            og.fillRect(0, 0, width, height);
            og.drawImage(layer, 0, 0);
            const name = `f${i}.png`;
            await fs.writeFile(path.join(dir, name), await out.encode('png'));
            const ms = f.delay > 10 ? f.delay : 100;
            totalMs += ms;
            list.push({ name, ms });

            // dispose true = area frame dikosongkan sebelum frame berikutnya
            if (f.dispose) lg.clearRect(...rect);
            if (totalMs >= as.MAX_SEC * 1000) break;
        }

        const loops = Math.max(1, Math.ceil(MIN_VIDEO_MS / totalMs));
        const lines = [];
        for (let n = 0; n < loops; n++) for (const f of list) lines.push(`file '${f.name}'`, `duration ${(f.ms / 1000).toFixed(3)}`);
        const listFile = path.join(dir, 'list.txt');
        const outFile = path.join(dir, 'out.mp4');
        await fs.writeFile(listFile, lines.join('\n'));
        await ffmpeg([
            '-f', 'concat', '-safe', '0', '-i', listFile,
            '-vf', 'fps=30,format=yuv420p',
            '-t', ((totalMs * loops) / 1000).toFixed(3),
            '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23',
            '-movflags', '+faststart', '-an', outFile,
        ]);
        return { type: 'video', buffer: await fs.readFile(outFile) };
    } finally {
        await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
    }
}

// Konversi berat dibatasi satu per satu supaya hosting kecil tidak kehabisan memori
let queue = Promise.resolve();
const serial = (fn) => {
    const p = queue.then(fn);
    queue = p.catch(() => {});
    return p;
};

async function convert(zack, jid, mode, media, { pack, author }) {
    as.checkSize(media);
    const buffer = await media.download();
    if (mode === 'media') {
        const r = await serial(() => stickerToMedia(buffer));
        const content = r.type === 'video' ? { video: r.buffer, mimetype: 'video/mp4' } : { image: r.buffer };
        await zack.sendMessage(jid, content, { quoted: null });
        return r.type;
    }
    const sticker = await as.toSticker(buffer, media.kind, pack, author, { maxSec: VIDEO_MAX_SEC, emoji: '✨' });
    if (sticker.length > 1024 * 1024) throw new as.StickerError('Hasil stikernya terlalu besar. Coba video yang lebih pendek.');
    await zack.sendMessage(jid, { sticker, isAnimated: media.kind === 'video' }, { quoted: null });
    return 'sticker';
}

// ---------------------------------------------------------------- media terbaru & sesi

const keyOf = (jid, sender) => `${current().id}:${jid}:${sender}`;

function remember(key, media) {
    if (!media || media.kind === 'audio') return;
    const e = recent.get(key) || {};
    e[media.kind === 'sticker' ? 'sticker' : 'source'] = { media, at: Date.now() };
    recent.delete(key);
    recent.set(key, e);
    while (recent.size > MAX_RECENT) recent.delete(recent.keys().next().value);
}

function recentOf(key, mode) {
    const r = recent.get(key)?.[slotOf(mode)];
    return r && Date.now() - r.at <= RECENT_SEC * 1000 ? r.media : null;
}

function forget(key, mode) {
    const e = recent.get(key);
    if (e) delete e[slotOf(mode)];
}

function clearSession(key) {
    const s = sessions.get(key);
    if (s) clearTimeout(s.timer);
    sessions.delete(key);
}

function openSession(zack, jid, key, data) {
    clearSession(key);
    audioAuto.cancel(key); // satu sesi saja per user, supaya media tidak diperebutkan
    if (sessions.size >= MAX_SESSIONS) clearSession(sessions.keys().next().value);
    const s = { ...data, prefix: getVar('prefix') };
    s.timer = setTimeout(() => {
        if (sessions.get(key) !== s) return;
        sessions.delete(key);
        say(zack, jid, `Sesi ${s.prefix}${s.mode === 'media' ? 'tomedia' : 'sticker'} berakhir. Ulangi kalau masih mau.`).catch(() => {});
    }, SESSION_SEC * 1000);
    if (s.timer.unref) s.timer.unref();
    sessions.set(key, s);
}

const hasSession = (key, mode) => sessions.has(key) && (!mode || sessions.get(key).mode === mode);

function cancel(key, mode) {
    if (!hasSession(key, mode)) return false;
    clearSession(key);
    return true;
}

// ---------------------------------------------------------------- alur utama

/*
 * Hasil: { status: 'sent', type } | { status: 'waiting' } | { status: 'busy' }.
 * Error yang aman ditampilkan dilempar sebagai as.StickerError.
 */
async function run(zack, z, { jid, sender, mode, pack, author }) {
    const key = keyOf(jid, sender);
    if (busy.has(key)) return { status: 'busy' };
    busy.add(key);
    try {
        const session = hasSession(key, mode) ? sessions.get(key) : null;
        const names = {
            pack: clip(pack || session?.pack || getVar('botname'), 60),
            author: clip(author || session?.author || getVar('author'), 60),
        };
        const { own, quoted } = getSources(zack, z);
        const media = [own, quoted].find((m) => fits(mode, m)) || recentOf(key, mode);

        if (!media) {
            openSession(zack, jid, key, { mode, ...names });
            return { status: 'waiting' };
        }

        await react(zack, jid, z, '⏳');
        const type = await convert(zack, jid, mode, media, names);
        clearSession(key);
        forget(key, mode);
        await react(zack, jid, z, '✅');
        return { status: 'sent', type };
    } finally {
        busy.delete(key);
    }
}

// Dipanggil botCore untuk setiap pesan masuk. true = pesan sudah diurus di sini.
async function onIncoming(zack, z, { jid, sender, body }) {
    const { own } = getSources(zack, z);
    if (!own) return false;

    const key = keyOf(jid, sender);
    remember(key, own);

    // Sesi stiker bersuara yang dibuka belakangan menang
    if (audioAuto.hasSession(key)) {
        clearSession(key);
        return false;
    }
    if (String(body || '').trim().startsWith(getVar('prefix'))) return false;

    const session = sessions.get(key);
    if (!session || busy.has(key) || !fits(session.mode, own)) return false;

    try {
        const r = await run(zack, z, { jid, sender, mode: session.mode });
        return r.status === 'sent';
    } catch (e) {
        if (!(e instanceof as.StickerError)) console.log('[STIKER] hook error:', e.stack || e.message);
        await say(zack, jid, `❌ ${e instanceof as.StickerError ? e.message : 'Gagal memproses media. Coba lagi sebentar.'}`);
        return true;
    }
}

// ---------------------------------------------------------------- tool AI

async function runFromAi({ zack, z, jid }, mode, args = {}) {
    const sender = z.sender || z.key.participant || z.key.remoteJid;
    const hint = 'Jangan ulangi tool ini. Sampaikan singkat ke user.';
    const wanted = mode === 'media' ? 'stiker' : 'foto atau video';
    try {
        const r = await run(zack, z, { jid, sender, mode, pack: args.pack, author: args.author });
        if (r.status === 'sent') return { ok: true, sent: r.type, note: 'Hasilnya sudah terkirim. Balas singkat saja (maks 1 kalimat).' };
        if (r.status === 'busy') return { ok: false, error: 'Permintaan sebelumnya masih diproses.', hint };
        return {
            ok: true,
            waiting: wanted,
            note: `Belum ada bahannya. Minta user kirim ${wanted} dalam ${SESSION_SEC} detik, tanpa caption dan tanpa command; nanti otomatis diproses. Jangan minta URL.`,
        };
    } catch (e) {
        if (e instanceof as.StickerError) return { ok: false, error: e.message, hint };
        console.log('[STIKER] tool error:', e.stack || e.message);
        return { ok: false, error: 'Gagal memproses media.', hint };
    }
}

module.exports = {
    SESSION_SEC,
    VIDEO_MAX_SEC,
    keyOf,
    run,
    onIncoming,
    runFromAi,
    stickerToMedia,
    hasSession,
    cancel,
    // untuk pengujian
    _state: { sessions, recent, busy },
};
