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

const { assertIntact } = require('../lib/guard.js');
const fs = require('fs');
const yt = require('../lib/ytdlp.js');
const { findLinks, fetchImage } = require('../lib/linkSearch.js');
const { searchImages } = require('../lib/imageSearch.js');
const ui = require('../lib/interactive.js');
const { drawWithCode } = require('../lib/sandboxDraw.js');
const cf = require('../lib/cfImage.js');
const imgEdit = require('../lib/imgEdit.js');
const animeApi = require('../lib/anime.js');
const audioAuto = require('../lib/audioStickerAuto.js');
const stickerTools = require('../lib/stickerTools.js');
const social = require('../lib/socialDl.js');
const shopAi = require('../lib/shopAi.js');
const aiCommands = require('../lib/aiCommands.js');
const { renderListCard, renderTableCard } = require('../lib/imageCard.js');

const TOOLS = [
    {
        type: 'function',
        function: {
            name: 'search_links',
            description:
                'Cari link VALID (sudah dicek hidup) dari internet, misalnya Pinterest, Spotify, TikTok, Instagram, atau web umum. ' +
                'Gunakan ini kapan pun user minta link/referensi. Jangan pernah mengarang link sendiri. ' +
                'Untuk YouTube pakai search_youtube.',
            parameters: {
                type: 'object',
                properties: {
                    query: { type: 'string', description: 'Kata kunci pencarian' },
                    site: {
                        type: 'string',
                        enum: ['pinterest', 'spotify', 'tiktok', 'instagram', 'any'],
                        description: 'Situs tujuan. "any" untuk web umum.',
                    },
                    limit: { type: 'integer', description: 'Jumlah hasil (1-8), default 5' },
                },
                required: ['query', 'site'],
            },
        },
    },
    {
        type: 'function',
        function: {
            name: 'search_youtube',
            description: 'Cari video/lagu di YouTube dan kembalikan daftar judul, channel, durasi, dan link valid.',
            parameters: {
                type: 'object',
                properties: {
                    query: { type: 'string' },
                    limit: { type: 'integer', description: 'Jumlah hasil (1-8), default 5' },
                },
                required: ['query'],
            },
        },
    },
    {
        type: 'function',
        function: {
            name: 'send_youtube_audio',
            description:
                'Unduh audio dari YouTube lalu KIRIM sebagai file lagu ke chat user. Gunakan saat user minta file lagu / mp3 / audio. ' +
                'Isi dengan link YouTube, atau judul lagu (akan dicari otomatis).',
            parameters: {
                type: 'object',
                properties: { query_or_url: { type: 'string' } },
                required: ['query_or_url'],
            },
        },
    },
    {
        type: 'function',
        function: {
            name: 'send_youtube_video',
            description:
                'Unduh video dari YouTube (kualitas sedang) lalu KIRIM sebagai file video ke chat user. ' +
                'Isi dengan link YouTube, atau judul video (akan dicari otomatis).',
            parameters: {
                type: 'object',
                properties: { query_or_url: { type: 'string' } },
                required: ['query_or_url'],
            },
        },
    },
    {
        type: 'function',
        function: {
            name: 'send_image',
            description:
                'KIRIM gambar ke chat user dari URL gambar langsung atau dari halaman (misalnya link pin Pinterest). ' +
                'Untuk gambar Pinterest: panggil search_pinterest dulu, lalu kirim salah satu "image" hasilnya ke sini.',
            parameters: {
                type: 'object',
                properties: {
                    url: { type: 'string' },
                    caption: { type: 'string', description: 'Keterangan singkat (opsional)' },
                },
                required: ['url'],
            },
        },
    },
    {
        type: 'function',
        function: {
            name: 'draw_image',
            description:
                'GAMBAR sendiri dengan KODE canvas lalu kirim sebagai PNG ke user (ilustrasi vektor: pemandangan, karakter/kartun, hewan, logo, ikon, poster, kartu ucapan, pola, diagram, grafik, dll). ' +
                'Tulis HANYA badan kode JavaScript. Kanvas sudah dibuat berukuran W x H (default 1024x1024). Tersedia: ctx (CanvasRenderingContext2D lengkap), W, H, ' +
                'rect(x,y,w,h,fill,radius,stroke,lw), circle(x,y,r,fill,stroke,lw), ellipse(x,y,rx,ry,fill,rotation), line(x1,y1,x2,y2,color,lw), poly([[x,y],...],fill,stroke,lw), ' +
                'grad(x0,y0,x1,y1,[[0,c1],[1,c2]]) dan rgrad(x0,y0,r0,x1,y1,r1,stops) untuk gradien (dipakai sebagai nilai fill), ' +
                'text(str,x,y,{size,bold,color,align}), wrap(str,x,y,maxW,lineH,{size,bold,color}), rand(), Math. ' +
                'Dilarang: require/import/fetch/process/eval/Function, gambar eksternal, emoji. Urutan: latar dulu (rect(0,0,W,H,...)), lalu objek dari belakang ke depan; pakai gradien, bayangan (ctx.shadowBlur), dan komposisi yang jelas. ' +
                'Bukan untuk daftar/tabel (pakai send_list_image / send_table_image). Kalau hasil error, perbaiki kodenya lalu panggil lagi.',
            parameters: {
                type: 'object',
                properties: {
                    code: { type: 'string', description: 'Kode JavaScript untuk menggambar di ctx (tanpa tanda ``` )' },
                    width: { type: 'integer', description: 'Lebar px (256-2048, default 1024)' },
                    height: { type: 'integer', description: 'Tinggi px (256-2048, default 1024)' },
                    caption: { type: 'string', description: 'Keterangan singkat (opsional)' },
                },
                required: ['code'],
            },
        },
    },
    {
        type: 'function',
        function: {
            name: 'send_list_image',
            description:
                'KIRIM daftar / langkah-langkah / checklist / ringkasan sebagai GAMBAR (infografis rapi). Pakai kalau user minta daftar/list/langkah "dalam bentuk gambar" ' +
                'atau info yang enak disimpan/dibagikan. Teks tepat 100% seperti yang kamu isi (tidak diacak AI).',
            parameters: {
                type: 'object',
                properties: {
                    title: { type: 'string', description: 'Judul gambar' },
                    subtitle: { type: 'string', description: 'Subjudul (opsional)' },
                    items: {
                        type: 'array',
                        description: 'Item daftar (maks 24)',
                        items: {
                            type: 'object',
                            properties: {
                                title: { type: 'string', description: 'Judul item (singkat)' },
                                description: { type: 'string', description: 'Penjelasan item (opsional)' },
                            },
                            required: ['title'],
                        },
                    },
                    numbered: { type: 'boolean', description: 'true = bernomor (default), false = titik' },
                    theme: { type: 'string', enum: ['dark', 'light', 'green', 'sunset'], description: 'Tema warna (default dark)' },
                    caption: { type: 'string' },
                },
                required: ['title', 'items'],
            },
        },
    },
    {
        type: 'function',
        function: {
            name: 'send_table_image',
            description:
                'KIRIM tabel (perbandingan, jadwal, harga, data) sebagai GAMBAR. Pakai kalau user minta tabel "dalam bentuk gambar". Maks 6 kolom dan 40 baris.',
            parameters: {
                type: 'object',
                properties: {
                    title: { type: 'string' },
                    subtitle: { type: 'string' },
                    columns: { type: 'array', description: 'Nama kolom', items: { type: 'string' } },
                    rows: {
                        type: 'array',
                        description: 'Baris tabel; tiap baris adalah array teks sesuai urutan kolom',
                        items: { type: 'array', items: { type: 'string' } },
                    },
                    theme: { type: 'string', enum: ['dark', 'light', 'green', 'sunset'] },
                    caption: { type: 'string' },
                },
                required: ['title', 'columns', 'rows'],
            },
        },
    },
    {
        type: 'function',
        function: {
            name: 'download_media',
            description:
                'Unduh lalu kirim video atau audio dari LINK TikTok, Instagram, Facebook, X/Twitter, Pinterest, SoundCloud, Reddit, Vimeo, Dailymotion, Twitch clip, Snapchat, atau YouTube. ' +
                'Butuh link asli dari user (di pesan ini atau pesan yang di-reply). Jangan pernah mengarang link.',
            parameters: {
                type: 'object',
                properties: {
                    url: { type: 'string', description: 'Link dari user. Kosongkan kalau linknya ada di pesan yang di-reply.' },
                    type: { type: 'string', enum: ['video', 'audio'], description: 'audio kalau user hanya minta suara / mp3' },
                },
                required: [],
            },
        },
    },
    {
        type: 'function',
        function: {
            name: 'create_sticker',
            description:
                'Ubah FOTO atau VIDEO menjadi stiker biasa (tanpa suara). Bahan diambil OTOMATIS dari pesan ini, pesan yang di-reply, atau yang baru dikirim user. ' +
                'Kalau belum ada, sesi menunggu dibuka. Jangan minta URL. Untuk stiker yang ada suaranya pakai create_audio_sticker.',
            parameters: {
                type: 'object',
                properties: {
                    pack: { type: 'string', description: 'Nama pack stiker (opsional)' },
                    author: { type: 'string', description: 'Nama author stiker (opsional)' },
                },
                required: [],
            },
        },
    },
    {
        type: 'function',
        function: {
            name: 'sticker_to_media',
            description:
                'Ubah STIKER menjadi foto (stiker diam) atau video tanpa suara (stiker animasi). Stikernya diambil OTOMATIS dari pesan yang di-reply atau yang baru dikirim user. ' +
                'Kalau belum ada, sesi menunggu dibuka. Jangan minta URL.',
            parameters: { type: 'object', properties: {}, required: [] },
        },
    },
    {
        type: 'function',
        function: {
            name: 'create_audio_sticker',
            description:
                'BUAT stiker bersuara (stiker yang ada suaranya) LANGSUNG tanpa command. Pakai saat user minta stiker audio / stiker bersuara / stiker ada suaranya, ' +
                'atau minta menggabungkan gambar/stiker dengan audio/voice note. Bahan diambil OTOMATIS: foto/stiker/video dari pesan ini, dari pesan yang di-reply, ' +
                'atau yang baru dikirim user, dan voice note/audio-nya (boleh dikirim terpisah, urutan bebas). Video yang ada suaranya cukup sendiri. ' +
                'Kalau baru ada salah satu bagian, sesi menunggu dibuka dan bagian berikutnya otomatis digabung. Jangan minta URL atau file.',
            parameters: {
                type: 'object',
                properties: {
                    pack: { type: 'string', description: 'Nama pack stiker (opsional, bawaannya nama bot)' },
                    author: { type: 'string', description: 'Nama author stiker (opsional, bawaannya nama author bot)' },
                },
                required: [],
            },
        },
    },
    {
        type: 'function',
        function: {
            name: 'search_pinterest',
            description:
                'Cari gambar di Pinterest, kembalikan daftar gambar (title, image, source). Pakai kalau kamu perlu memilih / mengirim SATU gambar (lalu panggil send_image). ' +
                'Kalau user cuma mau melihat-lihat banyak gambar, pakai send_pinterest.',
            parameters: {
                type: 'object',
                properties: {
                    query: { type: 'string', description: 'Kata kunci, mis. "kucing lucu"' },
                    limit: { type: 'integer', description: 'Jumlah hasil (1-10), default 5' },
                },
                required: ['query'],
            },
        },
    },
    {
        type: 'function',
        function: {
            name: 'send_pinterest',
            description:
                'Cari gambar di Pinterest lalu KIRIM hasilnya sebagai carousel kartu geser (tiap kartu ada gambar + tombol "Buka Pinterest" dan "Kirim gambar"). ' +
                'Pakai saat user minta gambar / foto / wallpaper / referensi visual.',
            parameters: {
                type: 'object',
                properties: {
                    query: { type: 'string' },
                    count: { type: 'integer', description: 'Jumlah kartu (2-10), default 8' },
                },
                required: ['query'],
            },
        },
    },
    {
        type: 'function',
        function: {
            name: 'send_youtube_carousel',
            description:
                'Cari di YouTube lalu KIRIM hasilnya sebagai carousel kartu geser (thumbnail + judul + tombol "Kirim audio" dan "Tonton"). ' +
                'Pakai saat user minta DICARIKAN lagu/video untuk dipilih. Kalau user langsung minta file, pakai send_youtube_audio / send_youtube_video.',
            parameters: {
                type: 'object',
                properties: {
                    query: { type: 'string' },
                    count: { type: 'integer', description: 'Jumlah kartu (2-8), default 5' },
                },
                required: ['query'],
            },
        },
    },
    {
        type: 'function',
        function: {
            name: 'send_buttons',
            description:
                'KIRIM pesan dengan tombol interaktif (maks 5). Pakai untuk menawarkan 2-4 pilihan/aksi cepat (mis. Ya/Tidak, pilih format), ' +
                'tombol link, tombol salin teks (kode/nomor), atau tombol telepon. Bisa disertai gambar di atasnya.',
            parameters: {
                type: 'object',
                properties: {
                    text: { type: 'string', description: 'Isi pesan' },
                    buttons: {
                        type: 'array',
                        description: 'Daftar tombol (maks 5).',
                        items: {
                            type: 'object',
                            properties: {
                                type: {
                                    type: 'string',
                                    enum: ['reply', 'url', 'copy', 'call'],
                                    description:
                                        'reply = user menekan lalu teks "value" dikirim sebagai pesan user (untuk pilihan/aksi lanjutan); ' +
                                        'url = buka link; copy = salin teks; call = telepon.',
                                },
                                label: { type: 'string', description: 'Teks di tombol, maks 25 karakter' },
                                value: {
                                    type: 'string',
                                    description: 'reply: teks pesan yang dikirim saat ditekan (default = label); url: link https; copy: teks yang disalin; call: nomor telepon',
                                },
                            },
                            required: ['type', 'label'],
                        },
                    },
                    title: { type: 'string', description: 'Judul kecil di atas pesan (opsional)' },
                    footer: { type: 'string', description: 'Teks kecil di bawah (opsional)' },
                    image_url: { type: 'string', description: 'Link gambar untuk header (opsional)' },
                },
                required: ['text', 'buttons'],
            },
        },
    },
    {
        type: 'function',
        function: {
            name: 'send_list',
            description:
                'KIRIM menu pilihan (daftar yang terbuka saat tombol ditekan, maks 10 baris). Pakai kalau pilihan lebih dari 4 atau butuh deskripsi per pilihan. ' +
                'Saat user memilih, "id" baris itu (default = title) dikirim sebagai pesan user.',
            parameters: {
                type: 'object',
                properties: {
                    text: { type: 'string', description: 'Isi pesan' },
                    button_label: { type: 'string', description: 'Teks tombol pembuka daftar, mis. "Pilih menu" (maks 25 karakter)' },
                    rows: {
                        type: 'array',
                        description: 'Baris pilihan (maks 10)',
                        items: {
                            type: 'object',
                            properties: {
                                title: { type: 'string', description: 'Maks 24 karakter' },
                                description: { type: 'string', description: 'Maks 72 karakter (opsional)' },
                                id: { type: 'string', description: 'Teks yang dikirim saat dipilih (default = title)' },
                            },
                            required: ['title'],
                        },
                    },
                    section_title: { type: 'string', description: 'Judul grup pilihan (opsional)' },
                    title: { type: 'string' },
                    footer: { type: 'string' },
                    image_url: { type: 'string' },
                },
                required: ['text', 'button_label', 'rows'],
            },
        },
    },
    {
        type: 'function',
        function: {
            name: 'send_carousel',
            description:
                'KIRIM carousel kartu geser (2-10 kartu). Tiap kartu punya gambar, teks, dan 1-2 tombol. Pakai untuk menampilkan beberapa item sejenis ' +
                '(produk, tempat, rekomendasi). Untuk gambar Pinterest pakai send_pinterest, untuk YouTube pakai send_youtube_carousel.',
            parameters: {
                type: 'object',
                properties: {
                    text: { type: 'string', description: 'Teks pembuka di atas carousel' },
                    footer: { type: 'string' },
                    cards: {
                        type: 'array',
                        items: {
                            type: 'object',
                            properties: {
                                title: { type: 'string', description: 'Judul kartu' },
                                body: { type: 'string', description: 'Teks kartu' },
                                image_url: { type: 'string', description: 'Link gambar kartu (wajib)' },
                                footer: { type: 'string' },
                                buttons: { type: 'array', description: '1-2 tombol, format sama seperti send_buttons', items: { type: 'object' } },
                            },
                            required: ['body', 'image_url', 'buttons'],
                        },
                    },
                },
                required: ['cards'],
            },
        },
    },
    {
        type: 'function',
        function: {
            name: 'send_location',
            description: 'KIRIM lokasi (pin peta) ke chat user. Pakai kalau user minta lokasi suatu tempat dan kamu tahu koordinatnya.',
            parameters: {
                type: 'object',
                properties: {
                    latitude: { type: 'number' },
                    longitude: { type: 'number' },
                    name: { type: 'string', description: 'Nama tempat' },
                    address: { type: 'string', description: 'Alamat (opsional)' },
                },
                required: ['latitude', 'longitude'],
            },
        },
    },
];

