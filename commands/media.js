/*
 * ZACKIRA AI - WhatsApp bot with AI, made by ZACK
 * (c) 2026 ZACK. Free and open source.
 *
 * Don't sell this script or re-upload it without my permission.
 * If you modify or share it, keep this header and credit me as the original author.
 * Please don't remove or change the watermark.
 */

/*
 * Command media: fitur yang sudah ada di AI (cari/putar lagu, video, gambar, link)
 * tapi bisa dipakai langsung lewat perintah, tanpa menunggu AI.
 *
 *   .yts <kata kunci>        cari di YouTube (kartu geser, tombol Putar / Video)
 *   .play <judul / link>     kirim lagu (audio) dari YouTube
 *   .video <judul / link>    kirim video dari YouTube
 *   .pinterest <kata kunci>  cari gambar (Pinterest, cadangan Bing)
 *   .cari [situs] <kata>     cari link valid (pinterest, spotify, tiktok, instagram, web)
 *   .cimage <deskripsi>     buat gambar dengan AI (mengikuti aturan premium AI)
 *   .edit <instruksi>        edit gambar (kirim/reply gambar) dengan AI, mis. "ubah warna rambut jadi putih"
 *
 * Mesin dan batasannya sama dengan tool AI (plugins/tools.js): batas durasi,
 * antrean unduhan, dan daftar tool premium.
 */

const crypto = require('crypto');
const ui = require('../lib/interactive.js');
const yt = require('../lib/ytdlp.js');
const cf = require('../lib/cfImage.js');
const imgEdit = require('../lib/imgEdit.js');
const premium = require('../lib/premium.js');
const { findLinks, fetchImage } = require('../lib/linkSearch.js');
const { searchImages } = require('../lib/imageSearch.js');
const { executeTool } = require('../plugins/tools.js');
const { current, getVar } = require('../lib/botContext.js');

const say = (zack, jid, text) => zack.sendMessage(jid, { text }, { quoted: null });
const clipText = (s, n) => String(s || '').slice(0, n);

const fmtDur = (s) => {
    if (!s) return '?';
    const m = Math.floor(s / 60);
    return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
};

// Hanya link YouTube yang diterima, supaya yt-dlp tidak dipakai untuk membuka alamat sembarang.
function isYoutubeUrl(s) {
    try {
        const h = new URL(String(s).trim()).hostname.toLowerCase();
        return /(^|\.)youtube\.com$|^youtu\.be$|(^|\.)youtube-nocookie\.com$/.test(h);
    } catch {
        return false;
    }
}

const usage = (prefix, name, desc, example) => `*${prefix}${name}* ${desc}\n\nContoh:\n${prefix}${name} ${example}`;

// ---------------------------------------------------------------- jeda per pengguna

const lastUse = new Map();

function cooldown(key, sec) {
    const now = Date.now();
    const left = sec * 1000 - (now - (lastUse.get(key) || 0));
    if (left > 0) return Math.ceil(left / 1000);
    lastUse.set(key, now);
    if (lastUse.size > 500) for (const [k, t] of lastUse) if (now - t > 120000) lastUse.delete(k);
    return 0;
}
const release = (key) => lastUse.delete(key);
const keyOf = (z, name) => `${current().id}:${z.sender}:${name}`;

async function runTool(name, args, ctx) {
    const out = await executeTool(name, args, ctx);
    try {
        return JSON.parse(out);
    } catch {
        return { ok: false, error: 'Balasan tool tidak valid.' };
    }
}

// ---------------------------------------------------------------- .yts

function ytCard(v, prefix, i) {
    return {
        title: `Hasil ${i + 1}`,
        body: `*${clipText(v.title, 120)}*\n📺 ${v.channel || '-'}\n⏱️ ${fmtDur(v.duration)}\n🔗 ${v.url}`,
        footer: 'YouTube',
        imageUrl: v.thumbnail,
        buttons: [
            { type: 'reply', label: '🎵 Putar', value: `${prefix}play ${v.url}` },
            { type: 'reply', label: '🎬 Video', value: `${prefix}video ${v.url}` },
        ],
    };
}

