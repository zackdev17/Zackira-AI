/*
 * ZACKIRA AI - WhatsApp bot with AI, made by ZACK
 * (c) 2026 ZACK. Free and open source.
 *
 * Don't sell this script or re-upload it without my permission.
 * If you modify or share it, keep this header and credit me as the original author.
 * Please don't remove or change the watermark.
 */

const { findUrl, platformOf } = require('./socialDl.js');

const GROUPS = {
    media: {
        re: /\b(lagu|mp3|audio|musik|lirik|video|youtube|yt|spotify|tiktok|instagram|reels?|mv|klip|putar(?:kan)?|download|unduh|podcast|soundtrack|ost|ngaji|murottal|sholawat|remix|cover|playlist|facebook|fb|twitter|tweet|soundcloud|reddit|vimeo|dailymotion|twitch|snapchat|pin\.it|x\.com)\b/i,
        tools: ['search_youtube', 'send_youtube_audio', 'send_youtube_video', 'send_youtube_carousel', 'download_media'],
    },
    imagefind: {
        re: /\b(pinterest|wallpaper|foto|gambar|pic|image|picture|meme|aesthetic|estetik)\b/i,
        tools: ['search_pinterest', 'send_pinterest', 'send_image'],
    },
    imagemake: {
        re: /\b(gambar(?:kan)?|foto|lukis(?:kan)?|desain(?:kan)?|generate|ilustrasi|poster|logo|infografis|infografik|diagram|bagan|ikon|icon|sketsa|anime|kartun|kartu ucapan|banner|thumbnail|wallpaper)\b/i,
        tools: ['draw_image', 'generate_image', 'send_list_image', 'send_table_image'],
    },
    anime: {
        re: /\b(anime|donghua|sinopsis|episode|eps|ongoing|studio anime|jadwal (?:rilis|tayang))\b/i,
        tools: ['search_anime', 'browse_anime'],
    },
    interactive: {
        re: /\b(tombol|button|pilihan|opsi|menu|carousel|geser|lokasi|location|peta|maps?|alamat|salin|copy|hubungi|telepon|telpon|quick reply)\b/i,
        tools: ['send_buttons', 'send_list', 'send_carousel', 'send_location'],
    },
};

// Edit gambar hanya relevan kalau user melampirkan / me-reply gambar (hasEdit di selectTools).
const EDIT_RE = new RegExp(
    '\\b(ubah(?:in)?|ganti(?:in)?|edit(?:kan)?|ngedit|hapus(?:in|kan)?|hilang(?:kan|in)|buang|tambah(?:kan|in)?|warnai|warnain|pasang(?:kan|in)?|pakaikan|retouch|percantik|haluskan|cerahkan|jadikan|jadiin|' +
        'colorize|remove|erase|replace|change|add|enhance|restyle|inpaint|animekan|ghiblikan)\\b|' +
        '\\b(?:buat|bikin)(?:kan|in)?\\s+(?:ini\\s+)?(?:jadi|menjadi|seperti|ala|versi|gaya)\\b|\\b(?:make|turn)\\s+(?:it|this|him|her|them)\\b',
    'i'
);
const looksLikeEdit = (text) => EDIT_RE.test(String(text || ''));

// Permintaan stiker bersuara dengan bahasa biasa ("buatin stiker audio", "jadiin stiker bersuara",
// "gabungin audio ini sama gambarnya"). Ditangani tool create_audio_sticker, bukan edit gambar.
const AUDIO_STICKER_RE = new RegExp(
    '\\b(?:stiker|stikker|sticker)\\s+(?:yang\\s+|yg\\s+)?(?:ber|ada\\s+|dengan\\s+|pake\\s+|pakai\\s+|plus\\s+)?(?:audio|suara|sound|vn|voice)' +
        '|\\b(?:audio|suara|sound|vn)\\s*(?:stiker|stikker|sticker)\\b' +
        '|\\bsaudio\\b|\\baudio\\s*sticker' +
        '|\\b(?:gabung|satu|tempel|pasang|masuk)\\w*\\b[^.\\n]{0,40}\\b(?:audio|suara|vn|voice)\\b[^.\\n]{0,40}\\b(?:stiker|sticker|gambar|foto)(?:nya)?\\b' +
        '|\\b(?:gabung|satu|tempel|pasang|masuk)\\w*\\b[^.\\n]{0,40}\\b(?:stiker|sticker|gambar|foto)(?:nya)?\\b[^.\\n]{0,40}\\b(?:audio|suara|vn|voice)\\b',
    'i'
);
const QUESTION_RE = /^\s*(?:apa|apakah|kenapa|mengapa|gimana|bagaimana|siapa|kapan|dimana|di mana)\b/i;
const looksLikeAudioSticker = (text) => AUDIO_STICKER_RE.test(String(text || ''));
// Pertanyaan tentang fiturnya ("apa itu stiker audio?") tidak perlu langsung membuat stiker.
const wantsAudioSticker = (text) => looksLikeAudioSticker(text) && !QUESTION_RE.test(String(text || ''));

