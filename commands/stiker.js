/*
 * ZACKIRA AI - WhatsApp bot with AI, made by ZACK
 * (c) 2026 ZACK. Free and open source.
 *
 * Don't sell this script or re-upload it without my permission.
 * If you modify or share it, keep this header and credit me as the original author.
 * Please don't remove or change the watermark.
 */

const as = require('../lib/audioSticker.js');
const lib = require('../lib/stickerLibrary.js');

const say = (zack, jid, text) => zack.sendMessage(jid, { text }, { quoted: null });
const when = (ts) => (ts ? new Date(ts).toLocaleString('id-ID', { timeZone: process.env.AUTOGC_TZ || 'Asia/Jakarta', hour12: false }) : 'belum pernah');

const base = { category: 'owner', ownerOnly: true, mainOnly: true };

function stickerFrom(zack, z) {
    const { own, quoted } = as.getMedias(zack, z);
    return [quoted, own].find((m) => m && m.kind === 'sticker') || null;
}

const addstiker = {
    ...base,
    name: 'addstiker',
    aliases: ['tambahstiker'],
    usage: 'addstiker [mood] (reply stiker)',
    description: 'Simpan stiker ke koleksi bot supaya dipakai AI saat membalas',
    async execute({ zack, z, jid, args, prefix }) {
        const media = stickerFrom(zack, z);
        if (!media) {
            return say(zack, jid, `Reply stiker yang mau disimpan dengan *${prefix}addstiker <mood>*\nContoh: ${prefix}addstiker ketawa\n\nMood bawaan: ${lib.MOODS.join(', ')}. Nama lain juga boleh.`);
        }
        let buf;
        try {
            as.checkSize(media);
            buf = await media.download();
        } catch (e) {
            return say(zack, jid, `❌ ${e.message || 'Stiker gagal diunduh, coba kirim ulang.'}`);
        }
        let mood = args[0] ? lib.normMood(args[0]) : '';
        if (!mood) {
            const v = await lib.classify(buf).catch(() => ({}));
            mood = v.mood && v.mood !== 'skip' ? v.mood : lib.moodFromEmojis(lib.exifEmojis(buf)) || '';
            if (!mood) return say(zack, jid, `Mood-nya belum bisa ditebak. Tulis manual, contoh: *${prefix}addstiker ketawa*`);
        }
        let r;
        try {
            r = lib.addToCollection(buf, mood);
        } catch (e) {
            return say(zack, jid, `❌ ${e.message}`);
        }
        if (r.duplicate) return say(zack, jid, `Stiker ini sudah ada di koleksi (mood *${r.item.mood}*).`);
        const n = lib.items().filter((i) => i.src === 'koleksi' && i.mood === r.item.mood).length;
        return say(zack, jid, `✅ Disimpan sebagai *${r.item.mood}* (id ${r.item.id}). Koleksi mood ini: ${n}, total koleksi: ${lib.countBy('koleksi')}.`);
    },
};

const liststiker = {
    ...base,
    name: 'liststiker',
    aliases: ['daftarstiker'],
    usage: 'liststiker [mood]',
    description: 'Lihat isi koleksi stiker dan sumber saluran',
    async execute({ zack, jid, args, prefix }) {
        if (args[0]) {
            const mood = lib.normMood(args[0]);
            const list = lib.items().filter((i) => i.mood === mood);
            if (!list.length) return say(zack, jid, `Belum ada stiker dengan mood *${mood}*.`);
            return say(zack, jid, `*Stiker ${mood} (${list.length})*\n\n${list.map((i) => `• ${i.id}  (${i.src})`).join('\n')}\n\nHapus: ${prefix}delstiker <id>`);
        }
        const st = lib.status();
        if (!st.total && !st.sources.length) {
            return say(zack, jid, `Koleksi masih kosong.\n\n• Reply stiker dengan *${prefix}addstiker <mood>*\n• Atau tambah saluran sumber: *${prefix}sumberstiker add <link saluran>*`);
        }
        const moods = Object.entries(st.byMood).map(([m, c]) => `• ${m}: ${c.koleksi} koleksi${c.saluran ? `, ${c.saluran} saluran` : ''}`);
        const srcs = st.sources.map((s, i) => `${i + 1}. ${s.name || s.code || s.jid} (sinkron: ${when(st.lastSync[s.jid])})`);
        return say(
            zack,
            jid,
            `*Koleksi stiker*\nKoleksi: ${st.koleksi} | Dari saluran: ${st.saluran}\n\n${moods.length ? moods.join('\n') : '(belum ada stiker)'}\n\n*Saluran sumber (${st.sources.length})*\n${srcs.length ? srcs.join('\n') : '(belum ada)'}`
        );
    },
};

