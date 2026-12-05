/*
 * ZACKIRA AI - WhatsApp bot with AI, made by ZACK
 * (c) 2026 ZACK. Free and open source.
 *
 * Don't sell this script or re-upload it without my permission.
 * If you modify or share it, keep this header and credit me as the original author.
 * Please don't remove or change the watermark.
 */

/*
 * Downloader sosial media (TikTok, Instagram, Facebook, X, dll) memakai yt-dlp.
 * Dipakai command .download dan teman-temannya, juga tool AI download_media.
 * Hanya domain di daftar PLATFORMS yang diterima, dan extractor "generic" dimatikan,
 * supaya bot tidak bisa disuruh membuka alamat sembarang.
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const axios = require('axios');
const { getContentType, normalizeMessageContent } = require('@whiskeysockets/baileys');
const yt = require('./ytdlp.js');
const { guardRedirect } = require('./netSafety.js');

const PLATFORMS = {
    tiktok: { label: 'TikTok', hosts: ['tiktok.com'] },
    instagram: { label: 'Instagram', hosts: ['instagram.com'] },
    facebook: { label: 'Facebook', hosts: ['facebook.com', 'fb.watch'] },
    twitter: { label: 'X (Twitter)', hosts: ['twitter.com', 'x.com'] },
    pinterest: { label: 'Pinterest', hosts: ['pinterest.com', 'pin.it'] },
    soundcloud: { label: 'SoundCloud', hosts: ['soundcloud.com'], audio: true },
    reddit: { label: 'Reddit', hosts: ['reddit.com', 'redd.it'] },
    vimeo: { label: 'Vimeo', hosts: ['vimeo.com'] },
    dailymotion: { label: 'Dailymotion', hosts: ['dailymotion.com', 'dai.ly'] },
    twitch: { label: 'Twitch Clip', hosts: ['twitch.tv'] },
    snapchat: { label: 'Snapchat Spotlight', hosts: ['snapchat.com'] },
    youtube: { label: 'YouTube', hosts: ['youtube.com', 'youtu.be'] },
};

const MAX_ACTIVE = 2;
const MAX_ITEMS = 5;
let active = 0;

class DownloadError extends Error {}

function platformOf(raw) {
    let u;
    try {
        u = new URL(raw);
    } catch {
        return null;
    }
    if (!/^https?:$/.test(u.protocol) || u.username || u.password || u.port) return null;
    const host = u.hostname.toLowerCase();
    // pinterest punya banyak domain negara (pinterest.co.uk, id.pinterest.com)
    if (/(^|\.)pinterest\.(com|co\.[a-z]{2}|[a-z]{2})$/.test(host)) return 'pinterest';
    return Object.keys(PLATFORMS).find((k) => PLATFORMS[k].hosts.some((h) => host === h || host.endsWith('.' + h))) || null;
}

// Link pertama di teks yang platformnya didukung
function findUrl(text) {
    for (const m of String(text || '').match(/https?:\/\/[^\s<>"'`]+/gi) || []) {
        const url = m.replace(/[)\].,!?]+$/, '');
        if (platformOf(url)) return url;
    }
    return null;
}

const textOf = (message) => {
    const c = normalizeMessageContent(message);
    if (!c) return '';
    const body = c[getContentType(c)];
    return typeof body === 'string' ? body : body?.text || body?.caption || '';
};

// Link dari pesan ini, atau dari pesan yang di-reply
function urlFromMessage(z) {
    const c = normalizeMessageContent(z?.message);
    const quoted = c ? c[getContentType(c)]?.contextInfo?.quotedMessage : null;
    return findUrl(textOf(z?.message)) || findUrl(textOf(quoted));
}

// pin.it dan link "share" Facebook cuma pengalih; ikuti dulu, lalu periksa ulang tujuannya
async function expand(url) {
    const u = new URL(url);
    const isShort = u.hostname === 'pin.it' || (platformOf(url) === 'facebook' && u.pathname.startsWith('/share/'));
    if (!isShort) return url;
    const res = await axios.get(url, {
        timeout: 15000,
        maxRedirects: 5,
        beforeRedirect: guardRedirect,
        responseType: 'stream',
        validateStatus: () => true,
    });
    res.data.destroy();
    const final = res.request?.res?.responseUrl || url;
    if (!platformOf(final)) throw new DownloadError('Link pendeknya mengarah ke situs yang tidak didukung.');
    return final;
}

function explain(message) {
    const m = String(message || '');
    if (/login|cookies|private|rate.?limit|sign in|empty media response/i.test(m))
        return 'Kontennya privat atau situsnya minta login. Owner bisa mengisi YTDLP_COOKIES di .env.';
    if (/no video formats|there is no video|no media|unsupported url/i.test(m))
        return 'Tidak ada video/audio yang bisa diambil dari link itu (postingan foto belum didukung).';
    if (/404|not found|unavailable|removed|deleted/i.test(m)) return 'Kontennya tidak ditemukan atau sudah dihapus.';
    return 'Gagal mengunduh. Coba lagi nanti atau pakai link lain.';
}

async function fetchFiles(url, kind) {
    const bin = await yt.ensureYtDlp();
    const id = 'dl' + crypto.randomBytes(6).toString('hex');
    const maxMb = parseInt(process.env.MAX_MEDIA_MB || global.maxMediaMB) || 45;
    const maxSec = (parseInt(global.maxMediaMinutes) || 15) * 60;
    const ffmpeg = await yt.hasFfmpeg();
    const mine = () => fs.readdirSync(yt.TMP_DIR).filter((f) => f.startsWith(id + '_'));
    const remove = () => mine().forEach((f) => yt.cleanup(path.join(yt.TMP_DIR, f)));

    const args = [
        ...yt.commonArgs(),
        '--use-extractors', 'default,-generic',
        '--playlist-items', `1:${MAX_ITEMS}`,
        '--max-filesize', `${maxMb}M`,
        '--match-filters', `!is_live & duration<=?${maxSec}`,
        '-o', path.join(yt.TMP_DIR, `${id}_%(autonumber)s.%(ext)s`),
        '--print', 'after_move:%(title).150s',
        '--no-simulate',
    ];
    if (kind === 'audio') {
        args.push('-f', 'ba/b');
        if (ffmpeg) args.push('-x', '--audio-format', 'mp3', '--audio-quality', '5');
    } else if (ffmpeg) {
        // utamakan H.264, karena WhatsApp sering tidak bisa memutar H.265
        args.push('-f', 'bv*+ba/b', '-S', 'vcodec:h264,res:720,acodec:aac', '--merge-output-format', 'mp4');
    } else {
        args.push('-f', 'b[ext=mp4]/b');
    }
    args.push('--', url);

    try {
        const out = await yt.exec(bin, args, 240000);
        const files = mine()
            .filter((f) => !/\.(part|ytdl|json)$/.test(f))
            .sort()
            .map((f) => path.join(yt.TMP_DIR, f))
            .filter((f) => fs.statSync(f).size <= maxMb * 1024 * 1024);
        if (!files.length) {
            throw new DownloadError(`Tidak ada file yang bisa dikirim (lebih dari ${maxMb} MB, lebih dari ${maxSec / 60} menit, atau siaran langsung).`);
        }
        return { files, title: String(out).trim().split('\n')[0] || '', remove };
    } catch (e) {
        remove();
        if (e instanceof DownloadError) throw e;
        console.log('[DOWNLOAD] yt-dlp:', e.message);
        throw new DownloadError(explain(e.message));
    }
}

async function send(zack, jid, quoted, file, title, kind) {
    const ext = path.extname(file).slice(1).toLowerCase();
    const name = (title.replace(/[\\/:*?"<>|]/g, '').trim().slice(0, 80) || 'media') + '.' + ext;
    let content;
    if (['jpg', 'jpeg', 'png', 'webp'].includes(ext)) content = { image: { url: file }, caption: title };
    else if (kind === 'audio' || ['mp3', 'm4a', 'opus', 'ogg'].includes(ext)) {
        const mimetype = { mp3: 'audio/mpeg', m4a: 'audio/mp4', opus: 'audio/ogg', ogg: 'audio/ogg' }[ext];
        content = mimetype ? { audio: { url: file }, mimetype, fileName: name } : { document: { url: file }, mimetype: 'application/octet-stream', fileName: name };
    } else if (ext === 'mp4') content = { video: { url: file }, mimetype: 'video/mp4', caption: title };
    else content = { document: { url: file }, mimetype: 'video/' + ext, fileName: name };
    await zack.sendMessage(jid, content, { quoted });
}

// Mengunduh lalu mengirim. Error yang aman ditampilkan dilempar sebagai DownloadError.
async function download({ zack, jid, z }, rawUrl, kind = 'video') {
    const url = findUrl(rawUrl);
    if (!url) throw new DownloadError('Link tidak didukung. Yang bisa: ' + Object.values(PLATFORMS).map((p) => p.label).join(', ') + '.');
    if (active >= MAX_ACTIVE) throw new DownloadError('Bot lagi sibuk mengunduh file lain, coba sebentar lagi.');
    active++;
    try {
        const platform = platformOf(url);
        const wanted = PLATFORMS[platform].audio ? 'audio' : kind;
        await zack.sendMessage(jid, { text: `⏳ Mengunduh dari ${PLATFORMS[platform].label}...` }, { quoted: z });
        const result = await fetchFiles(await expand(url), wanted);
        try {
            for (const file of result.files) await send(zack, jid, z, file, result.title, wanted);
        } finally {
            result.remove();
        }
        return { platform: PLATFORMS[platform].label, kind: wanted, count: result.files.length, title: result.title };
    } finally {
        active--;
    }
}

module.exports = { PLATFORMS, DownloadError, platformOf, findUrl, urlFromMessage, download };