// Stiker biasa dan kebalikannya. Hanya kalimat perintah yang jelas yang memaksa tool;
// "buatkan stiker kucing astronot" (gambar baru) tidak termasuk.
const S = '(?:stiker|stikker|sticker)(?:nya)?';
const TO_MEDIA_RE = new RegExp(
    `\\btomedia\\b|\\b${S}\\b[^.\\n]{0,30}?\\b(?:jadi(?:in|kan)?|ke|to|into)\\s+(?:sebuah\\s+)?(?:gambar|foto|video|image|photo|media)\\b` +
        `|\\b(?:jadi(?:in|kan)|ubah(?:in)?|convert)\\b[^.\\n]{0,15}?\\b${S}\\b[^.\\n]{0,15}?\\b(?:gambar|foto|video)\\b`,
    'i'
);
const TO_STICKER_RE = new RegExp(
    `\\b(?:jadi(?:in|kan)?|ke|into|to)\\s+(?:sebuah\\s+|a\\s+)?${S}\\b|\\b(?:stikerin|stikerkan)\\b` +
        `|\\b(?:buat|bikin)(?:kan|in)?\\s+(?:aku\\s+)?${S}(?:\\s+(?:dari\\s+)?(?:ini|itu|gambar(?:nya| ini)?|foto(?:nya| ini)?|video(?:nya| ini)?|dong|donk|ya|yah|deh))*\\s*[.!]*\\s*$`,
    'i'
);
const STICKER_WORD_RE = new RegExp(`\\b${S}\\b`, 'i');

// 'create_sticker' | 'sticker_to_media' | null
function stickerIntent(text) {
    const t = String(text || '');
    if (QUESTION_RE.test(t) || looksLikeAudioSticker(t)) return null;
    if (TO_MEDIA_RE.test(t)) return 'sticker_to_media';
    if (TO_STICKER_RE.test(t)) return 'create_sticker';
    return null;
}

// Link sosial media (selain YouTube) + minta diunduh, atau link saja -> langsung downloader
const DOWNLOAD_VERB_RE = /\b(download(?:in|kan)?|unduh(?:in|kan)?|simpan(?:in|kan)?|ambil(?:in|kan)?|sedot(?:in)?|save|dl)\b/i;
function downloadIntent(text) {
    const t = String(text || '');
    const url = findUrl(t);
    if (!url || platformOf(url) === 'youtube') return false;
    return DOWNLOAD_VERB_RE.test(t) || !t.replace(/https?:\/\/\S+/g, '').trim();
}

const BASE = ['search_links'];

const FIND_RE = /\b(cari(?:kan|in)?|pinterest|referensi|inspirasi|meme)\b/i;
const CREATE_RE = /\b(buat(?:kan|in)?|bikin(?:kan)?|gambarkan|lukis(?:kan)?|desain(?:kan)?|generate|ilustrasikan|rancang)\b/i;
const AS_IMAGE_RE = /\b(bentuk|jadi|sebagai|dalam|versi|format)\s+(gambar|image|foto|infografis)\b|\binfograf(?:is|ik)\b/i;

const LINK_RE = /\b(link|tautan|url|artikel|berita|situs|website|web|referensi|sumber|blog)\b/i;

const clip = (s, n) => String(s || '').slice(0, n);

function selectTools({ text, history = [], tools, hasImage = false }) {
    if (wantsAudioSticker(text)) {
        return { tools: tools.filter((t) => t.function.name === 'create_audio_sticker'), groups: ['audiosticker'] };
    }
    if (downloadIntent(text)) {
        return { tools: tools.filter((t) => t.function.name === 'download_media'), groups: ['media'] };
    }
    const sticker = stickerIntent(text);
    if (sticker) {
        return { tools: tools.filter((t) => t.function.name === sticker), groups: ['sticker'] };
    }
    if (hasImage && looksLikeEdit(text)) {
        return { tools: tools.filter((t) => t.function.name === 'edit_image'), groups: ['imageedit'] };
    }
    const recent = history
        .slice(-2)
        .map((m) => (typeof m.content === 'string' ? clip(m.content, 400) : ''))
        .join('\n');
    const hay = `${text || ''}\n${recent}`;
    let groups = Object.keys(GROUPS).filter((g) => GROUPS[g].re.test(hay));
    if (groups.includes('imagefind') && groups.includes('imagemake')) {
        const t = String(text || '');
        if (AS_IMAGE_RE.test(t) || (CREATE_RE.test(t) && !FIND_RE.test(t))) groups = groups.filter((g) => g !== 'imagefind');
        else if (FIND_RE.test(t) && !CREATE_RE.test(t)) groups = groups.filter((g) => g !== 'imagemake');
    }

    // Kata "anime" ikut memicu imagemake. "info anime X" = info; "buatkan gambar anime" = gambar.
    if (groups.includes('anime') && groups.includes('imagemake')) {
        const t = String(text || '');
        if (!GROUPS.imagemake.re.test(t.replace(/anime/gi, ''))) groups = groups.filter((g) => g !== 'imagemake');
        else groups = groups.filter((g) => g !== 'anime');
    }

    const names = new Set(BASE);
    if ((groups.includes('imagefind') || groups.includes('imagemake')) && !LINK_RE.test(String(text || ''))) names.delete('search_links');
    for (const g of groups) GROUPS[g].tools.forEach((n) => names.add(n));
    // Menyebut stiker dengan kalimat lain: sediakan tool-nya, model yang memutuskan
    if (STICKER_WORD_RE.test(String(text || ''))) {
        groups.push('sticker');
        names.add('create_sticker').add('sticker_to_media');
    }
    return { tools: tools.filter((t) => names.has(t.function.name)), groups };
}

module.exports = { selectTools, looksLikeEdit, looksLikeAudioSticker, wantsAudioSticker, stickerIntent, downloadIntent, GROUPS };
