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

const anime = require('../lib/anime.js');
const premium = require('../lib/premium.js');
const { fetchImage } = require('../lib/linkSearch.js');
const { current } = require('../lib/botContext.js');

const say = (zack, jid, text) => zack.sendMessage(jid, { text }, { quoted: null });

const lastUse = new Map();
function cooldown(key, sec) {
    const now = Date.now();
    const left = sec * 1000 - (now - (lastUse.get(key) || 0));
    if (left > 0) return Math.ceil(left / 1000);
    lastUse.set(key, now);
    if (lastUse.size > 500) for (const [k, t] of lastUse) if (now - t > 60000) lastUse.delete(k);
    return 0;
}

module.exports = {
    name: 'anime',
    aliases: ['animeinfo', 'infoanime'],
    category: 'media',
    usage: 'anime <judul>',
    description: 'Info anime: skor, genre, episode, sinopsis',
    async execute({ zack, z, jid, raw, prefix }) {
        const q = raw.trim().slice(0, 100);
        if (!q) return say(zack, jid, `*${prefix}anime* <judul>\n\nContoh:\n${prefix}anime kuzu no honkai`);
        if (!anime.configured()) return say(zack, jid, '❌ Fitur anime belum aktif. Owner perlu mengisi ANIME_API_KEY di .env.');

        if (premium.isPremiumTool('search_anime') && !(await premium.hasAccess(zack, z.sender))) {
            return say(zack, jid, 'Fitur ini khusus pengguna premium. Hubungi owner untuk upgrade.');
        }
        const left = cooldown(`${current().id}:${z.sender}:anime`, 8);
        if (left) return say(zack, jid, `Tunggu ${left} detik sebelum mencari anime lagi.`);

        let found;
        try {
            found = await anime.find(q);
        } catch (e) {
            lastUse.delete(`${current().id}:${z.sender}:anime`);
            console.log('[ANIME] gagal:', e.message);
            return say(zack, jid, `❌ ${e.message}`);
        }
        if (!found) return say(zack, jid, `Anime "${q}" tidak ditemukan. Coba judul lain atau ejaan yang berbeda.`);

        const { main, others } = found;
        let text = anime.caption(main);
        if (others.length) {
            text += `\n\n🔎 *Hasil lain:*\n${others.map((o, i) => `${i + 1}. ${o.title}${o.score ? ` ⭐${o.score}` : ''}\n   ${o.url}`).join('\n')}\n\nKetik *${prefix}anime <judul lengkap>* untuk detail lengkapnya.`;
        }
        text = text.slice(0, 1800);

        if (main.poster) {
            try {
                const { buffer } = await fetchImage(main.poster);
                return await zack.sendMessage(jid, { image: buffer, caption: text }, { quoted: z });
            } catch (e) {
                console.log('[ANIME] poster gagal, kirim teks:', e.message);
            }
        }
        return zack.sendMessage(jid, { text }, { quoted: z });
    },
};
