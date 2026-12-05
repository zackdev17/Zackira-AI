/*
 * ZACKIRA AI - WhatsApp bot with AI, made by ZACK
 * (c) 2026 ZACK. Free and open source.
 *
 * Don't sell this script or re-upload it without my permission.
 * If you modify or share it, keep this header and credit me as the original author.
 * Please don't remove or change the watermark.
 */

/*
 * Mesin stiker beraudio (audio ditanam di dalam stiker).
 * Diadaptasi dari plugin saudio bot lain ke struktur bot ini.
 *
 * Butuh: ffmpeg (dengan libwebp dan libopus) dan paket node-webpmux.
 * Keduanya dicek saat command dipakai, bukan saat bot start, jadi kalau belum
 * ada, bot tetap jalan dan pengguna dapat pesan yang jelas.
 */

const { randomBytes } = require('crypto');
const { execFile } = require('child_process');
const fs = require('fs/promises');
const path = require('path');
const os = require('os');
const pino = require('pino');
const { proto, prepareWAMessageMedia, downloadMediaMessage, normalizeMessageContent, getContentType } = require('@whiskeysockets/baileys');

const MAX_SEC = 25; // maksimal durasi audio / video
const MAX_INPUT_MB = 20; // maksimal ukuran file yang diunduh
const MAX_WEBP_BYTES = 880 * 1024;
const FF_TIMEOUT = 90000;
const MAX_JOBS = 2; // ffmpeg yang boleh jalan bersamaan (jaga hosting kecil)

const silent = pino({ level: 'silent' });

// Pesan error yang aman ditampilkan ke pengguna
class StickerError extends Error {
    constructor(message) {
        super(message);
        this.name = 'StickerError';
    }
}

// Media tidak punya suara
class NoAudioError extends StickerError {
    constructor(message = 'Media itu tidak punya suara.') {
        super(message);
        this.name = 'NoAudioError';
    }
}

let downloader = downloadMediaMessage;
function _setDownloader(fn) {
    downloader = fn || downloadMediaMessage;
}

// ---------------------------------------------------------------- ambil media

const KINDS = { stickerMessage: 'sticker', imageMessage: 'image', videoMessage: 'video', audioMessage: 'audio' };

const toNum = (v) => (typeof v === 'number' ? v : v && typeof v.toNumber === 'function' ? v.toNumber() : Number(v) || 0);

function pick(content, download) {
    if (!content) return null;
    for (const [type, kind] of Object.entries(KINDS)) {
        const body = content[type];
        if (body) {
            return {
                kind,
                seconds: toNum(body.seconds),
                animated: Boolean(body.isAnimated),
                size: toNum(body.fileLength),
                mimetype: String(body.mimetype || ''),
                download,
            };
        }
    }
    return null;
}

const dlOf = (zack) => (m) => downloader(m, 'buffer', {}, { logger: silent, reuploadRequest: zack.updateMediaMessage });

// Media dari satu pesan utuh ({ key, message }), mis. pesan yang disimpan untuk dipakai belakangan.
function mediaOf(zack, msg) {
    if (!msg || !msg.message) return null;
    return pick(normalizeMessageContent(msg.message), () => dlOf(zack)(msg));
}

// Media di pesan itu sendiri (own) dan di pesan yang di-reply (quoted), masing-masing bisa null.
function getMedias(zack, z) {
    const dl = dlOf(zack);
    const content = normalizeMessageContent(z.message);
    const own = pick(content, () => dl(z));
    const type = content ? getContentType(content) : null;
    const info = type ? content[type]?.contextInfo : null;
    const quoted = info?.quotedMessage
        ? pick(normalizeMessageContent(info.quotedMessage), () =>
              dl({ key: { remoteJid: z.key.remoteJid, id: info.stanzaId, participant: info.participant }, message: info.quotedMessage })
          )
        : null;
    return { own, quoted };
}

// Media di pesan itu sendiri, kalau tidak ada ambil dari pesan yang di-reply.
function getMedia(zack, z) {
    const { own, quoted } = getMedias(zack, z);
    return own || quoted;
}

function checkSize(media) {
    if (media.size > MAX_INPUT_MB * 1024 * 1024) {
        throw new StickerError(`File terlalu besar (${(media.size / 1048576).toFixed(1)} MB). Maksimal ${MAX_INPUT_MB} MB.`);
    }
}

// Ekstensi file sementara untuk audio, ditebak dari mimetype
function audioExt(mimetype) {
    if (/mpeg|mp3/i.test(mimetype)) return 'mp3';
    if (/mp4|aac|m4a/i.test(mimetype)) return 'm4a';
    if (/wav/i.test(mimetype)) return 'wav';
    return 'ogg';
}

// ---------------------------------------------------------------- ffmpeg

let active = 0;
const waiting = [];
async function slot(fn) {
    if (active >= MAX_JOBS) await new Promise((resolve) => waiting.push(resolve));
    active++;
    try {
        return await fn();
    } finally {
        active--;
        const next = waiting.shift();
        if (next) next();
    }
}

