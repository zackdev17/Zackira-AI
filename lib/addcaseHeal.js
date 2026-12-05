/*
 * ZACKIRA AI - WhatsApp bot with AI, made by ZACK
 * (c) 2026 ZACK. Free and open source.
 *
 * Don't sell this script or re-upload it without my permission.
 * If you modify or share it, keep this header and credit me as the original author.
 * Please don't remove or change the watermark.
 */

/*
 * Penanganan error untuk command hasil .addcase.
 *
 * Aturan keamanannya:
 *   - Perbaikan otomatis (pemasangan paket atau tulis ulang kode lewat AI) HANYA
 *     jalan kalau error muncul saat owner utama sendiri yang memakai commandnya.
 *   - Kalau error muncul karena user lain, bot tidak memanggil AI. Pesan error
 *     bisa memuat teks yang ditulis user, dan memasukkannya ke AI yang lalu
 *     menulis ulang kode di server adalah jalan untuk menyusupkan instruksi.
 *     Sebagai gantinya owner dikirimi tombol "Perbaiki otomatis".
 *   - Hanya error yang jenisnya bug kode yang diperbaiki. Error jaringan, API, dan
 *     WhatsApp cuma dilaporkan.
 *   - Dibatasi 3 percobaan per command dan 10 percobaan total per jam. Versi lama
 *     selalu disimpan dan bisa dikembalikan dengan .addcase undo.
 *
 * ADDCASE_AUTO_HEAL=false mematikan perbaikan otomatis (laporan error tetap jalan).
 */

const { resolveNumber } = require('./owner.js');
const { current } = require('./botContext.js');

const WINDOW = 60 * 60 * 1000;
const MAX_PER_COMMAND = 3;
const MAX_TOTAL = 10;
const NOTIFY_GAP = 30 * 60 * 1000;

const lastErrors = new Map(); // nama command -> { name, message, code, stack, at, by }
const attempts = new Map(); // kunci file -> [waktu percobaan]
const notified = new Map(); // nama command -> waktu notifikasi terakhir

const digits = (v) => String(v || '').replace(/[^0-9]/g, '');
const healEnabled = () => String(process.env.ADDCASE_AUTO_HEAL || 'true').toLowerCase() !== 'false';
const isMainOwnerNumber = (n) => !!n && (global.ownerNumbers || []).map(digits).includes(n);
const say = (zack, jid, text) => zack.sendMessage(jid, { text }, { quoted: null });
const engine = () => require('./addcase.js');
const clip = (s, n) => String(s == null ? '' : s).slice(0, n);

// ---------------------------------------------------------------- jenis error

const ENV_CODES = new Set(['ETIMEDOUT', 'ECONNRESET', 'ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'EPIPE', 'ECONNABORTED', 'ERR_NETWORK', 'ENOSPC', 'EACCES', 'EPERM']);
const CODE_ERR_CODES = new Set(['ERR_REQUIRE_ESM', 'ERR_PACKAGE_PATH_NOT_EXPORTED', 'ERR_UNKNOWN_FILE_EXTENSION', 'ERR_MODULE_NOT_FOUND']);
const CODE_ERR_NAMES = new Set(['ReferenceError', 'TypeError', 'SyntaxError', 'RangeError']);

// err boleh berupa Error asli atau objek { name, message, code } yang dicatat sebelumnya.
function classify(err) {
    const msg = String((err && err.message) || err || '');
    const code = err && err.code;
    const nm = (err && err.name) || '';

    const missing = msg.match(/Cannot find module '([^']+)'/);
    if (code === 'MODULE_NOT_FOUND' || missing) {
        const pkg = missing ? require('./addcaseDeps.js').packageOf(missing[1]) : null;
        return pkg ? { heal: true, type: 'module', pkg } : { heal: true, type: 'code' };
    }
    const environmental =
        (err && (err.isAxiosError || err.isBoom || (err.output && err.output.statusCode))) ||
        ENV_CODES.has(code) ||
        /timed? ?out|socket hang up|rate-overlimit|not-authorized|status code \d{3}|forbidden|too many requests/i.test(msg);
    if (environmental) return { heal: false, reason: 'ini error jaringan, API, atau WhatsApp, bukan bug di kodenya' };
    if (CODE_ERR_CODES.has(code) || CODE_ERR_NAMES.has(nm)) return { heal: true, type: 'code' };
    return { heal: false, reason: 'jenis error ini bukan bug kode yang bisa diperbaiki otomatis' };
}

const HINTS = [
    [/(\w+) is not defined/, (m) => `Variabel/fungsi \`${m[1]}\` tidak ada di bot ini. Coba *.addcase fix* atau kirim ulang dengan *.addcase --ai <kode>*.`],
    [/Cannot find module '([^']+)'/, (m) => `Paket \`${m[1]}\` belum terpasang. Jalankan: npm i ${m[1]}`],
    [/reading '(data|users|chats|settings)'/, () => 'Kode ini memakai database bawaan script asalnya (db) yang tidak ada di bot ini.'],
];

function hintFor(msg) {
    for (const [re, fn] of HINTS) {
        const m = msg.match(re);
        if (m) return `\n\n💡 ${fn(m)}`;
    }
    return '';
}

// ---------------------------------------------------------------- catatan dan batas

function remember(name, err, by) {
    const rec = { name: (err && err.name) || 'Error', message: clip(err && err.message, 500), code: err && err.code, stack: clip(err && err.stack, 1500), at: Date.now(), by };
    lastErrors.set(name, rec);
    if (lastErrors.size > 100) lastErrors.delete(lastErrors.keys().next().value);
    return rec;
}

