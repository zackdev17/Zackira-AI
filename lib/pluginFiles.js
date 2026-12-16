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
const pino = require('pino');
const { downloadMediaMessage, normalizeMessageContent, getContentType } = require('@whiskeysockets/baileys');
const { resolveNumber } = require('./owner.js');
const loader = require('./pluginLoader.js');

const dir = loader.dir;
const backupDir = path.join(dir, '.backup');
const RESERVED = new Set(['tools.js', 'zackAi.js']);
const SKIP = new Set(['node_modules']);
const MAX_FILE_BYTES = 512 * 1024;
const FILE_RE = /\.(?:c|m)?js$/i;
const TEXT_FILE_RE = /\.(?:c|m)?js$|\.txt$/i;
const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,60}$/;
const silent = pino({ level: 'silent' });

const say = (zack, jid, text) => zack.sendMessage(jid, { text }, { quoted: null });
const kb = (n) => (n < 1024 ? `${n} B` : `${(n / 1024).toFixed(1)} KB`);
const stamp = () => new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);

async function isMainOwner(zack, sender) {
    const number = await resolveNumber(zack, sender);
    return !!number && (global.ownerNumbers || []).map((n) => String(n).replace(/[^0-9]/g, '')).includes(number);
}

const visible = (name) => !name.startsWith('.') && !SKIP.has(name);

function topEntries() {
    if (!fs.existsSync(dir)) return [];
    return fs
        .readdirSync(dir, { withFileTypes: true })
        .filter((d) => visible(d.name) && (d.isFile() || d.isDirectory()))
        .sort((a, b) => Number(b.isDirectory()) - Number(a.isDirectory()) || a.name.localeCompare(b.name));
}

function walk(base, rel = '') {
    const out = [];
    for (const d of fs.readdirSync(path.join(base, rel), { withFileTypes: true })) {
        if (!visible(d.name)) continue;
        const r = rel ? `${rel}/${d.name}` : d.name;
        if (d.isDirectory()) out.push(...walk(base, r));
        else if (d.isFile()) out.push(r);
    }
    return out;
}

function inside(target) {
    try {
        const root = fs.realpathSync(dir);
        const real = fs.realpathSync(target);
        return real === root || real.startsWith(root + path.sep);
    } catch {
        return false;
    }
}

function find(query) {
    const q = String(query).toLowerCase();
    const entries = topEntries();
    for (const ext of ['', '.js', '.cjs', '.mjs']) {
        const hit = entries.find((d) => d.name.toLowerCase() === q + ext);
        if (hit) return hit;
    }
    return null;
}

const unsafeName = (s) => /[\\/\0]/.test(s) || s.includes('..');

function normalizeName(input) {
    let name = String(input || '').trim();
    if (!name || unsafeName(name)) return { error: 'Nama plugin tidak valid. Tulis nama saja tanpa path, contoh: halo.js' };
    if (/\.txt$/i.test(name)) name = name.replace(/\.txt$/i, '.js');
    if (!FILE_RE.test(name)) name += '.js';
    if (!NAME_RE.test(name)) return { error: 'Nama plugin hanya boleh huruf, angka, titik, minus, dan underscore (maksimal 60 karakter).' };
    if (name.startsWith('_')) return { error: 'Nama yang diawali _ tidak pernah dimuat bot. Pakai nama lain.' };
    if (RESERVED.has(name)) return { error: `*${name}* adalah file inti bot dan tidak boleh diubah lewat chat.` };
    return { name };
}

const toNum = (v) => (typeof v === 'number' ? v : v && typeof v.toNumber === 'function' ? v.toNumber() : Number(v) || 0);

function documentOf(zack, z) {
    const dl = (m) => downloadMediaMessage(m, 'buffer', {}, { logger: silent, reuploadRequest: zack.updateMediaMessage });
    const own = normalizeMessageContent(z.message);
    if (own && own.documentMessage) return { doc: own.documentMessage, download: () => dl(z) };
    const type = own ? getContentType(own) : null;
    const ci = type ? own[type]?.contextInfo : null;
    const quoted = ci && ci.quotedMessage;
    const qdoc = quoted && normalizeMessageContent(quoted)?.documentMessage;
    if (qdoc) {
        const key = { remoteJid: z.key.remoteJid, id: ci.stanzaId, participant: ci.participant };
        return { doc: qdoc, download: () => dl({ key, message: quoted }) };
    }
    return null;
}

function quotedText(z) {
    const own = normalizeMessageContent(z.message);
    const type = own ? getContentType(own) : null;
    const q = type && own[type]?.contextInfo?.quotedMessage;
    if (!q) return '';
    const n = normalizeMessageContent(q) || q;
    return n.conversation || n.extendedTextMessage?.text || '';
}

async function readDocument(found) {
    const { doc } = found;
    const name = String(doc.fileName || '');
    const mime = String(doc.mimetype || '');
    const okType = TEXT_FILE_RE.test(name) || /^text\//i.test(mime) || /javascript|ecmascript/i.test(mime);
    if (!okType) throw new Error(`Format file tidak didukung${name ? ` (${name})` : ''}. Kirim file .js, .cjs, .mjs, atau .txt.`);
    if (toNum(doc.fileLength) > MAX_FILE_BYTES) throw new Error(`File terlalu besar (maksimal ${kb(MAX_FILE_BYTES)}).`);
    let buffer;
    try {
        buffer = await found.download();
    } catch (e) {
        throw new Error(`File gagal diunduh: ${String(e.message).slice(0, 100)}. Kirim ulang filenya.`);
    }
    if (!buffer || !buffer.length) throw new Error('File kosong.');
    if (buffer.length > MAX_FILE_BYTES) throw new Error(`File terlalu besar (maksimal ${kb(MAX_FILE_BYTES)}).`);
    if (buffer.includes(0)) throw new Error('Isi file bukan teks (terdeteksi data biner).');
    const text = buffer.toString('utf8').replace(/^\uFEFF/, '');
    if (!text.trim()) throw new Error('File kosong.');
    return { text, name };
}

function backupPath(name) {
    fs.mkdirSync(backupDir, { recursive: true });
    return path.join(backupDir, `${name}.${stamp()}`);
}

module.exports = {
    dir, RESERVED, MAX_FILE_BYTES, FILE_RE, say, kb, isMainOwner, topEntries, walk, inside, find, unsafeName,
    normalizeName, documentOf, quotedText, readDocument, backupPath,
};