function execFF(args) {
    return new Promise((resolve, reject) => {
        execFile('ffmpeg', args, { maxBuffer: 32 * 1024 * 1024, timeout: FF_TIMEOUT }, (err, _stdout, stderr) => {
            if (err) {
                err.stderr = String(stderr || '');
                return reject(err);
            }
            resolve({ stderr: String(stderr || '') });
        });
    });
}

function ffError(err) {
    const se = String(err.stderr || '');
    if (err.code === 'ENOENT') return new StickerError('ffmpeg belum terpasang di server ini. Pasang dulu (misalnya: apt install ffmpeg), lalu coba lagi.');
    if (err.killed || err.signal === 'SIGTERM') return new StickerError('Proses konversi terlalu lama. Coba file yang lebih pendek.');
    if (/Unknown encoder 'libwebp/i.test(se)) return new StickerError('ffmpeg di server ini tidak punya encoder libwebp, jadi stiker tidak bisa dibuat.');
    if (/Unknown encoder 'libopus/i.test(se)) return new StickerError('ffmpeg di server ini tidak punya encoder libopus, jadi audio tidak bisa diproses.');
    if (/matches no streams|does not contain any stream|Output file #0 does not contain/i.test(se)) return new NoAudioError();
    console.log('[SAUDIO] ffmpeg gagal:', se.trim().split('\n').slice(-3).join(' | '));
    return new StickerError('Gagal memproses media. Pastikan file-nya valid (foto, stiker, video, atau audio).');
}

async function ff(input, inExt, outExt, args) {
    return slot(async () => {
        const id = randomBytes(6).toString('hex');
        const inFile = path.join(os.tmpdir(), `saudio_${id}.${inExt}`);
        const outFile = path.join(os.tmpdir(), `saudio_${id}_out.${outExt}`);
        try {
            await fs.writeFile(inFile, input);
            const { stderr } = await execFF(['-hide_banner', '-y', '-i', inFile, ...args, outFile]).catch((e) => {
                throw ffError(e);
            });
            return { data: await fs.readFile(outFile), stderr };
        } finally {
            await fs.unlink(inFile).catch(() => {});
            await fs.unlink(outFile).catch(() => {});
        }
    });
}

const SCALE = 'scale=512:512:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000,setsar=1';

async function videoToWebp(buffer, maxSec = MAX_SEC) {
    // turunkan kualitas sampai ukuran di bawah ~880 KB
    let out;
    for (const [fps, q] of [[10, 50], [8, 36], [6, 24], [5, 16]]) {
        out = (
            await ff(buffer, 'mp4', 'webp', [
                '-t', String(maxSec),
                '-vf', `fps=${fps},${SCALE}`,
                '-c:v', 'libwebp',
                '-lossless', '0',
                '-compression_level', '6',
                '-q:v', String(q),
                '-loop', '0',
                '-preset', 'picture',
                '-an',
            ])
        ).data;
        if (out.length <= MAX_WEBP_BYTES) break;
    }
    return out;
}

async function imageToWebp(buffer) {
    return (await ff(buffer, 'jpg', 'webp', ['-vf', SCALE, '-c:v', 'libwebp', '-lossless', '0', '-q:v', '80', '-an'])).data;
}

function loadWebpmux() {
    try {
        return require('node-webpmux');
    } catch (e) {
        if (e.code === 'MODULE_NOT_FOUND') throw new StickerError('Paket node-webpmux belum terpasang di server. Jalankan: npm i node-webpmux');
        throw e;
    }
}

// Mengubah foto/video/stiker jadi webp 512x512 dengan nama pack dan author.
async function toSticker(buffer, kind, pack, author, { maxSec, emoji = '🔊' } = {}) {
    const webp = loadWebpmux();
    let data = buffer;
    if (kind === 'video') data = await videoToWebp(buffer, maxSec);
    else if (kind === 'image') data = await imageToWebp(buffer);

    const json = { 'sticker-pack-id': 'com.zackira.audiosticker', 'sticker-pack-name': pack, 'sticker-pack-publisher': author, emojis: [emoji] };
    const head = Buffer.from([0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00]);
    const body = Buffer.from(JSON.stringify(json), 'utf-8');
    const exif = Buffer.concat([head, body]);
    exif.writeUIntLE(body.length, 14, 4);

    const img = new webp.Image();
    try {
        await img.load(data);
    } catch {
        throw new StickerError('File stiker tidak valid.');
    }
    img.exif = exif;
    return await img.save(null);
}

// Audio jadi voice note opus 48 kHz, lalu disiapkan sebagai audioMessage WhatsApp.
async function toAudioMessage(zack, buffer, ext, fallbackSec = 0) {
    const { data, stderr } = await ff(buffer, ext, 'ogg', [
        '-vn', '-map', '0:a:0',
        '-t', String(MAX_SEC),
        '-af', 'aresample=48000:async=1:first_pts=0',
        '-c:a', 'libopus', '-b:a', '48k', '-vbr', 'on', '-compression_level', '10',
        '-ac', '1', '-ar', '48000', '-application', 'audio',
        '-avoid_negative_ts', 'make_zero',
        '-f', 'ogg',
    ]);
    if (data.length < 200) throw new NoAudioError('Audio kosong atau terlalu pendek.');

    const times = [...stderr.matchAll(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/g)].pop();
    const real = times ? +times[1] * 3600 + +times[2] * 60 + +times[3] : 0;

    const { audioMessage } = await prepareWAMessageMedia({ audio: data, mimetype: 'audio/ogg; codecs=opus', ptt: true }, { upload: zack.waUploadToServer });
    audioMessage.seconds = Math.max(1, Math.min(MAX_SEC, Math.round(real || fallbackSec || 5)));
    audioMessage.ptt = true;
    audioMessage.mimetype = 'audio/ogg; codecs=opus';
    if (!audioMessage.waveform || !audioMessage.waveform.length) {
        audioMessage.waveform = Buffer.from(Array.from({ length: 64 }, (_, i) => 18 + (data[(i * 19 + 7) % data.length] % 76)));
    }
    return audioMessage;
}

// ---------------------------------------------------------------- kirim stiker + audio

async function sendAudioSticker(zack, chat, sticker, animated, audioMsg) {
    patchProto(proto);
    const prepared = await prepareWAMessageMedia({ sticker, isAnimated: animated }, { upload: zack.waUploadToServer });
    prepared.stickerMessage.isAnimated = Boolean(animated);
    prepared.stickerMessage.audioMessage = audioMsg;

    await zack.relayMessage(
        chat,
        {
            __proto__: prepared,
            audioStickerMessage: { message: prepared },
            messageContextInfo: { messageSecret: randomBytes(32) },
        },
        {}
    );
}

// Menambah field audio di stiker dan audioStickerMessage (134) di Message pada encoder protobuf.
// Catatan: kode asli memakai uint32(210) untuk tag audio di stiker, dibiarkan apa adanya.
// Patch hanya aktif untuk pesan yang membawa audioStickerMessage / audioMessage di stiker,
// pesan biasa tidak terpengaruh.
function patchProto(p) {
    const M = p && p.Message;
    if (!M || M.__saudioPatched) return;

    if (M.StickerMessage && typeof M.StickerMessage.encode === 'function') {
        const encode = M.StickerMessage.encode;
        M.StickerMessage.encode = function (message, writer) {
            const audio = message && message.audioMessage;
            if (audio) delete message.audioMessage;
            const w = encode.call(this, message, writer);
            if (audio && M.AudioMessage) {
                message.audioMessage = audio;
                M.AudioMessage.encode(audio, w.uint32(210).fork()).ldelim();
            }
            return w;
        };

        const fromObject = M.StickerMessage.fromObject;
        if (typeof fromObject === 'function') {
            M.StickerMessage.fromObject = function (object) {
                const msg = fromObject.call(this, object);
                if (object && object.audioMessage) {
                    msg.audioMessage = M.AudioMessage && M.AudioMessage.fromObject ? M.AudioMessage.fromObject(object.audioMessage) : object.audioMessage;
                }
                return msg;
            };
        }
    }

    const encode = M.encode;
    M.encode = function (message, writer) {
        const asm = message && message.audioStickerMessage;
        if (asm) {
            delete message.stickerMessage;
            delete message.audioStickerMessage;
        }
        const w = encode.call(this, message, writer);
        if (asm && M.FutureProofMessage) {
            message.audioStickerMessage = asm;
            M.FutureProofMessage.encode(asm, w.uint32(1074).fork()).ldelim();
        }
        return w;
    };

    const fromObject = M.fromObject;
    if (typeof fromObject === 'function') {
        M.fromObject = function (object) {
            const msg = fromObject.call(this, object);
            if (object && object.audioStickerMessage) {
                const inner = object.audioStickerMessage.message || object.audioStickerMessage;
                if (inner && inner.stickerMessage && object.audioStickerMessage.message && object.audioStickerMessage.message.stickerMessage && object.audioStickerMessage.message.stickerMessage.audioMessage) {
                    inner.stickerMessage.audioMessage = object.audioStickerMessage.message.stickerMessage.audioMessage;
                }
                msg.audioStickerMessage = { message: inner };
                delete msg.stickerMessage;
                if (inner) Object.setPrototypeOf(msg, inner);
            }
            return msg;
        };
    }

    M.__saudioPatched = true;
}

module.exports = {
    MAX_SEC,
    StickerError,
    NoAudioError,
    getMedia,
    getMedias,
    mediaOf,
    checkSize,
    audioExt,
    toSticker,
    toAudioMessage,
    sendAudioSticker,
    patchProto,
    _setDownloader,
};
