/*
 * ZACKIRA AI - WhatsApp bot with AI, made by ZACK
 * (c) 2026 ZACK. Free and open source.
 *
 * Don't sell this script or re-upload it without my permission.
 * If you modify or share it, keep this header and credit me as the original author.
 * Please don't remove or change the watermark.
 */

const pino = require('pino');
const { downloadMediaMessage, normalizeMessageContent, getContentType } = require('@whiskeysockets/baileys');
const { resolveNumber } = require('../lib/owner.js');

const silent = pino({ level: 'silent' });
const say = (zack, jid, text) => zack.sendMessage(jid, { text }, { quoted: null });
const engine = () => require('../lib/addcase.js');
const clip = (s, n) => String(s == null ? '' : s).slice(0, n);

const MAX_FILE_BYTES = 512 * 1024;
const MAX_FILE_CHARS = 400000;
const TEXT_FILE_RE = /\.(js|cjs|mjs|txt|text)$/i;

// Hanya owner utama (OWNER_NUMBERS), bukan owner tambahan lewat varcustom.
async function isMainOwner(zack, sender) {
    const number = await resolveNumber(zack, sender);
    return !!number && (global.ownerNumbers || []).map((n) => String(n).replace(/[^0-9]/g, '')).includes(number);
}

// ---------------------------------------------------------------- sumber kode

const toNum = (v) => (typeof v === 'number' ? v : v && typeof v.toNumber === 'function' ? v.toNumber() : Number(v) || 0);

// File yang dikirim bersama command (caption) atau yang di-reply.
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

// Mengunduh dan memeriksa file. Mengembalikan { text, name, kb } atau melempar Error berisi pesan untuk owner.
async function readDocument(found) {
    const { doc } = found;
    const name = String(doc.fileName || '');
    const mime = String(doc.mimetype || '');
    const okType = TEXT_FILE_RE.test(name) || /^text\//i.test(mime) || /javascript|ecmascript/i.test(mime);
    if (!okType) throw new Error(`Format file tidak didukung${name ? ` (${name})` : ''}. Kirim file berekstensi .js atau .txt.`);
    const size = toNum(doc.fileLength);
    if (size > MAX_FILE_BYTES) throw new Error(`File terlalu besar (${Math.ceil(size / 1024)} KB, maksimal ${MAX_FILE_BYTES / 1024} KB).`);

    let buffer;
    try {
        buffer = await found.download();
    } catch (e) {
        throw new Error(`File gagal diunduh: ${clip(e.message, 100)}. Kirim ulang filenya.`);
    }
    if (!buffer || !buffer.length) throw new Error('File kosong.');
    if (buffer.length > MAX_FILE_BYTES) throw new Error(`File terlalu besar (${Math.ceil(buffer.length / 1024)} KB, maksimal ${MAX_FILE_BYTES / 1024} KB).`);
    if (buffer.includes(0)) throw new Error('Isi file bukan teks (terdeteksi data biner).');
    const text = buffer.toString('utf8').replace(/^\uFEFF/, '');
    if (!text.trim()) throw new Error('File kosong.');
    return { text, name: name || 'tanpa-nama', kb: Math.max(1, Math.round(buffer.length / 1024)) };
}

// ---------------------------------------------------------------- teks

const usage = (p) =>
    `*Tambah command dari kode*\n\n` +
    `Tiga cara memberi kode:\n` +
    `• ketik langsung: *${p}addcase <kode>*\n` +
    `• kirim file .js atau .txt dengan caption *${p}addcase* (tidak akan terpotong)\n` +
    `• balas pesan atau file yang berisi kode dengan *${p}addcase*\n\n` +
    `Kode otomatis disesuaikan supaya cocok dengan bot ini. Yang dikenali:\n` +
    `• gaya \`case 'nama': { ... }\` (boleh banyak case, boleh file case.js utuh)\n` +
    `• plugin gaya \`handler.command = [...]\`\n` +
    `• format command bot ini\n` +
    `• kode lain: dikonversi AI\n\n` +
    `Paket npm yang dibutuhkan dipasang otomatis, dan kalau command error saat kamu pakai, bot mencoba memperbaikinya sendiri.\n\n` +
    `Opsi:\n` +
    `• *${p}addcase --ai <kode>* paksa konversi lewat AI\n` +
    `• *${p}addcase list* daftar command tambahan\n` +
    `• *${p}addcase fix <nama>* perbaiki command yang error\n` +
    `• *${p}addcase undo <nama>* kembalikan versi sebelumnya\n` +
    `• *${p}addcase del <nama>* hapus command tambahan`;

function summary(res, prefix, source) {
    const names = res.items.map((i) => `${prefix}${i.name}${i.aliases.length ? ` (alias: ${i.aliases.map((a) => prefix + a).join(', ')})` : ''}`);
    const lines = [`✅ *Command ditambahkan (${res.items.length})*`, ''];
    if (names.length <= 15) lines.push(...names.map((n) => `• ${n}`));
    else lines.push(...names.slice(0, 15).map((n) => `• ${n}`), `• ...dan ${names.length - 15} lainnya`);
    lines.push(
        '',
        ...(source ? [`Sumber        : file ${source.name} (${source.kb} KB)`] : []),
        `Cara konversi : ${res.style}`,
        `Kategori      : ${[...new Set(res.items.map((i) => i.category))].join(', ')}`,
        `Status        : langsung aktif, tanpa restart`
    );
    if (res.installed && res.installed.length) {
        lines.push('', `📦 *Paket dipasang* (versi dikunci, skrip pemasangan dilewati)`, ...res.installed.map((p) => `• ${p.name}@${p.version}`));
    }
    if (res.failed && res.failed.length) {
        lines.push('', `❌ *Tidak dipasang (${res.failed.length})*`, ...res.failed.slice(0, 8).map((f) => `• ${f.name}: ${clip(f.error, 140)}`));
        if (res.failed.length > 8) lines.push(`• ...dan ${res.failed.length - 8} lainnya`);
    }
    const warn = [...(res.warnings || []).map((w) => `Kode ini ${w}`), ...(res.depWarnings || [])];
    if (warn.length) lines.push('', '⚠️ *Perhatian*', ...warn.map((w) => `• ${w}.`), 'Pastikan kamu percaya sumber kodenya.');
    lines.push('', `Hapus: *${prefix}addcase del ${res.items[0].name}*`);
    return lines.join('\n');
}