const yts = {
    name: 'yts',
    aliases: ['ytsearch'],
    category: 'media',
    usage: 'yts <kata kunci>',
    description: 'Cari video atau lagu di YouTube',
    async execute({ zack, z, jid, raw, prefix }) {
        const q = clipText(raw.trim(), 100);
        if (!q) return say(zack, jid, usage(prefix, 'yts', '<kata kunci>', 'lathi weird genius'));

        // Link YouTube langsung: tawarkan putar/video saja
        if (isYoutubeUrl(q)) {
            return ui.sendButtons(zack, jid, {
                title: 'LINK YOUTUBE',
                text: `Mau diapakan link ini?\n${q}`,
                buttons: [
                    { type: 'reply', label: '🎵 Putar', value: `${prefix}play ${q}` },
                    { type: 'reply', label: '🎬 Video', value: `${prefix}video ${q}` },
                ],
            }).catch(() => say(zack, jid, `Pakai *${prefix}play ${q}* untuk lagu atau *${prefix}video ${q}* untuk video.`));
        }

        const key = keyOf(z, 'yts');
        const left = cooldown(key, 5);
        if (left) return say(zack, jid, `Tunggu ${left} detik sebelum mencari lagi.`);

        let vids;
        try {
            vids = await yt.search(q, 5);
        } catch (e) {
            release(key);
            console.log('[YTS] gagal:', e.message);
            return say(zack, jid, '❌ Pencarian YouTube gagal. Coba lagi sebentar.');
        }
        if (!vids.length) {
            release(key);
            return say(zack, jid, `Tidak ada hasil YouTube untuk "${q}".`);
        }

        if (vids.length >= ui.LIMITS.minCards) {
            try {
                await ui.sendCarousel(zack, jid, {
                    text: `🎧 Hasil pencarian YouTube untuk *${q}*`,
                    footer: 'Geser untuk melihat lainnya ➡️',
                    cards: vids.map((v, i) => ytCard(v, prefix, i)),
                });
                return;
            } catch (e) {
                console.log('[YTS] carousel gagal, kirim teks:', e.message);
            }
        }
        const lines = vids.map((v, i) => `${i + 1}. *${clipText(v.title, 80)}*\n   📺 ${v.channel || '-'} • ⏱️ ${fmtDur(v.duration)}\n   ${v.url}`);
        return say(zack, jid, `🎧 *Hasil YouTube: ${q}*\n\n${lines.join('\n\n')}\n\nPutar lagu: *${prefix}play <link>*\nUnduh video: *${prefix}video <link>*`);
    },
};

// ---------------------------------------------------------------- .play dan .video

function downloader(kind) {
    const tool = kind === 'audio' ? 'send_youtube_audio' : 'send_youtube_video';
    const cmdName = kind === 'audio' ? 'play' : 'video';
    return async function execute({ zack, z, jid, raw, prefix }) {
        const input = clipText(raw.trim(), 200);
        if (!input) {
            return say(zack, jid, usage(prefix, cmdName, kind === 'audio' ? '<judul lagu atau link YouTube>' : '<judul video atau link YouTube>', kind === 'audio' ? 'lathi weird genius' : 'https://youtu.be/xxxx'));
        }
        if (/^https?:\/\//i.test(input) && !isYoutubeUrl(input)) {
            return say(zack, jid, '❌ Link harus dari YouTube (youtube.com atau youtu.be).');
        }

        const key = keyOf(z, cmdName);
        const left = cooldown(key, 20);
        if (left) return say(zack, jid, `Tunggu ${left} detik sebelum meminta ${kind === 'audio' ? 'lagu' : 'video'} lagi.`);

        const r = await runTool(tool, { query_or_url: input }, { zack, jid, z });
        if (!r.ok) {
            release(key);
            return say(zack, jid, `❌ ${clipText(r.error || 'Gagal mengunduh.', 200)}${r.url ? `\n🔗 ${r.url}` : ''}`);
        }
    };
}

const play = {
    name: 'play',
    aliases: ['lagu', 'musik', 'ytmp3'],
    category: 'media',
    usage: 'play <judul lagu / link YouTube>',
    description: 'Cari dan kirim lagu dari YouTube',
    execute: downloader('audio'),
};

