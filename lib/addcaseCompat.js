/*
 * ZACKIRA AI - WhatsApp bot with AI, made by ZACK
 * (c) 2026 ZACK. Free and open source.
 *
 * Don't sell this script or re-upload it without my permission.
 * If you modify or share it, keep this header and credit me as the original author.
 * Please don't remove or change the watermark.
 */

/*
 * Lapisan kompatibilitas untuk command hasil .addcase.
 *
 * Script bot WhatsApp lain (gaya `case 'x':` atau plugin `handler`) mengharapkan
 * variabel seperti m, conn, reply, text, isCreator, quoted, dll. File ini
 * menyediakan semuanya dari data yang dimiliki bot ini, jadi kode asli bisa
 * jalan tanpa diubah.
 */

const axios = require('axios');
const fs = require('fs');
const path = require('path');
const util = require('util');
const os = require('os');
const crypto = require('crypto');
const chalk = require('chalk');
const pino = require('pino');
const { downloadMediaMessage, getContentType, normalizeMessageContent } = require('@whiskeysockets/baileys');

const { isOwner: checkOwner, resolveNumber } = require('./owner.js');
const premium = require('./premium.js');
const tools = require('./groupTools.js');

const silent = pino({ level: 'silent' });
const digits = (v) => String(v || '').replace(/[^0-9]/g, '');

// ---------------------------------------------------------------- helper umum

