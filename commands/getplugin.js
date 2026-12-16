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

const MAX_BYTES = 8 * 1024 * 1024;
const MAX_FILES = 15;
const MIME = { '.js': 'application/javascript', '.cjs': 'application/javascript', '.mjs': 'application/javascript', '.json': 'application/json', '.txt': 'text/plain' };

function listText(prefix) {
    const entries = files.topEntries();
    if (!entries.length) return 'Folder *plugins/* masih kosong.';
    const lines = entries.map((d) => {
        const full = path.join(files.dir, d.name);
        if (d.isDirectory()) return `📁 ${d.name}/ (${files.walk(full).length} file)`;
        return `📄 ${d.name} (${files.kb(fs.statSync(full).size)})`;
    });
    return `*Isi folder plugins (${entries.length})*\n\n${lines.join('\n')}\n\nKetik *${prefix}getplugin <nama>* untuk mengambil filenya.`;
}

async function sendFile(zack, z, jid, abs, label, fileName) {
    const size = fs.statSync(abs).size;
    if (size > MAX_BYTES) {
        await files.say(zack, jid, `Dilewati: ${label} (${files.kb(size)}) lebih dari ${files.kb(MAX_BYTES)}.`);
        return false;
    }
    await zack.sendMessage(
        jid,
        { document: fs.readFileSync(abs), fileName, mimetype: MIME[path.extname(abs).toLowerCase()] || 'application/octet-stream', caption: label },
        { quoted: z }
    );
    return true;
}

module.exports = {
    name: 'getplugin',
    aliases: ['ambilplugin'],
    category: 'owner',
    usage: 'getplugin [nama]',
    description: 'Kirim file plugin dari folder plugins lewat chat (khusus owner utama)',
    ownerOnly: true,
    mainOnly: true,
    async execute({ zack, z, jid, raw, prefix }) {
        if (!(await files.isMainOwner(zack, z.sender))) {
            return files.say(zack, jid, 'Perintah ini cuma bisa dipakai owner utama bot.');
        }

        const query = String(raw || '').trim();
        if (!query) return files.say(zack, jid, listText(prefix));

        if (files.unsafeName(query)) return files.say(zack, jid, 'Cukup tulis nama plugin-nya saja, tanpa path.');

        const entry = files.find(query);
        if (!entry) return files.say(zack, jid, `Plugin *${query}* tidak ketemu.\n\n${listText(prefix)}`);

        const abs = path.join(files.dir, entry.name);
        if (!files.inside(abs)) return files.say(zack, jid, 'File itu berada di luar folder plugins, jadi tidak dikirim.');

        if (entry.isFile()) {
            await sendFile(zack, z, jid, abs, `plugins/${entry.name}`, entry.name);
            return;
        }

        const list = files.walk(abs).filter((rel) => files.inside(path.join(abs, rel)));
        if (!list.length) return files.say(zack, jid, `Folder *${entry.name}* kosong.`);
        const shown = list.slice(0, MAX_FILES);
        await files.say(zack, jid, `Mengirim ${shown.length} file dari folder *${entry.name}/*${list.length > shown.length ? ` (dari ${list.length}, dibatasi ${MAX_FILES})` : ''}...`);
        for (const rel of shown) {
            await sendFile(zack, z, jid, path.join(abs, rel), `plugins/${entry.name}/${rel}`, `${entry.name}-${rel.replace(/\//g, '-')}`);
        }
    },
};