const getLastError = (name) => lastErrors.get(String(name).toLowerCase()) || null;

function allowAttempt(key) {
    const now = Date.now();
    const recent = (attempts.get(key) || []).filter((t) => now - t < WINDOW);
    const total = [...attempts.values()].flat().filter((t) => now - t < WINDOW).length;
    if (recent.length >= MAX_PER_COMMAND || total >= MAX_TOTAL) {
        attempts.set(key, recent);
        return false;
    }
    recent.push(now);
    attempts.set(key, recent);
    return true;
}

// ---------------------------------------------------------------- perbaikan

// Dipakai oleh .addcase fix dan perbaikan otomatis. Hasil: { summary, installed }.
async function repair(key, errInfo) {
    const kind = classify(errInfo);
    if (kind.type === 'module') {
        const r = await engine().installPackages([kind.pkg]);
        return { summary: `Memasang paket ${r.installed.map((p) => `${p.name}@${p.version}`).join(', ')}`, installed: r.installed, warnings: r.warnings };
    }
    return engine().repairWithAi(key, errInfo);
}

async function notifyOwner(ctx, cmd, err, kind) {
    if (!current().isMain || !kind.heal) return;
    const last = notified.get(cmd.name) || 0;
    if (Date.now() - last < NOTIFY_GAP) return;
    const owner = digits((global.ownerNumbers || [])[0]);
    if (!owner) return;
    notified.set(cmd.name, Date.now());
    const jid = `${owner}@s.whatsapp.net`;
    const text =
        `⚠️ Command *.${cmd.name}* error saat dipakai user lain.\n\n${clip(err && err.message, 250)}\n\n` +
        `Bot bisa mencoba memperbaikinya. Kode command dan pesan error ini akan dikirim ke AI, versi lama disimpan dan bisa dikembalikan dengan .addcase undo ${cmd.name}.`;
    try {
        await require('./interactive.js').sendButtons(ctx.zack, jid, {
            title: 'ERROR COMMAND',
            text,
            buttons: [
                { type: 'reply', label: '🔧 Perbaiki otomatis', value: `.addcase fix ${cmd.name}` },
                { type: 'reply', label: '🗑️ Hapus command', value: `.addcase del ${cmd.name}` },
            ],
        });
    } catch {
        await say(ctx.zack, jid, `${text}\n\nKetik *.addcase fix ${cmd.name}* untuk memperbaiki.`).catch(() => {});
    }
}

// Dipanggil dari pembungkus command custom (commandHandler) setiap kali execute() melempar error.
async function onError(ctx, cmd, err) {
    const { zack, z, jid } = ctx;
    const name = cmd.name;
    console.log(`[ADDCASE] error di .${name}: ${String(err && err.stack ? err.stack : err).split('\n').slice(0, 3).join(' | ')}`);

    const number = await resolveNumber(zack, z.sender);
    const mainOwner = isMainOwnerNumber(number);
    remember(name, err, mainOwner ? 'owner' : 'user');
    const kind = classify(err);

    // Bukan owner: tidak ada AI, tidak ada perubahan kode. Owner diberi tahu, user dapat pesan umum.
    if (!mainOwner) {
        notifyOwner(ctx, cmd, err, kind).catch(() => {});
        throw err;
    }

    const msg = clip(err && err.message ? err.message : err, 400);
    const key = cmd.__custom || name;

    if (ctx.__healed || !kind.heal || !healEnabled()) {
        const why = ctx.__healed ? '\n\nSudah dicoba diperbaiki otomatis tapi masih error.' : !kind.heal ? `\n\nTidak diperbaiki otomatis: ${kind.reason}.` : '\n\nPerbaikan otomatis dimatikan (ADDCASE_AUTO_HEAL=false). Pakai *.addcase fix ' + name + '*.';
        await say(zack, jid, `❌ *Error di command .${name}*\n\n${msg}${hintFor(msg)}${why}`);
        return;
    }
    if (!allowAttempt(key)) {
        await say(zack, jid, `❌ *Error di command .${name}*\n\n${msg}\n\nBatas perbaikan otomatis per jam sudah tercapai. Coba lagi nanti, atau pakai *.addcase fix ${name}* / *.addcase undo ${name}*.`);
        return;
    }

    await say(zack, jid, `⚠️ *Error di command .${name}*\n\n${msg}\n\n🔧 Mencoba memperbaiki otomatis...`);
    let res;
    try {
        res = await repair(key, lastErrors.get(name));
    } catch (e) {
        await say(zack, jid, `❌ *Perbaikan otomatis gagal*\n\n${clip(e.message, 500)}${hintFor(msg)}`);
        return;
    }
    const extra = [...(res.installed && res.installed.length ? [`📦 Paket dipasang: ${res.installed.map((p) => `${p.name}@${p.version}`).join(', ')}`] : []), ...(res.warnings || []).map((w) => `⚠️ ${w}`)];
    await say(zack, jid, `✅ *Diperbaiki otomatis*\n\n${clip(res.summary, 300)}${extra.length ? `\n\n${extra.join('\n')}` : ''}\n\nMenjalankan ulang commandnya... (versi lama tersimpan, kembalikan dengan *.addcase undo ${name}*)`);

    const fresh = require('./commandHandler.js').commands.get(name);
    if (!fresh) return;
    return fresh.execute({ ...ctx, __healed: true });
}

module.exports = { onError, repair, classify, getLastError, remember, healEnabled, _state: { lastErrors, attempts, notified } };