const video = {
    name: 'video',
    aliases: ['ytmp4', 'ytv'],
    category: 'media',
    usage: 'video <judul / link YouTube>',
    description: 'Cari dan kirim video dari YouTube',
    execute: downloader('video'),
};

// ---------------------------------------------------------------- .pinterest

// Hasil pencarian disimpan sebentar supaya tombol "Kirim gambar" cukup membawa kode pendek
// (link gambar bisa lebih panjang dari batas id tombol, dan pengguna tidak bisa menyuruh bot membuka link sembarang).
const picks = new Map();
const PICK_TTL = 30 * 60 * 1000;

function rememberPicks(images) {
    const now = Date.now();
    for (const [id, p] of picks) if (p.exp < now) picks.delete(id);
    while (picks.size >= 100) picks.delete(picks.keys().next().value);
    const id = crypto.randomBytes(3).toString('hex');
    picks.set(id, { images, exp: now + PICK_TTL });
    return id;
}

const pinterest = {
    name: 'pinterest',
    aliases: ['pin', 'gambar', 'img'],
    category: 'media',
    usage: 'pinterest <kata kunci>',
    description: 'Cari gambar (Pinterest, cadangan Bing)',
    async execute({ zack, z, jid, raw, prefix }) {
        const input = raw.trim();
        if (!input) return say(zack, jid, usage(prefix, 'pinterest', '<kata kunci>', 'wallpaper anime'));

        // Tombol "Kirim gambar": .pinterest kirim <kode> <nomor>
        const send = input.match(/^kirim\s+([a-f0-9]{6})\s+(\d{1,2})$/i);
        if (send) {
            const entry = picks.get(send[1].toLowerCase());
            const url = entry && entry.exp > Date.now() ? entry.images[parseInt(send[2], 10) - 1] : null;
            if (!url) return say(zack, jid, `Hasil pencarian itu sudah kedaluwarsa. Cari lagi dengan *${prefix}pinterest <kata kunci>*.`);
            try {
                const { buffer } = await fetchImage(url);
                return await zack.sendMessage(jid, { image: buffer }, { quoted: z });
            } catch (e) {
                return say(zack, jid, `❌ Gambar tidak bisa dikirim: ${clipText(e.message, 120)}`);
            }
        }

        const q = clipText(input, 100);
        const key = keyOf(z, 'pinterest');
        const left = cooldown(key, 5);
        if (left) return say(zack, jid, `Tunggu ${left} detik sebelum mencari lagi.`);

        let found;
        try {
            found = await searchImages(q, 8);
        } catch (e) {
            release(key);
            console.log('[PIN] gagal:', e.message);
            return say(zack, jid, '❌ Pencarian gambar gagal. Coba lagi sebentar.');
        }
        const pins = found.results;
        if (!pins.length) {
            release(key);
            return say(zack, jid, `Tidak ada gambar untuk "${q}".`);
        }
        const label = found.provider === 'pinterest' ? 'Pinterest' : 'Bing Images';
        const id = rememberPicks(pins.map((p) => p.image));

        if (pins.length >= ui.LIMITS.minCards) {
            try {
                await ui.sendCarousel(zack, jid, {
                    text: `🔎 Hasil pencarian gambar untuk *${q}* (${label})`,
                    footer: 'Geser untuk melihat lainnya ➡️',
                    cards: pins.map((p, i) => ({
                        title: `Gambar ${i + 1}`,
                        body: clipText(p.author ? `${p.title}\n👤 ${p.author}` : p.title, 300),
                        footer: label,
                        imageUrl: p.thumb,
                        buttons: [
                            { type: 'url', label: found.provider === 'pinterest' ? '📌 Buka Pinterest' : '🔗 Buka sumber', value: p.source },
                            { type: 'reply', label: '🖼️ Kirim gambar', value: `${prefix}pinterest kirim ${id} ${i + 1}` },
                        ],
                    })),
                });
                return;
            } catch (e) {
                console.log('[PIN] carousel gagal, kirim gambar biasa:', e.message);
            }
        }

        let sent = 0;
        for (const p of pins) {
            if (sent >= 3) break;
            try {
                const { buffer } = await fetchImage(p.image);
                await zack.sendMessage(jid, { image: buffer, caption: clipText(p.title, 200) }, { quoted: z });
                sent++;
            } catch {
                /* coba gambar berikutnya */
            }
        }
        if (!sent) {
            release(key);
            return say(zack, jid, '❌ Gambar ditemukan tapi tidak bisa dikirim. Coba kata kunci lain.');
        }
    },
};