module.exports = {
    name: 'addcase',
    category: 'owner',
    usage: 'addcase <kode>',
    description: 'Tambah command baru dari kode atau file, otomatis disesuaikan (khusus owner utama)',
    ownerOnly: true,
    mainOnly: true,
    async execute({ zack, z, jid, raw, prefix }) {
        if (!(await isMainOwner(zack, z.sender))) {
            return say(zack, jid, 'Perintah ini cuma bisa dipakai owner utama bot.');
        }

        let input = String(raw || '').trim();
        const { addFromSource, listCustom, removeCustom, undoCommand, fixCommand, AddcaseError } = engine();
        const failMsg = (e) => {
            if (e instanceof AddcaseError) return `❌ ${e.message}`;
            console.log('[ADDCASE] error tak terduga:', e.stack || e.message);
            return `❌ Terjadi error tak terduga: ${e.message}`;
        };

        if (/^(list|daftar)$/i.test(input)) {
            const list = listCustom();
            if (!list.length) return say(zack, jid, 'Belum ada command tambahan.');
            const lines = list.map((c) => `• ${prefix}${c.name}${c.aliases.length ? ` (${c.aliases.map((a) => prefix + a).join(', ')})` : ''} [${c.category}]`);
            return say(zack, jid, `*Command tambahan (${list.length})*\n\n${lines.join('\n')}\n\nHapus: *${prefix}addcase del <nama>*`);
        }

        const del = input.match(/^(?:del|hapus|remove)\s+(\S+)$/i);
        if (del) {
            const target = del[1].replace(/^[.!/#]/, '');
            try {
                const removed = await removeCustom(target);
                return say(zack, jid, `🗑️ Command tambahan dihapus: ${removed.map((n) => prefix + n).join(', ')}\nVersi terakhirnya masih tersimpan, kembalikan dengan *${prefix}addcase undo ${target}*.`);
            } catch (e) {
                return say(zack, jid, failMsg(e));
            }
        }

        const undo = input.match(/^undo\s+(\S+)$/i);
        if (undo) {
            try {
                const items = await undoCommand(undo[1]);
                return say(zack, jid, `↩️ Dikembalikan ke versi sebelumnya: ${items.map((i) => prefix + i.name).join(', ')}\nKirim *${prefix}addcase undo ${items[0].name}* lagi untuk membalikkannya.`);
            } catch (e) {
                return say(zack, jid, failMsg(e));
            }
        }

        const fix = input.match(/^(?:fix|perbaiki)\s+(\S+)$/i);
        if (fix) {
            const target = fix[1].replace(/^[.!/#]/, '');
            await say(zack, jid, '🔧 Memperbaiki command...');
            try {
                const r = await fixCommand(target);
                const extra = [...(r.installed && r.installed.length ? [`📦 Paket dipasang: ${r.installed.map((p) => `${p.name}@${p.version}`).join(', ')}`] : []), ...(r.warnings || []).map((w) => `⚠️ ${w}`)];
                return say(zack, jid, `✅ *Diperbaiki*\n\n${clip(r.summary, 300)}${extra.length ? `\n\n${extra.join('\n')}` : ''}\n\nCoba jalankan commandnya lagi. Versi lama tersimpan: *${prefix}addcase undo ${target}*`);
            } catch (e) {
                return say(zack, jid, `❌ *Gagal memperbaiki*\n\n${e instanceof AddcaseError ? e.message : failMsg(e)}`);
            }
        }

        let forceAi = false;
        if (/^--ai\b/i.test(input)) {
            forceAi = true;
            input = input.replace(/^--ai\b\s*/i, '');
        }

        // Sumber kode: teks langsung, lalu file (dikirim atau di-reply), lalu teks yang di-reply
        let code = input;
        let source = null;
        let maxChars;
        if (!code) {
            const found = documentOf(zack, z);
            if (found) {
                await say(zack, jid, `⏳ Membaca file${found.doc.fileName ? ` ${found.doc.fileName}` : ''}...`);
                try {
                    const file = await readDocument(found);
                    code = file.text;
                    source = { name: file.name, kb: file.kb };
                    maxChars = MAX_FILE_CHARS;
                } catch (e) {
                    return say(zack, jid, `❌ ${e.message}`);
                }
            } else {
                code = quotedText(z).trim();
            }
        }
        if (!code) return say(zack, jid, usage(prefix));

        await say(zack, jid, forceAi ? '⏳ Mengonversi kode lewat AI...' : '⏳ Menganalisis dan menyesuaikan kode...');

        let res;
        try {
            res = await addFromSource(code, { forceAi, ...(maxChars ? { maxChars } : {}) });
        } catch (e) {
            return say(zack, jid, `❌ *Gagal menambah command*\n\n${e instanceof AddcaseError ? e.message : failMsg(e)}`);
        }
        return say(zack, jid, summary(res, prefix, source));
    },
};
