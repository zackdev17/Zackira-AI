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
const vm = require('vm');
const files = require('../lib/pluginFiles.js');
const loader = require('../lib/pluginLoader.js');

const ESM_RE = /^\s*(?:import\s[\s\S]*?\sfrom\s|import\s*['"]|export\s+(?:default|const|let|var|function|async|class|\{|\*))/m;
const FORCE_RE = /^(?:timpa|-f|--force)$/i;

function syntaxError(name, code) {
    if (/\.mjs$/i.test(name) || ESM_RE.test(code)) return null;
    try {
        new vm.Script(`(function (exports, require, module, __filename, __dirname) {${code}\n})`, { filename: name });
        return null;
    } catch (e) {
        const line = String(e.stack || '').split('\n').find((l) => l.includes(name)) || '';
        return `${e.message}${line ? ` (${line.trim().replace(/^at\s+/, '')})` : ''}`.slice(0, 200);
    }
}

const usage = (prefix) =>
    `*Tambah / ganti plugin*\n\n` +
    `Kirim file .js dengan caption *${prefix}addplugin*, atau reply file / kode dengan *${prefix}addplugin <nama>*.\n\n` +
    `• ${prefix}addplugin cuaca.js\n• ${prefix}addplugin cuaca.js timpa (ganti yang sudah ada, yang lama dicadangkan)\n\n` +
    `Plugin langsung dimuat. Kalau gagal dimuat, otomatis dibatalkan.`;

module.exports = {
    name: 'addplugin',
    aliases: ['tambahplugin'],
    category: 'owner',
    usage: 'addplugin [nama] [timpa]',
    description: 'Simpan file plugin dari chat ke folder plugins lalu langsung dimuat (khusus owner utama)',
    ownerOnly: true,
    mainOnly: true,
    async execute({ zack, z, jid, args, prefix }) {
        const say = (t) => files.say(zack, jid, t);
        if (!(await files.isMainOwner(zack, z.sender))) return say('Perintah ini cuma bisa dipakai owner utama bot.');

        const force = args.some((a) => FORCE_RE.test(a));
        const nameArg = args.find((a) => !FORCE_RE.test(a)) || '';

        let code = '';
        let docName = '';
        const found = files.documentOf(zack, z);
        if (found) {
            try {
                const file = await files.readDocument(found);
                code = file.text;
                docName = file.name;
            } catch (e) {
                return say(`❌ ${e.message}`);
            }
        } else {
            code = files.quotedText(z).trim();
            if (code && !nameArg) return say(`Reply kode ini dengan *${prefix}addplugin <nama>*, contoh: ${prefix}addplugin halo.js`);
        }
        if (!code) return say(usage(prefix));
        if (code.length > files.MAX_FILE_BYTES) return say(`❌ Kode terlalu besar (maksimal ${files.kb(files.MAX_FILE_BYTES)}).`);

        const picked = files.normalizeName(nameArg || path.basename(docName));
        if (picked.error) return say(`❌ ${picked.error}`);
        const name = picked.name;

        const err = syntaxError(name, code);
        if (err) return say(`❌ Kode punya kesalahan sintaks, tidak disimpan:\n${err}`);

        const target = path.join(files.dir, name);
        const folder = path.join(files.dir, name.replace(/\.(?:c|m)?js$/i, ''));
        const existing = fs.existsSync(target);
        if (fs.existsSync(folder) && fs.statSync(folder).isDirectory()) {
            return say(`❌ Sudah ada plugin berbentuk folder *${path.basename(folder)}/*. Pakai nama lain.`);
        }
        if (existing && !force) return say(`Plugin *${name}* sudah ada. Tambahkan kata *timpa* untuk menggantinya (yang lama dicadangkan):\n${prefix}addplugin ${name} timpa`);
        if (existing && !files.inside(target)) return say('❌ File itu berada di luar folder plugins.');

        let backup = null;
        try {
            fs.mkdirSync(files.dir, { recursive: true });
            if (existing) {
                backup = files.backupPath(name);
                fs.copyFileSync(target, backup);
            }
            const tmp = path.join(files.dir, `.${name}.tmp`);
            fs.writeFileSync(tmp, code.endsWith('\n') ? code : `${code}\n`);
            fs.renameSync(tmp, target);
        } catch (e) {
            return say(`❌ Gagal menyimpan: ${String(e.message).slice(0, 120)}`);
        }

        let list;
        try {
            list = await loader.reload();
        } catch (e) {
            list = [{ key: name, commands: [], tools: [], error: String(e.message || e) }];
        }
        const entry = list.find((p) => p.key === name);
        const loaded = entry && !entry.error;

        if (!loaded) {
            try {
                if (backup) fs.copyFileSync(backup, target);
                else fs.unlinkSync(target);
                await loader.reload();
            } catch {}
            const why = entry && entry.error ? entry.error : 'plugin tidak terdeteksi oleh pemuat';
            return say(`❌ *${name}* gagal dimuat, perubahan dibatalkan${backup ? ' (versi lama dikembalikan)' : ''}.\n${String(why).slice(0, 200)}`);
        }

        const parts = [...entry.commands.map((n) => `${prefix}${n}`), ...entry.tools.map((n) => `tool ${n}`)];
        return say(
            `✅ Plugin *${name}* ${existing ? 'diganti' : 'ditambahkan'} dan sudah aktif.` +
                `${parts.length ? `\n${parts.join(', ')}` : '\n(tidak mendaftarkan command atau tool)'}` +
                `${backup ? `\nVersi lama dicadangkan di plugins/.backup/${path.basename(backup)}` : ''}`
        );
    },
};