let activeDownloads = 0;
const MAX_ACTIVE = 2;

const fmtDur = (s) => {
    if (!s) return '?';
    const m = Math.floor(s / 60);
    return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
};
const safeName = (s) => String(s || 'file').replace(/[\\/:*?"<>|]/g, '').trim().slice(0, 80) || 'file';

async function resolveYoutubeUrl(input) {
    if (yt.isUrl(input)) return input.trim();
    const res = await yt.search(input, 1);
    if (!res.length) throw new Error('Video tidak ditemukan di YouTube');
    return res[0].url;
}

async function sendYoutube(kind, input, ctx) {
    if (activeDownloads >= MAX_ACTIVE) {
        return { ok: false, error: 'Bot lagi sibuk mengunduh file lain, coba lagi sebentar lagi.' };
    }
    activeDownloads++;
    let filePath = null;
    try {
        const url = await resolveYoutubeUrl(input);
        const meta = await yt.info(url);
        const maxMin = global.maxMediaMinutes || 15;
        if (meta.isLive) return { ok: false, error: 'Itu siaran langsung, tidak bisa diunduh.' };
        if (meta.duration > maxMin * 60) {
            return { ok: false, error: `Durasi ${fmtDur(meta.duration)} melebihi batas ${maxMin} menit.`, title: meta.title, url };
        }

        await ctx.zack.sendMessage(
            ctx.jid,
            { text: `⏳ Lagi menyiapkan ${kind === 'audio' ? 'lagu' : 'video'} *${meta.title}* (${fmtDur(meta.duration)})...` },
            { quoted: ctx.z }
        );

        const file = await yt.download(url, kind);
        filePath = file.path;
        const name = safeName(meta.title);

        if (kind === 'audio') {
            if (file.ext === 'mp3' || file.ext === 'm4a') {
                await ctx.zack.sendMessage(
                    ctx.jid,
                    {
                        audio: { url: file.path },
                        mimetype: file.ext === 'mp3' ? 'audio/mpeg' : 'audio/mp4',
                        fileName: `${name}.${file.ext}`,
                    },
                    { quoted: ctx.z }
                );
            } else {
                await ctx.zack.sendMessage(
                    ctx.jid,
                    { document: { url: file.path }, mimetype: 'audio/' + file.ext, fileName: `${name}.${file.ext}` },
                    { quoted: ctx.z }
                );
            }
        } else {
            await ctx.zack.sendMessage(
                ctx.jid,
                { video: { url: file.path }, mimetype: 'video/mp4', caption: meta.title },
                { quoted: ctx.z }
            );
        }
        return { ok: true, sent: kind, title: meta.title, channel: meta.channel, url };
    } finally {
        activeDownloads--;
        if (filePath) yt.cleanup(filePath);
    }
}


const okSent = (kind, extra = {}) => JSON.stringify({ ok: true, sent: kind, quiet: true, ...extra });

const btn = (b) => ({ type: b?.type, label: b?.label, value: b?.value });

async function sendPinterestCarousel(query, count, ctx) {
    const n = Math.min(Math.max(parseInt(count) || 8, 2), 10);
    const { provider, results: pins } = await searchImages(query, n);
    if (!pins.length) return JSON.stringify({ ok: false, error: `Tidak ada gambar untuk "${query}"` });
    const label = provider === 'pinterest' ? 'Pinterest' : 'Bing Images';
    const cards = pins.map((p, i) => ({
        title: `Gambar ${i + 1}`,
        body: p.author ? `${p.title}\n👤 ${p.author}` : p.title,
        footer: label,
        imageUrl: p.thumb,
        buttons: [
            { type: 'url', label: provider === 'pinterest' ? '📌 Buka Pinterest' : '🔗 Buka sumber', value: p.source },
            { type: 'reply', label: '🖼️ Kirim gambar', value: `kirim gambar pinterest ini: ${p.image}` },
        ],
    }));
    try {
        const r = await ui.sendCarousel(ctx.zack, ctx.jid, {
            text: `🔎 Hasil pencarian gambar untuk *${query}* (${label})`,
            footer: 'Geser untuk melihat lainnya ➡️',
            cards,
        });
        return okSent('carousel', { cards: r.cards, query });
    } catch (e) {
        console.log('[TOOL send_pinterest] carousel gagal, kirim gambar biasa:', e.message);
        let sent = 0;
        for (const p of pins) {
            if (sent >= 3) break;
            try {
                const img = await fetchImage(p.image);
                await ctx.zack.sendMessage(ctx.jid, { image: img.buffer, caption: p.title }, { quoted: ctx.z });
                sent++;
            } catch {}
        }
        if (!sent) throw new Error(`Gambar ditemukan tapi tidak bisa dikirim: ${e.message}`);
        return JSON.stringify({ ok: true, sent: 'image', note: `${sent} gambar sudah terkirim (carousel tidak tersedia). Balas singkat saja.` });
    }
}

async function sendYoutubeCarousel(query, count, ctx) {
    const n = Math.min(Math.max(parseInt(count) || 5, 2), 8);
    const vids = await yt.search(query, n);
    if (!vids.length) return JSON.stringify({ ok: false, error: `Tidak ada hasil YouTube untuk "${query}"` });
    const cards = vids.map((v, i) => ({
        title: `Hasil ${i + 1}`,
        body: `*${v.title}*\n📺 ${v.channel || '-'}\n⏱️ ${fmtDur(v.duration)}`,
        footer: 'YouTube',
        imageUrl: v.thumbnail,
        buttons: [
            { type: 'reply', label: '🎵 Kirim audio', value: `kirim file audio dari link ini: ${v.url}` },
            { type: 'url', label: '▶️ Tonton', value: v.url },
        ],
    }));
    const r = await ui.sendCarousel(ctx.zack, ctx.jid, {
        text: `🎧 Hasil pencarian YouTube untuk *${query}*`,
        footer: 'Geser untuk melihat lainnya ➡️',
        cards,
    });
    return okSent('carousel', { cards: r.cards, query });
}

let activeEdits = 0;
const MAX_EDITS = 2;

async function editUserImage(args, ctx) {
    const prompt = String(args.prompt || '').trim();
    if (prompt.length < 3) return { ok: false, error: 'Instruksi edit kosong.' };
    if (activeEdits >= MAX_EDITS) return { ok: false, error: 'Bot lagi sibuk mengedit gambar lain, coba lagi sebentar lagi.' };
    activeEdits++;
    try {
        let input = ctx.image;
        if (!input) {
            try {
                input = await imgEdit.getMessageImage(ctx.zack, ctx.z);
            } catch (e) {
                console.log('[TOOL edit_image] gagal mengunduh gambar:', e.message);
                return { ok: false, error: 'Gambar dari user gagal diunduh.', hint: 'Minta user mengirim ulang gambarnya.' };
            }
        }
        if (!input) {
            return { ok: false, error: 'Tidak ada gambar untuk diedit.', hint: 'Minta user mengirim gambar bersama instruksinya, atau me-reply gambar lalu menulis instruksi editnya.' };
        }

        await ctx.zack.sendMessage(ctx.jid, { text: '⏳ Lagi mengedit gambarmu, biasanya 20-60 detik...' }, { quoted: ctx.z }).catch(() => {});
        let out;
        try {
            out = await imgEdit.editImage(input, prompt);
        } catch (e) {
            return { ok: false, error: e.message, hint: 'Jangan ulangi tool ini. Sampaikan singkat ke user bahwa edit gambar gagal.' };
        }
        await ctx.zack.sendMessage(
            ctx.jid,
            { image: out.buffer, caption: args.caption ? String(args.caption).slice(0, 900) : undefined },
            { quoted: ctx.z }
        );
        return { ok: true, sent: 'image', note: 'Gambar hasil edit sudah terkirim. Balas singkat saja.' };
    } finally {
        activeEdits--;
    }
}

async function executeTool(name, args, ctx) {
    assertIntact();
    if (shopAi.isShopTool(name)) return shopAi.run(name, args, ctx);
    if (aiCommands.isTool(name)) return aiCommands.run(name, args, ctx);
    if (require('../lib/pluginLoader.js').hasTool(name)) return require('../lib/pluginLoader.js').runTool(name, args, ctx);
    try {
        switch (name) {
            case 'search_links': {
                const results = await findLinks(String(args.query || ''), args.site || 'any', args.limit);
                if (!results.length) return JSON.stringify({ ok: true, results: [], note: 'Tidak ada link valid yang ditemukan.' });
                return JSON.stringify({ ok: true, results });
            }
            case 'search_youtube': {
                const results = await yt.search(String(args.query || ''), args.limit);
                return JSON.stringify({
                    ok: true,
                    results: results.map((r) => ({ ...r, duration: fmtDur(r.duration) })),
                });
            }
            case 'send_youtube_audio':
                return JSON.stringify(await sendYoutube('audio', String(args.query_or_url || ''), ctx));
            case 'send_youtube_video':
                return JSON.stringify(await sendYoutube('video', String(args.query_or_url || ''), ctx));
            case 'send_image': {
                const { buffer } = await fetchImage(String(args.url || ''));
                await ctx.zack.sendMessage(
                    ctx.jid,
                    { image: buffer, caption: args.caption ? String(args.caption) : undefined },
                    { quoted: ctx.z }
                );
                return JSON.stringify({ ok: true, sent: 'image' });
            }
            case 'generate_image': {
                let img;
                try {
                    img = await cf.generateImage(args.prompt, { orientation: args.orientation });
                } catch (e) {
                    throw new Error(`${e.message}. Jangan ulangi tool ini; sebagai gantinya gunakan draw_image (gambar vektor via kode) atau jelaskan singkat ke user.`);
                }
                await ctx.zack.sendMessage(
                    ctx.jid,
                    { image: img.buffer, caption: args.caption ? String(args.caption).slice(0, 900) : undefined },
                    { quoted: ctx.z }
                );
                return JSON.stringify({ ok: true, sent: 'image', note: 'Gambar AI sudah terkirim. Balas singkat saja.' });
            }
            case 'search_anime':
            case 'browse_anime':
                return JSON.stringify(await animeTool(name, args));
            case 'edit_image':
                return JSON.stringify(await editUserImage(args, ctx));
            case 'draw_image': {
                let img;
                try {
                    img = await drawWithCode({ code: args.code, width: args.width, height: args.height });
                } catch (e) {
                    throw new Error(`${e.message}. Perbaiki kodenya lalu panggil draw_image lagi (maks 1-2 kali), atau jelaskan singkat ke user.`);
                }
                await ctx.zack.sendMessage(
                    ctx.jid,
                    { image: img.buffer, caption: args.caption ? String(args.caption).slice(0, 900) : undefined },
                    { quoted: ctx.z }
                );
                return JSON.stringify({ ok: true, sent: 'image', note: 'Gambar sudah terkirim. Balas singkat saja, jangan menulis ulang kodenya.' });
            }
            case 'send_list_image': {
                const { buffer } = renderListCard({ title: args.title, subtitle: args.subtitle, items: args.items, numbered: args.numbered, theme: args.theme });
                await ctx.zack.sendMessage(ctx.jid, { image: buffer, caption: args.caption ? String(args.caption).slice(0, 900) : undefined }, { quoted: ctx.z });
                return JSON.stringify({ ok: true, sent: 'image', note: 'Gambar daftar sudah terkirim. Jangan tulis ulang isinya.' });
            }
            case 'send_table_image': {
                const { buffer } = renderTableCard({ title: args.title, subtitle: args.subtitle, columns: args.columns, rows: args.rows, theme: args.theme });
                await ctx.zack.sendMessage(ctx.jid, { image: buffer, caption: args.caption ? String(args.caption).slice(0, 900) : undefined }, { quoted: ctx.z });
                return JSON.stringify({ ok: true, sent: 'image', note: 'Gambar tabel sudah terkirim. Jangan tulis ulang isinya.' });
            }
            case 'download_media': {
                const url = social.findUrl(args.url) || social.urlFromMessage(ctx.z);
                if (!url) return JSON.stringify({ ok: false, error: 'Belum ada link yang didukung.', hint: 'Minta user mengirim linknya.' });
                try {
                    const r = await social.download(ctx, url, args.type === 'audio' ? 'audio' : 'video');
                    return JSON.stringify({ ok: true, sent: r.kind, platform: r.platform, count: r.count, note: 'Sudah terkirim. Balas singkat saja.' });
                } catch (e) {
                    if (!(e instanceof social.DownloadError)) console.log('[DOWNLOAD] tool error:', e.stack || e.message);
                    return JSON.stringify({ ok: false, error: e instanceof social.DownloadError ? e.message : 'Gagal mengunduh.', hint: 'Jangan ulangi. Sampaikan ke user.' });
                }
            }
            case 'create_sticker':
                return JSON.stringify(await stickerTools.runFromAi(ctx, 'sticker', args));
            case 'sticker_to_media':
                return JSON.stringify(await stickerTools.runFromAi(ctx, 'media'));
            case 'create_audio_sticker':
                return JSON.stringify(await audioAuto.runFromAi(ctx, args));
            case 'search_pinterest': {
                const { results } = await searchImages(String(args.query || ''), args.limit || 5);
                return JSON.stringify({
                    ok: true,
                    results: results.map((r) => ({ title: r.title, image: r.image, source: r.source })),
                    note: results.length ? undefined : 'Tidak ada hasil.',
                });
            }
            case 'send_pinterest':
                return await sendPinterestCarousel(String(args.query || ''), args.count, ctx);
            case 'send_youtube_carousel':
                return await sendYoutubeCarousel(String(args.query || ''), args.count, ctx);
            case 'send_buttons': {
                const r = await ui.sendButtons(ctx.zack, ctx.jid, {
                    text: args.text,
                    title: args.title,
                    footer: args.footer,
                    imageUrl: args.image_url,
                    buttons: (Array.isArray(args.buttons) ? args.buttons : []).map(btn),
                });
                return okSent('buttons', r);
            }
            case 'send_list': {
                const r = await ui.sendList(ctx.zack, ctx.jid, {
                    text: args.text,
                    title: args.title,
                    footer: args.footer,
                    imageUrl: args.image_url,
                    buttonLabel: args.button_label,
                    sections: [{ title: args.section_title || 'Pilihan', rows: Array.isArray(args.rows) ? args.rows : [] }],
                });
                return okSent('list', r);
            }
            case 'send_carousel': {
                const cards = (Array.isArray(args.cards) ? args.cards : []).map((c) => ({
                    title: c.title,
                    body: c.body,
                    footer: c.footer,
                    imageUrl: c.image_url,
                    buttons: (Array.isArray(c.buttons) ? c.buttons : []).map(btn),
                }));
                const r = await ui.sendCarousel(ctx.zack, ctx.jid, { text: args.text, footer: args.footer, cards });
                return okSent('carousel', r);
            }
            case 'send_location': {
                await ui.sendLocation(ctx.zack, ctx.jid, args);
                return okSent('location');
            }
            default:
                return JSON.stringify({ ok: false, error: `Tool ${name} tidak dikenal` });
        }
    } catch (e) {
        console.log(`[TOOL ${name}] error:`, e.message);
        const out = { ok: false, error: e.message };
        if (/^send_youtube/.test(name)) {
            out.hint = 'Pengunduhan gagal karena masalah di sisi server, BUKAN karena videonya. JANGAN coba video lain / ulangi tool ini. Sampaikan singkat ke user bahwa unduhan gagal, dan beri link YouTube-nya saja.';
        }
        return JSON.stringify(out);
    }
}

const GENERATE_IMAGE_TOOL = {
    type: 'function',
    function: {
        name: 'generate_image',
        description:
            'BUAT gambar realistis/artistik dengan model AI (foto realistis, lukisan, anime, 3D, konsep seni, karakter detail). ' +
            'Pakai untuk permintaan gambar yang butuh kesan foto/detail tinggi. Untuk logo, ikon, kartun sederhana, diagram, atau gambar yang ada tulisan tepat, pakai draw_image. ' +
            'Bukan untuk daftar/tabel (send_list_image / send_table_image).',
        parameters: {
            type: 'object',
            properties: {
                prompt: {
                    type: 'string',
                    description: 'Deskripsi gambar dalam BAHASA INGGRIS: subjek, gaya, suasana, pencahayaan, warna, komposisi. Terjemahkan dan perkaya permintaan user.',
                },
                orientation: { type: 'string', enum: ['square', 'portrait', 'landscape'], description: 'Hanya berlaku untuk sebagian model' },
                caption: { type: 'string', description: 'Keterangan singkat (opsional)' },
            },
            required: ['prompt'],
        },
    },
};

const EDIT_IMAGE_TOOL = {
    type: 'function',
    function: {
        name: 'edit_image',
        description:
            'EDIT gambar yang DILAMPIRKAN / di-reply user sesuai instruksi (ubah warna, hapus/tambah objek, ganti latar, ubah gaya jadi anime/kartun, perbaiki, dll). ' +
            'Pakai HANYA kalau user mengirim/me-reply sebuah gambar dan minta gambar itu diubah. Gambarnya diambil otomatis dari pesan user, jangan minta URL. ' +
            'Untuk membuat gambar baru dari nol pakai generate_image / draw_image.',
        parameters: {
            type: 'object',
            properties: {
                prompt: {
                    type: 'string',
                    description: 'Instruksi edit singkat dan jelas dalam BAHASA INGGRIS, hanya perubahan yang diminta. Contoh: "change the hair color to white".',
                },
                caption: { type: 'string', description: 'Keterangan singkat (opsional)' },
            },
            required: ['prompt'],
        },
    },
};

const ANIME_TOOLS = [
    {
        type: 'function',
        function: {
            name: 'search_anime',
            description:
                'Cari info anime dari database Zackuplay: skor, status, tipe, jumlah episode, genre, studio, tanggal tayang, dan sinopsis. ' +
                'Pakai saat user bertanya tentang SUATU anime (judul disebut) seperti "anime X tentang apa", "berapa episode X", "skor X", atau minta info/sinopsis. ' +
                'Hasil berisi anime terbaik yang cocok + beberapa judul mirip, masing-masing dengan url halaman anime-nya.',
            parameters: {
                type: 'object',
                properties: { query: { type: 'string', description: 'Judul anime (boleh sebagian, romaji / Inggris)' } },
                required: ['query'],
            },
        },
    },
    {
        type: 'function',
        function: {
            name: 'browse_anime',
            description:
                'Lihat daftar anime: yang sedang populer, rilis terbaru, atau jadwal rilis per hari. ' +
                'Pakai untuk "anime populer", "anime terbaru", "jadwal anime hari ini / hari Senin".',
            parameters: {
                type: 'object',
                properties: {
                    kind: { type: 'string', enum: ['popular', 'latest', 'schedule'], description: 'popular = populer, latest = terbaru, schedule = jadwal rilis' },
                    day: { type: 'string', description: 'Khusus schedule: Senin, Selasa, Rabu, Kamis, Jumat, Sabtu, atau Minggu. Kosong = hari ini.' },
                },
                required: ['kind'],
            },
        },
    },
];

const brief = (a) => ({ title: a.title, url: a.url || undefined, score: a.score || undefined, type: a.type || undefined, status: a.status || undefined, episodes: a.episodes || undefined, genres: a.genres.length ? a.genres : undefined, day: a.day || undefined });

async function animeTool(name, args) {
    try {
        if (name === 'search_anime') {
            const found = await animeApi.find(String(args.query || ''));
            if (!found) return { ok: true, found: false, note: 'Anime tidak ditemukan di database.' };
            const m = found.main;
            return {
                ok: true,
                anime: { title: m.title, url: m.url, japanese: m.japanese || undefined, score: m.score || undefined, type: m.type || undefined, status: m.status || undefined, episodes: m.episodes || undefined, genres: m.genres, studio: m.studio || undefined, aired: m.aired || undefined, duration: m.duration || undefined, synopsis: m.synopsis ? m.synopsis.slice(0, 700) : undefined },
                similar: found.others.map((o) => ({ title: o.title, url: o.url })),
            };
        }
        const kind = ['popular', 'latest', 'schedule'].includes(args.kind) ? args.kind : 'popular';
        const r = await animeApi.browse(kind, args.day);
        return { ok: true, kind, day: r.day, items: r.items.map(brief) };
    } catch (e) {
        return { ok: false, error: e.message, hint: 'Jangan ulangi tool ini. Sampaikan singkat ke user.' };
    }
}

function getTools() {
    return [...baseTools(), ...(animeApi.configured() ? ANIME_TOOLS : []), ...shopAi.definitions(), ...aiCommands.definitions(), ...require('../lib/pluginLoader.js').toolDefinitions()];
}

function baseTools() {
    if (!cf.cloudflareConfigured()) return [...TOOLS, EDIT_IMAGE_TOOL];
    const narrowed = TOOLS.map((t) =>
        t.function.name === 'draw_image'
            ? {
                  ...t,
                  function: {
                      ...t.function,
                      description:
                          'Gambar vektor SEDERHANA lewat kode canvas: logo, ikon, diagram, bentuk geometris, atau gambar dengan tulisan yang harus tepat; juga CADANGAN kalau generate_image gagal. ' +
                          'JANGAN dipakai untuk pemandangan, orang, hewan, foto, lukisan, anime (itu generate_image). ' +
                          t.function.description.slice(t.function.description.indexOf('Tulis HANYA')),
                  },
              }
            : t
    );
    return [...narrowed, GENERATE_IMAGE_TOOL, EDIT_IMAGE_TOOL];
}

module.exports = { TOOLS, getTools, executeTool };