const sleep = (ms) => new Promise((r) => setTimeout(r, Number(ms) || 0));
const isUrl = (s) => /https?:\/\/(www\.)?[-a-zA-Z0-9@:%._+~#=]{1,256}\.[a-zA-Z0-9()]{1,6}\b([-a-zA-Z0-9()@:%_+.~#?&/=]*)/i.test(String(s || ''));
const pickRandom = (list) => list[Math.floor(Math.random() * list.length)];
const getRandom = (ext = '') => `${Math.floor(Math.random() * 100000)}${ext}`;
const capitalize = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
const jsonformat = (v) => JSON.stringify(v, null, 2);

const runtime = (seconds) => {
    seconds = Math.floor(Number(seconds) || 0);
    const d = Math.floor(seconds / 86400);
    const h = Math.floor((seconds % 86400) / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return `${d ? d + 'd ' : ''}${h ? h + 'h ' : ''}${m ? m + 'm ' : ''}${s}s`.trim();
};

const clockString = (ms) => {
    const h = Math.floor(ms / 3600000);
    const m = Math.floor(ms / 60000) % 60;
    const s = Math.floor(ms / 1000) % 60;
    return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
};

const formatp = (bytes) => {
    bytes = Number(bytes) || 0;
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = bytes > 0 ? Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1) : 0;
    return `${(bytes / 1024 ** i).toFixed(2)} ${units[i]}`;
};

const UA = { 'User-Agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36' };

async function fetchJson(url, options = {}) {
    const res = await axios.get(url, { headers: UA, timeout: 30000, ...options });
    return res.data;
}

async function getBuffer(url, options = {}) {
    const res = await axios.get(url, { headers: UA, timeout: 60000, responseType: 'arraybuffer', ...options });
    return Buffer.from(res.data);
}

// require() modul ESM-style: ambil .default kalau ada
const interop = (mod) => (mod && mod.__esModule && 'default' in mod ? mod.default : mod);

const MESS = {
    wait: '⏳ Tunggu sebentar...',
    success: '✅ Berhasil!',
    error: '❌ Terjadi kesalahan, coba lagi nanti.',
    owner: 'Fitur ini khusus owner bot.',
    group: 'Fitur ini hanya bisa dipakai di dalam grup.',
    private: 'Fitur ini hanya bisa dipakai di chat pribadi.',
    admin: 'Fitur ini khusus admin grup.',
    botAdmin: 'Jadikan bot sebagai admin grup dulu.',
    premium: 'Fitur ini khusus pengguna premium.',
    limit: 'Limit kamu habis.',
    endLimit: 'Limit kamu habis.',
    nsfw: 'Fitur ini dimatikan.',
};
const mess = new Proxy(MESS, { get: (t, k) => (k in t ? t[k] : typeof k === 'string' ? 'Terjadi kesalahan.' : undefined) });

// ---------------------------------------------------------------- pesan

function textOf(message) {
    const m = normalizeMessageContent(message) || message || {};
    return (
        m.conversation ||
        m.extendedTextMessage?.text ||
        m.imageMessage?.caption ||
        m.videoMessage?.caption ||
        m.documentMessage?.caption ||
        m.buttonsResponseMessage?.selectedButtonId ||
        m.listResponseMessage?.singleSelectReply?.selectedRowId ||
        ''
    );
}

function contextInfoOf(message) {
    const n = normalizeMessageContent(message) || message || {};
    const t = getContentType(n);
    return t ? n[t]?.contextInfo : undefined;
}

const isBotJid = (zack, jid) => {
    const d = digits(String(jid).split('@')[0].split(':')[0]);
    return !!d && [zack.user?.id, zack.user?.lid].some((x) => digits(String(x || '').split('@')[0].split(':')[0]) === d);
};

function download(zack, msg) {
    return downloadMediaMessage(msg, 'buffer', {}, { logger: silent, reuploadRequest: zack.updateMediaMessage });
}

function buildQuoted(zack, z, jid) {
    const ci = contextInfoOf(z.message);
    if (!ci || !ci.quotedMessage) return null;
    const message = normalizeMessageContent(ci.quotedMessage) || ci.quotedMessage;
    const mtype = getContentType(message);
    const msg = mtype ? message[mtype] : undefined;
    const sender = ci.participant || jid;
    const key = { remoteJid: jid, id: ci.stanzaId, participant: ci.participant, fromMe: isBotJid(zack, sender) };
    const text = textOf(message);
    return {
        key,
        id: ci.stanzaId,
        chat: jid,
        sender,
        fromMe: key.fromMe,
        message,
        mtype,
        msg,
        text,
        body: text,
        mimetype: (msg && msg.mimetype) || '',
        isMedia: /image|video|audio|document|sticker/i.test(mtype || ''),
        mentionedJid: (msg && msg.contextInfo && msg.contextInfo.mentionedJid) || [],
        download: () => download(zack, { key, message }),
    };
}

const toMedia = (src) => (Buffer.isBuffer(src) ? src : { url: String(src) });
const quotedOpt = (q) => ({ quoted: q && q.key && q.message ? q : null });

const MIME = {
    pdf: 'application/pdf',
    zip: 'application/zip',
    txt: 'text/plain',
    json: 'application/json',
    js: 'text/javascript',
    html: 'text/html',
    csv: 'text/csv',
    mp3: 'audio/mpeg',
    mp4: 'video/mp4',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

// Membungkus socket Baileys: method asli tetap dipakai, method "bawaan script lain" ditambah.
function wrapConn(zack, jid, m) {
    const extra = {
        sendText: (to, text, quoted, opts) => zack.sendMessage(to, { text: String(text), ...(opts || {}) }, quotedOpt(quoted)),
        reply: (to, text, quoted, opts) => zack.sendMessage(to, { text: String(text), ...(opts || {}) }, quotedOpt(quoted)),
        sendImage: (to, src, caption = '', quoted, opts) => zack.sendMessage(to, { image: toMedia(src), caption, ...(opts || {}) }, quotedOpt(quoted)),
        sendVideo: (to, src, caption = '', quoted, opts) => zack.sendMessage(to, { video: toMedia(src), caption, ...(opts || {}) }, quotedOpt(quoted)),
        sendAudio: (to, src, quoted, ptt = false, opts) => zack.sendMessage(to, { audio: toMedia(src), mimetype: 'audio/mpeg', ptt, ...(opts || {}) }, quotedOpt(quoted)),
        sendFile: (to, src, filename = 'file', caption = '', quoted, opts) => {
            const ext = String(filename).split('.').pop().toLowerCase();
            return zack.sendMessage(to, { document: toMedia(src), fileName: filename, mimetype: MIME[ext] || 'application/octet-stream', caption, ...(opts || {}) }, quotedOpt(quoted));
        },
        react: (to, emoji, key) => zack.sendMessage(to, { react: { text: emoji, key: key || m.key } }),
        getName: async (id) => (id === m.sender ? m.pushName : digits(String(id).split('@')[0])),
        parseMention: (text = '') => [...String(text).matchAll(/@([0-9]{5,16}|0)/g)].map((v) => `${v[1]}@s.whatsapp.net`),
        downloadMediaMessage: (msg) => download(zack, msg && msg.message ? msg : { key: msg && msg.key, message: msg }),
    };
    extra.sendFileFromUrl = extra.sendFile;
    return new Proxy(zack, {
        get(target, prop) {
            if (prop in target) {
                const v = target[prop];
                return typeof v === 'function' ? v.bind(target) : v;
            }
            return extra[prop];
        },
    });
}

// ---------------------------------------------------------------- environment

async function buildEnv(ctx, opts = {}) {
    const { zack, z, jid, isGroup, args = [], raw = '', prefix = '.', command = '', meta = null } = ctx;
    const sender = z.sender || z.key.participant || z.key.remoteJid;
    const number = await resolveNumber(zack, sender);
    const pushname = z.pushName || 'User';
    const text = String(raw || '').trim();

    const message = normalizeMessageContent(z.message) || z.message || {};
    const mtype = getContentType(message);
    const msg = mtype ? message[mtype] : undefined;
    const ci = contextInfoOf(z.message);
    const body = textOf(z.message);

    const reply = (content, extra) => {
        const payload =
            content && typeof content === 'object' && !Buffer.isBuffer(content)
                ? content
                : { text: String(content == null ? '' : content), ...(extra && typeof extra === 'object' ? extra : {}) };
        return zack.sendMessage(jid, payload, { quoted: null });
    };

    const m = {
        ...z,
        id: z.key.id,
        chat: jid,
        from: jid,
        sender,
        isGroup: !!isGroup,
        fromMe: !!z.key.fromMe,
        pushName: pushname,
        name: pushname,
        mtype,
        msg,
        text: body,
        body,
        mentionedJid: (ci && ci.mentionedJid) || [],
        quoted: buildQuoted(zack, z, jid),
        mimetype: (msg && msg.mimetype) || '',
        isBaileys: false,
        reply,
        react: (emoji) => zack.sendMessage(jid, { react: { text: emoji, key: z.key } }),
        download: () => download(zack, z),
    };

    const conn = wrapConn(zack, jid, m);
    const isOwnerNow = await checkOwner(zack, sender);
    const isPremiumNow = isOwnerNow || (!!number && premium.isPremium(number));

    const participants = (meta && meta.participants) || [];
    const groupAdmins = participants.filter((p) => p.admin).map((p) => p.id);
    const isAdmins = !!(meta && tools.isAdmin(meta, sender));
    const isBotAdmins = !!(meta && tools.isBotAdmin(zack, meta));

    const quotedOrSelf = m.quoted || m;
    const qmsg = quotedOrSelf.msg || quotedOrSelf;
    const mime = (qmsg && qmsg.mimetype) || '';

    const env = Object.create(null);
    Object.assign(env, {
        // pesan dan pengirim
        m,
        mek: m,
        text,
        q: text,
        body,
        args: [...args],
        command: command || '',
        prefix,
        usedPrefix: prefix,
        noPrefix: text,
        match: [],
        sender,
        senderNumber: number,
        nomore: number,
        pushname,
        pushName: pushname,
        from: jid,
        chat: jid,
        isGroup: !!isGroup,
        botNumber: digits(String(zack.user?.id || '').split('@')[0].split(':')[0]),
        owner: (global.ownerNumbers || []).map(digits),
        // izin
        isOwner: isOwnerNow,
        isCreator: isOwnerNow,
        isOwn: isOwnerNow,
        isROwner: isOwnerNow,
        isPremium: isPremiumNow,
        isPrem: isPremiumNow,
        isPrems: isPremiumNow,
        isBot: false,
        // grup
        groupMetadata: meta || {},
        participants,
        groupAdmins,
        groupName: (meta && meta.subject) || '',
        groupOwner: (meta && meta.owner) || '',
        isAdmins,
        isGroupAdmins: isAdmins,
        isAdmin: isAdmins,
        isBotAdmins,
        isBotGroupAdmins: isBotAdmins,
        isBotAdmin: isBotAdmins,
        // media
        quoted: quotedOrSelf,
        qmsg,
        mime,
        // kirim pesan
        reply,
        conn,
        sock: conn,
        client: conn,
        bot: conn,
        zack: conn,
        mess,
        // helper
        fetchJson,
        getBuffer,
        sleep,
        delay: sleep,
        isUrl,
        pickRandom,
        getRandom,
        runtime,
        clockString,
        formatp,
        formatSize: formatp,
        capitalize,
        jsonformat,
        // modul
        axios,
        fs,
        path,
        util,
        os,
        crypto,
        chalk,
    });
    for (const alias of opts.conn || []) if (!(alias in env)) env[alias] = conn;
    return env;
}

// ---------------------------------------------------------------- eksekusi

// Membungkus fungsi hasil konversi jadi execute() bot ini.
// Error dilempar ulang: pembungkus di commandHandler menyerahkannya ke lib/addcaseHeal.js
// (laporan ke owner, pemasangan paket, perbaikan otomatis).
function run(fn, opts = {}) {
    return async function execute(ctx) {
        const env = await buildEnv(ctx, opts);
        return fn(env);
    };
}

// Mengubah plugin gaya `handler` (handler.command, handler.owner, ...) jadi command bot ini.
function fromHandler(handler, opts = {}) {
    if (typeof handler !== 'function') throw new Error('handler harus berupa fungsi');
    const norm = (v) =>
        []
            .concat(v == null ? [] : v)
            .filter((n) => typeof n === 'string')
            .map((n) => n.toLowerCase().trim().replace(/^[.!/#]+/, ''))
            .filter(Boolean);
    const names = norm(handler.command ?? handler.cmd);
    if (!names.length) throw new Error('handler.command harus berisi nama command (teks), bukan regex');
    const help = norm(handler.help);
    const grupFlags = !!(handler.group || handler.admin || handler.botAdmin);
    const ownerFlag = !!(handler.owner || handler.rowner || handler.mods);
    return {
        name: names[0],
        aliases: [...new Set(names.slice(1))],
        category: ownerFlag ? 'owner' : grupFlags ? 'grup' : 'umum',
        usage: help[0] || names[0],
        description: 'Command tambahan (addcase)',
        ownerOnly: ownerFlag,
        premiumOnly: !!handler.premium,
        groupOnly: !!handler.group,
        adminOnly: !!handler.admin,
        botAdmin: !!handler.botAdmin,
        needMeta: true,
        execute: run(
            async (env) => {
                if (handler.private && env.isGroup) return env.reply(MESS.private);
                return handler.call(env.conn, env.m, env);
            },
            { name: names[0], ...opts }
        ),
    };
}

module.exports = { buildEnv, run, fromHandler, interop, textOf, mess };
