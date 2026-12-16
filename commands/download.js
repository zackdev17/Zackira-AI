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

const dl = require('../lib/socialDl.js');
const premium = require('../lib/premium.js');
const { current } = require('../lib/botContext.js');

const COOLDOWN = 20000;
const lastUse = new Map();

const say = (zack, jid, text) => zack.sendMessage(jid, { text }, { quoted: null });

function command({ name, aliases, platform, kind = 'video', description }) {
    const label = platform ? dl.PLATFORMS[platform].label : null;
    return {
        name,
        aliases,
        category: 'media',
        usage: `${name} <link${label ? ' ' + label : ''}>`,
        description,
        ownerOnly: false,
        async execute({ zack, z, jid, raw, prefix }) {
            const words = String(raw || '').trim().split(/\s+/);
            const audio = kind === 'audio' || words.some((w) => /^(audio|mp3)$/i.test(w));
            const url = dl.findUrl(raw) || dl.urlFromMessage(z);

            if (!url) {
                const list = label || Object.values(dl.PLATFORMS).map((p) => p.label).join(', ');
                return say(zack, jid, `*${prefix}${name}* ${description}\n\nKirim: ${prefix}${name} <link>\nAtau reply pesan berisi link dengan ${prefix}${name}\nAudio saja: ${prefix}${name} <link> audio\n\nDidukung: ${list}`);
            }
            if (platform && dl.platformOf(url) !== platform) {
                return say(zack, jid, `❌ Itu bukan link ${label}. Pakai *${prefix}download* untuk situs lain.`);
            }
            if (premium.isPremiumTool('download_media') && !(await premium.hasAccess(zack, z.sender))) {
                return say(zack, jid, '❌ Fitur ini khusus pengguna premium.');
            }

            const key = `${current().id}:${z.sender}`;
            const left = Math.ceil((COOLDOWN - (Date.now() - (lastUse.get(key) || 0))) / 1000);
            if (left > 0) return say(zack, jid, `Tunggu ${left} detik sebelum mengunduh lagi.`);
            lastUse.set(key, Date.now());
            if (lastUse.size > 500) lastUse.delete(lastUse.keys().next().value);

            try {
                await dl.download({ zack, jid, z }, url, audio ? 'audio' : 'video');
            } catch (e) {
                lastUse.delete(key);
                if (!(e instanceof dl.DownloadError)) console.log('[DOWNLOAD] error:', e.stack || e.message);
                await say(zack, jid, `❌ ${e instanceof dl.DownloadError ? e.message : 'Gagal mengunduh. Coba lagi nanti.'}`);
            }
        },
    };
}

module.exports = [
    command({ name: 'download', aliases: ['dl', 'unduh'], description: 'Unduh video / audio dari link sosial media' }),
    command({ name: 'tiktok', aliases: ['tt', 'ttdl'], platform: 'tiktok', description: 'Unduh video TikTok' }),
    command({ name: 'instagram', aliases: ['ig', 'igdl'], platform: 'instagram', description: 'Unduh video / reels Instagram' }),
    command({ name: 'facebook', aliases: ['fb', 'fbdl'], platform: 'facebook', description: 'Unduh video Facebook' }),
    command({ name: 'twitter', aliases: ['x', 'xdl'], platform: 'twitter', description: 'Unduh video dari X (Twitter)' }),
    command({ name: 'soundcloud', aliases: ['sc'], platform: 'soundcloud', kind: 'audio', description: 'Unduh lagu SoundCloud' }),
    command({ name: 'ttmp3', aliases: ['tiktokmp3'], platform: 'tiktok', kind: 'audio', description: 'Ambil audio dari TikTok' }),
];