// ---------------------------------------------------------------- .cari

const SITES = ['pinterest', 'spotify', 'tiktok', 'instagram'];

const cari = {
    name: 'cari',
    aliases: ['carilink'],
    category: 'media',
    usage: 'cari [pinterest|spotify|tiktok|instagram] <kata kunci>',
    description: 'Cari link valid (sudah dicek hidup)',
    async execute({ zack, z, jid, raw, prefix }) {
        const words = raw.trim().split(/\s+/).filter(Boolean);
        const site = words.length && SITES.includes(words[0].toLowerCase()) ? words.shift().toLowerCase() : 'any';
        const q = clipText(words.join(' '), 100);
        if (!q) {
            return say(zack, jid, `*${prefix}cari* [situs] <kata kunci>\n\nSitus: ${SITES.join(', ')} (kosongkan untuk web umum)\n\nContoh:\n${prefix}cari spotify lagu santai\n${prefix}cari resep nasi goreng`);
        }

        const key = keyOf(z, 'cari');
        const left = cooldown(key, 8);
        if (left) return say(zack, jid, `Tunggu ${left} detik sebelum mencari lagi.`);

        let results;
        try {
            results = await findLinks(q, site, 5);
        } catch (e) {
            release(key);
            console.log('[CARI] gagal:', e.message);
            return say(zack, jid, '❌ Pencarian link gagal. Coba lagi sebentar.');
        }
        if (!results.length) {
            release(key);
            return say(zack, jid, `Tidak ada link valid untuk "${q}"${site !== 'any' ? ` di ${site}` : ''}.`);
        }
        const lines = results.map((r, i) => `${i + 1}. *${clipText(r.title || r.url, 90)}*${r.type ? ` (${r.type})` : ''}\n   ${r.url}`);
        return say(zack, jid, `🔗 *Hasil pencarian: ${q}*${site !== 'any' ? ` (${site})` : ''}\n\n${lines.join('\n\n')}`);
    },
};

// ---------------------------------------------------------------- .cimage

