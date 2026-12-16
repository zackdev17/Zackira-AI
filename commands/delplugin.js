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
const files = require('../lib/pluginFiles.js');
const loader = require('../lib/pluginLoader.js');

module.exports = {
    name: 'delplugin',
    aliases: ['hapusplugin'],
    category: 'owner',
    usage: 'delplugin <nama>',
    description: 'Hapus plugin dari folder plugins, file dicadangkan dulu (khusus owner utama)',
    ownerOnly: true,
    mainOnly: true,
    async execute({ zack, z, jid, raw, prefix }) {
        const say = (t) => files.say(zack, jid, t);
        if (!(await files.isMainOwner(zack, z.sender))) return say('Perintah ini cuma bisa dipakai owner utama bot.');

        const query = String(raw || '').trim();
        if (!query) return say(`Tulis nama plugin yang mau dihapus, contoh: ${prefix}delplugin cuaca.js\nLihat daftarnya dengan *${prefix}getplugin*.`);
        if (files.unsafeName(query)) return say('Cukup tulis nama plugin-nya saja, tanpa path.');

        const entry = files.find(query);
        if (!entry) return say(`Plugin *${query}* tidak ketemu. Lihat daftarnya dengan *${prefix}getplugin*.`);
        if (files.RESERVED.has(entry.name)) return say(`*${entry.name}* adalah file inti bot dan tidak boleh dihapus lewat chat.`);

        const abs = path.join(files.dir, entry.name);
        if (!files.inside(abs)) return say('File itu berada di luar folder plugins.');

        let backup;
        try {
            backup = files.backupPath(entry.name);
            fs.renameSync(abs, backup);
        } catch (e) {
            return say(`❌ Gagal menghapus: ${String(e.message).slice(0, 120)}`);
        }

        try {
            await loader.reload();
        } catch {}
        return say(`🗑️ Plugin *${entry.name}${entry.isDirectory() ? '/' : ''}* dihapus dan sudah tidak aktif.\nCadangannya ada di plugins/.backup/${path.basename(backup)}`);
    },
};
