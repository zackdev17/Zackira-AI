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
const { pipeline } = require('stream/promises');
const { Transform } = require('stream');
const pino = require('pino');
const { downloadMediaMessage, normalizeMessageContent, getContentType } = require('@whiskeysockets/baileys');
const shop = require('./shop.js');

const silent = pino({ level: 'silent' });
const MEDIA_TYPES = ['documentMessage', 'imageMessage', 'videoMessage', 'audioMessage'];

const toNum = (v) => (typeof v === 'number' ? v : v && typeof v.toNumber === 'function' ? v.toNumber() : Number(v) || 0);
const maxBytes = () => Math.max(1, parseInt(process.env.SHOP_MAX_UPLOAD_MB, 10) || 100) * 1024 * 1024;
const mb = (n) => `${(n / 1024 / 1024).toFixed(n >= 10 * 1024 * 1024 ? 0 : 1)} MB`;

function mediaIn(content) {
    if (!content) return null;
    for (const type of MEDIA_TYPES) if (content[type]) return { type, msg: content[type] };
    return null;
}

function describe(zack, found, message) {
    const mime = String(found.msg.mimetype || '');
    return {
        kind: found.type.replace('Message', ''),
        mime,
        fileName: String(found.msg.fileName || ''),
        size: toNum(found.msg.fileLength),
        download: () => downloadMediaMessage(message, 'stream', {}, { logger: silent, reuploadRequest: zack.updateMediaMessage }),
    };
}

function findMedia(zack, z) {
    const own = normalizeMessageContent(z.message) || z.message;
    const direct = mediaIn(own);
    if (direct) return describe(zack, direct, z);

    const type = own ? getContentType(own) : null;
    const ci = type ? own[type]?.contextInfo : null;
    if (!ci || !ci.quotedMessage) return null;
    const quoted = normalizeMessageContent(ci.quotedMessage) || ci.quotedMessage;
    const q = mediaIn(quoted);
    if (!q) return null;
    const key = { remoteJid: z.key.remoteJid, id: ci.stanzaId, participant: ci.participant, fromMe: false };
    return describe(zack, q, { key, message: quoted });
}

function safeName(name, media, fallbackStem) {
    let base = path.basename(String(name || '')).normalize('NFC');
    base = base
        .replace(/[^\p{L}\p{N}._() \-[\]]/gu, '_')
        .replace(/\s+/g, ' ')
        .replace(/^[.\s]+/, '')
        .trim();
    const given = path.extname(base);
    const stem = (path.basename(base, given) || fallbackStem || 'produk').slice(0, 60).trim() || 'produk';
    const guessed = shop.extFromMime(media && media.mime);
    const ext = given || (guessed ? `.${guessed}` : '.bin');
    return `${stem}${ext.slice(0, 12)}`;
}

function uniqueName(dir, name) {
    const ext = path.extname(name);
    const stem = path.basename(name, ext);
    let out = name;
    for (let n = 2; fs.existsSync(path.join(dir, out)); n++) out = `${stem}-${n}${ext}`;
    return out;
}

async function saveMedia(media, { preferredName, fallbackStem } = {}) {
    const limit = maxBytes();
    if (media.size && media.size > limit) throw new Error(`File terlalu besar (${mb(media.size)}). Batas ${mb(limit)} (ubah lewat SHOP_MAX_UPLOAD_MB).`);

    shop.ensureDirs();
    const dir = shop.filesDir();
    const name = uniqueName(dir, safeName(preferredName || media.fileName, media, fallbackStem));
    const dest = path.join(dir, name);
    const tmp = path.join(dir, `.${name}.part`);

    let bytes = 0;
    const cap = new Transform({
        transform(chunk, _enc, cb) {
            bytes += chunk.length;
            if (bytes > limit) return cb(new Error(`File terlalu besar (batas ${mb(limit)}).`));
            cb(null, chunk);
        },
    });

    try {
        const stream = await media.download();
        await pipeline(stream, cap, fs.createWriteStream(tmp));
        if (!bytes) throw new Error('File kosong.');
        fs.renameSync(tmp, dest);
    } catch (e) {
        try {
            fs.unlinkSync(tmp);
        } catch {}
        if (/terlalu besar|kosong/i.test(e.message)) throw e;
        throw new Error(`File gagal diunduh dari WhatsApp (${String(e.message).slice(0, 80)}). Kirim ulang filenya.`);
    }
    return { name, abs: dest, size: bytes };
}

const isImage = (media) => media.kind === 'image' || /^image\//i.test(media.mime);

module.exports = { findMedia, saveMedia, safeName, isImage, mb, maxBytes };