// Model gambar paling paham bahasa Inggris, jadi permintaan diterjemahkan dan diperkaya dulu.
// Kalau AI teks tidak tersedia, deskripsi asli dipakai apa adanya.
async function enrichPrompt(text) {
    const apiKey = getVar('groqkey');
    if (!apiKey) return text;
    try {
        const { groqChat } = require('../lib/groqPool.js');
        const res = await groqChat({
            apiKey,
            models: global.groqModels,
            body: {
                messages: [
                    {
                        role: 'system',
                        content:
                            'Rewrite the user\'s image request as ONE detailed English prompt for an image generation model: subject, style, mood, lighting, colors, composition. Keep the original meaning, do not add text to render in the image. Output only the prompt, at most 60 words.',
                    },
                    { role: 'user', content: text },
                ],
                temperature: 0.7,
                max_tokens: 200,
            },
            timeout: 20000,
        });
        const out = String(res.data.choices[0].message.content || '')
            .replace(/<think>[\s\S]*?<\/think>/gi, '')
            .replace(/^["'\s]+|["'\s]+$/g, '')
            .slice(0, 600);
        return out.length >= 10 ? out : text;
    } catch (e) {
        console.log('[CIMAGE] terjemah prompt gagal, pakai teks asli:', e.message);
        return text;
    }
}

const ORIENTATION = { '--portrait': 'portrait', '--p': 'portrait', '--landscape': 'landscape', '--l': 'landscape', '--square': 'square' };

const cimage = {
    name: 'cimage',
    aliases: ['gambarai', 'buatgambar'],
    category: 'media',
    usage: 'cimage [--portrait|--landscape] <deskripsi>',
    description: 'Buat gambar dengan AI',
    async execute({ zack, z, jid, raw, prefix }) {
        let text = raw.trim();
        let orientation = 'square';
        const flag = text.match(/^(--\w+)\s*/);
        if (flag && ORIENTATION[flag[1].toLowerCase()]) {
            orientation = ORIENTATION[flag[1].toLowerCase()];
            text = text.slice(flag[0].length);
        }
        text = clipText(text.trim(), 400);
        if (text.length < 3) {
            return say(zack, jid, `*${prefix}cimage* [--portrait|--landscape] <deskripsi gambar>\n\nContoh:\n${prefix}cimage kucing astronot di bulan\n${prefix}cimage --landscape pemandangan gunung saat matahari terbit`);
        }

        if (premium.isPremiumTool('generate_image') && !(await premium.hasAccess(zack, z.sender))) {
            return say(zack, jid, 'Fitur ini khusus pengguna premium. Hubungi owner untuk upgrade.');
        }
        if (!cf.cloudflareConfigured()) return say(zack, jid, 'Pembuat gambar AI belum diaktifkan di bot ini. Hubungi owner.');

        const key = keyOf(z, 'cimage');
        const left = cooldown(key, 30);
        if (left) return say(zack, jid, `Tunggu ${left} detik sebelum membuat gambar lagi.`);

        await zack.sendMessage(jid, { react: { text: '🎨', key: z.key } }).catch(() => {});
        const prompt = await enrichPrompt(text);
        const r = await runTool('generate_image', { prompt, orientation, caption: `🎨 ${clipText(text, 200)}` }, { zack, jid, z });
        if (!r.ok) {
            release(key);
            // pesan error tool berisi petunjuk untuk AI, buang bagian itu
            const msg = String(r.error || 'Gagal membuat gambar.').replace(/\.?\s*Jangan ulangi tool ini[\s\S]*$/i, '');
            return say(zack, jid, `❌ ${clipText(msg, 200)}`);
        }
    },
};

// ---------------------------------------------------------------- .edit

const DEFAULT_EDIT_PROMPT = 'ubah warna rambutnya jadi putih';

const edit = {
    name: 'edit',
    aliases: ['editgambar', 'editimg', 'img2img'],
    category: 'media',
    usage: 'edit <instruksi> (kirim / reply gambar)',
    description: 'Edit gambar dengan AI',
    async execute({ zack, z, jid, raw, prefix }) {
        const text = clipText(raw.trim(), 400);
        if (text.length < 3) {
            return say(
                zack,
                jid,
                `*${prefix}edit* <instruksi>\n\nKirim gambar dengan caption *${prefix}edit ...* atau reply gambar dengan *${prefix}edit ...*\n\nContoh:\n${prefix}edit ${DEFAULT_EDIT_PROMPT}\n${prefix}edit hapus background, ganti jadi pantai\n${prefix}edit ubah jadi gaya anime`
            );
        }

        if (premium.isPremiumTool('edit_image') && !(await premium.hasAccess(zack, z.sender))) {
            return say(zack, jid, 'Fitur ini khusus pengguna premium. Hubungi owner untuk upgrade.');
        }

        let image;
        try {
            image = await imgEdit.getMessageImage(zack, z);
        } catch (e) {
            console.log('[EDIT] gagal mengunduh gambar:', e.message);
            return say(zack, jid, '❌ Gambarnya gagal diunduh. Coba kirim ulang.');
        }
        if (!image) {
            return say(zack, jid, `Kirim gambar dengan caption *${prefix}edit <instruksi>*, atau reply sebuah gambar dengan *${prefix}edit <instruksi>*.`);
        }

        const key = keyOf(z, 'edit');
        const left = cooldown(key, 30);
        if (left) return say(zack, jid, `Tunggu ${left} detik sebelum mengedit gambar lagi.`);

        await zack.sendMessage(jid, { react: { text: '🪄', key: z.key } }).catch(() => {});
        const r = await runTool('edit_image', { prompt: text, caption: `🪄 ${clipText(text, 200)}` }, { zack, jid, z, image });
        if (!r.ok) {
            release(key);
            return say(zack, jid, `❌ ${clipText(r.error || 'Gagal mengedit gambar.', 200)}`);
        }
    },
};

module.exports = [yts, play, video, pinterest, cari, cimage, edit];