const delstiker = {
    ...base,
    name: 'delstiker',
    aliases: ['hapusstiker'],
    usage: 'delstiker <id> | delstiker <mood> semua | reply stiker',
    description: 'Hapus stiker dari koleksi',
    async execute({ zack, z, jid, args, prefix }) {
        const target = (args[0] || '').toLowerCase();
        if (!target) {
            const media = stickerFrom(zack, z);
            if (!media) return say(zack, jid, `Tulis id stikernya (lihat di *${prefix}liststiker <mood>*) atau reply stikernya dengan *${prefix}delstiker*.`);
            let buf;
            try {
                buf = await media.download();
            } catch {
                return say(zack, jid, '❌ Stiker gagal diunduh, coba kirim ulang.');
            }
            const id = lib.hashOf(buf).slice(0, 6);
            const gone = lib.removeItems((i) => i.id === id);
            return say(zack, jid, gone.length ? `🗑️ Stiker dihapus dari koleksi (${gone[0].mood}).` : 'Stiker ini tidak ada di koleksi.');
        }
        if (/^[0-9a-f]{6}$/.test(target)) {
            const gone = lib.removeItems((i) => i.id === target);
            return say(zack, jid, gone.length ? `🗑️ Stiker ${target} (${gone[0].mood}) dihapus.` : `Stiker dengan id ${target} tidak ketemu.`);
        }
        const mood = lib.normMood(target);
        const count = lib.items().filter((i) => i.mood === mood).length;
        if (!count) return say(zack, jid, `Tidak ada stiker dengan mood *${mood}*.`);
        if ((args[1] || '').toLowerCase() !== 'semua') return say(zack, jid, `Ada ${count} stiker *${mood}*. Untuk menghapus semuanya ketik:\n${prefix}delstiker ${mood} semua`);
        const gone = lib.removeItems((i) => i.mood === mood);
        return say(zack, jid, `🗑️ ${gone.length} stiker *${mood}* dihapus.`);
    },
};

const sumberstiker = {
    ...base,
    name: 'sumberstiker',
    aliases: ['saluranstiker'],
    usage: 'sumberstiker add <link saluran> | del <no> | list | sync',
    description: 'Atur saluran WhatsApp sebagai sumber stiker cadangan (dipakai kalau koleksi tidak punya yang pas)',
    async execute({ zack, jid, args, prefix }) {
        const sub = (args[0] || 'list').toLowerCase();
        if (sub === 'add' || sub === 'tambah') {
            if (!args[1]) return say(zack, jid, `Tulis link salurannya: *${prefix}sumberstiker add https://whatsapp.com/channel/XXXXXXXX*`);
            try {
                const r = await lib.addSource(zack, args[1]);
                if (r.duplicate) return say(zack, jid, `Saluran *${r.source.name || r.source.jid}* sudah jadi sumber.`);
                return say(zack, jid, `✅ Saluran *${r.source.name || r.source.jid}* ditambahkan.\nKetik *${prefix}sumberstiker sync* untuk mengambil stikernya sekarang.`);
            } catch (e) {
                return say(zack, jid, `❌ ${String(e.message || e).slice(0, 200)}`);
            }
        }
        if (sub === 'del' || sub === 'hapus') {
            const gone = lib.removeSource(parseInt(args[1]));
            return say(zack, jid, gone ? `🗑️ Saluran *${gone.name || gone.code || gone.jid}* dihapus (stiker cache-nya ikut dibuang).` : `Nomor saluran tidak valid. Lihat daftarnya: *${prefix}sumberstiker list*`);
        }
        if (sub === 'sync') {
            if (!lib.sources().length) return say(zack, jid, `Belum ada saluran sumber. Tambah dulu: *${prefix}sumberstiker add <link>*`);
            await say(zack, jid, 'Mengambil stiker dari saluran... (bisa sampai satu menit)');
            const r = await lib.syncChannels(zack);
            const lines = [`✅ Selesai. Saluran: ${r.channels}, stiker baru dibaca: ${r.seen}, ditambahkan: ${r.added}, dilewati: ${r.skipped}.`];
            if (r.errors.length) lines.push(`\nMasalah:\n${[...new Set(r.errors)].slice(0, 4).map((e) => `• ${e}`).join('\n')}`);
            return say(zack, jid, lines.join('\n'));
        }
        const list = lib.sources();
        if (!list.length) return say(zack, jid, `Belum ada saluran sumber.\nTambah: *${prefix}sumberstiker add <link saluran>*`);
        const st = lib.status();
        return say(zack, jid, `*Saluran sumber stiker (${list.length})*\n\n${list.map((s, i) => `${i + 1}. ${s.name || s.code || s.jid}\n   sinkron terakhir: ${when(st.lastSync[s.jid])}`).join('\n')}`);
    },
};

module.exports = [addstiker, liststiker, delstiker, sumberstiker];
