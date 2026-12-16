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
const st = require('../lib/stickerTools.js');
const ui = require('../lib/interactive.js');

const say = (zack, jid, text) => zack.sendMessage(jid, { text }, { quoted: null });

async function sendButtons(zack, jid, { title, text, buttons }) {
    try {
        await ui.sendButtons(zack, jid, { title, text, buttons });
    } catch (e) {
        console.log('[STIKER] pesan tombol gagal, fallback teks:', e.message);
        await say(zack, jid, text);
    }
}

async function execute(mode, name, { zack, z, jid, raw, prefix }) {
    const cmd = `${prefix}${name}`;
    const key = st.keyOf(jid, z.sender);
    const arg = String(raw || '').trim();

    if (/^(batal|cancel)$/i.test(arg)) {
        return say(zack, jid, st.cancel(key, mode) ? 'Sesi dibatalkan.' : 'Tidak ada sesi yang aktif.');
    }
    if (/^(help|bantuan|cara)$/i.test(arg)) {
        return say(
            zack,
            jid,
            mode === 'media'
                ? `*Stiker ke Foto / Video*\n\nReply stiker dengan *${cmd}*. Stiker diam jadi foto, stiker animasi jadi video (tanpa suara).\nBatal: *${cmd} batal*`
                : `*Buat Stiker*\n\nKirim atau reply foto / video dengan *${cmd}*. Video dipotong maksimal ${st.VIDEO_MAX_SEC} detik.\nNama pack: *${cmd} Pack|Author*\nBatal: *${cmd} batal*`
        );
    }

    const [pack, author] = mode === 'media' ? [] : arg.split('|').map((v) => v.trim());

    let r;
    try {
        r = await st.run(zack, z, { jid, sender: z.sender, mode, pack, author });
    } catch (e) {
        if (e instanceof as.StickerError) return say(zack, jid, `❌ ${e.message}`);
        console.log('[STIKER] error:', e.stack || e.message);
        return say(zack, jid, '❌ Gagal memproses media. Coba lagi sebentar.');
    }

    if (r.status === 'busy') return say(zack, jid, 'Masih memproses permintaan sebelumnya, tunggu sebentar ya.');
    if (r.status === 'waiting') {
        return sendButtons(zack, jid, {
            title: 'SESI AKTIF',
            text: `Sekarang kirim ${mode === 'media' ? 'stikernya' : 'foto atau videonya'} (${st.SESSION_SEC} detik). Tidak perlu reply atau caption.`,
            buttons: [
                { type: 'reply', label: '❌ Batalkan sesi', id: `${cmd} batal` },
                { type: 'reply', label: '📖 Cara pakai', id: `${cmd} help` },
            ],
        });
    }
}

module.exports = [
    {
        name: 'sticker',
        aliases: ['stiker', 's'],
        category: 'media',
        usage: 'sticker (kirim/reply foto atau video) | sticker Pack|Author',
        description: 'Ubah foto atau video jadi stiker',
        ownerOnly: false,
        execute: (ctx) => execute('sticker', 'sticker', ctx),
    },
    {
        name: 'tomedia',
        aliases: ['toimg'],
        category: 'media',
        usage: 'tomedia (reply stiker)',
        description: 'Ubah stiker jadi foto atau video',
        ownerOnly: false,
        execute: (ctx) => execute('media', 'tomedia', ctx),
    },
];
