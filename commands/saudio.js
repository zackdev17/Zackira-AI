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

const as = require('../lib/audioSticker.js');
const auto = require('../lib/audioStickerAuto.js');

const say = (zack, jid, text) => zack.sendMessage(jid, { text }, { quoted: null });

function helpText(cmd) {
    return (
        `*Stiker Bersuara* 🔊\n\n` +
        `Bikin stiker yang ada suaranya (audio ditanam di dalam stiker).\n\n` +
        `• *Video*: kirim atau reply video dengan *${cmd}*. Suara diambil dari videonya.\n` +
        `• *Foto / stiker + audio*: kirim keduanya (urutan bebas, boleh terpisah), lalu ketik *${cmd}*. ` +
        `Atau reply fotonya dengan *${cmd}*, lalu dalam ${auto.SESSION_SEC} detik kirim voice note / audio. Tidak perlu reply atau caption lagi.\n` +
        `• Tanpa command: bilang saja ke AI, misalnya "buatin stiker audio dari ini".\n` +
        `• Nama pack: *${cmd} Pack|Author*\n` +
        `• Batal: *${cmd} batal*\n\n` +
        `Audio maksimal ${as.MAX_SEC} detik.`
    );
}

const sendHelp = (zack, jid, prefix, withSession) => {
    const cmd = `${prefix}saudio`;
    const buttons = [{ type: 'copy', label: 'Salin format pack', value: `${cmd} NamaPack|Author` }];
    if (withSession) buttons.unshift({ type: 'reply', label: '❌ Batalkan sesi', id: `${cmd} batal` });
    return auto.sendWithButtons(zack, jid, { title: 'STIKER BERSUARA', text: helpText(cmd), footer: 'Audio maks 25 detik', buttons });
};

module.exports = {
    name: 'saudio',
    aliases: ['audiosticker'],
    category: 'umum',
    usage: 'saudio (video) | foto/stiker + audio (terpisah boleh) | saudio Pack|Author | saudio batal',
    description: 'Bikin stiker bersuara (audio ditanam di dalam stiker)',
    ownerOnly: false,
    async execute({ zack, z, jid, raw, prefix }) {
        const cmd = `${prefix}saudio`;
        const key = auto.keyOf(jid, z.sender);
        const arg = String(raw || '').trim();

        if (/^(batal|cancel)$/i.test(arg)) {
            if (!auto.cancel(key)) return say(zack, jid, 'Tidak ada sesi stiker bersuara yang aktif.');
            return say(zack, jid, 'Sesi stiker bersuara dibatalkan.');
        }
        if (/^(help|bantuan|cara|menu)$/i.test(arg)) return sendHelp(zack, jid, prefix, auto.hasSession(key));

        const [p, a] = arg.split('|').map((v) => v.trim());

        let r;
        try {
            r = await auto.run(zack, z, { jid, sender: z.sender, pack: p, author: a });
        } catch (e) {
            if (e instanceof as.StickerError) return say(zack, jid, `❌ ${e.message}`);
            console.log('[SAUDIO] error:', e.stack || e.message);
            return say(zack, jid, '❌ Gagal membuat stiker bersuara. Coba lagi sebentar.');
        }

        switch (r.status) {
            case 'sent':
                return;
            case 'busy':
                return say(zack, jid, 'Masih memproses permintaan sebelumnya, tunggu sebentar ya.');
            case 'waiting-audio':
                return auto.sendWithButtons(zack, jid, {
                    title: 'SESI AKTIF',
                    text:
                        `${r.silentVideo ? 'Video itu tidak punya suara.\n\n' : ''}*Sesi stiker bersuara aktif* (${auto.SESSION_SEC} detik)\n\n` +
                        `Sekarang kirim voice note atau audio. Tidak perlu reply atau caption ${cmd}.`,
                    footer: `Berakhir dalam ${auto.SESSION_SEC} detik`,
                    buttons: [
                        { type: 'reply', label: '❌ Batalkan sesi', id: `${cmd} batal` },
                        { type: 'reply', label: '📖 Cara pakai', id: `${cmd} help` },
                    ],
                });
            case 'waiting-visual':
                return auto.sendWithButtons(zack, jid, {
                    title: 'SESI AKTIF',
                    text:
                        `*Audio sudah diterima* (${auto.SESSION_SEC} detik)\n\n` +
                        `Sekarang kirim foto, stiker, atau video. Tidak perlu reply atau caption ${cmd}.`,
                    footer: `Berakhir dalam ${auto.SESSION_SEC} detik`,
                    buttons: [
                        { type: 'reply', label: '❌ Batalkan sesi', id: `${cmd} batal` },
                        { type: 'reply', label: '📖 Cara pakai', id: `${cmd} help` },
                    ],
                });
            default:
                return sendHelp(zack, jid, prefix, auto.hasSession(key));
        }
    },
};
