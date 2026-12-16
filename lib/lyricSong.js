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

'use strict';

const yt = require('./ytdlp.js');
const lrc = require('./lrclib.js');
const { sliceLines, isLatin } = require('./lrcodeScript.js');

const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

async function findSong({ title, start, end, offset }, minSec) {
    const tracks = await lrc.findSynced(title);
    if (tracks === null) return { error: '❌ Server lirik (lrclib) tidak bisa dihubungi. Coba lagi sebentar.' };
    if (!tracks.length) return { error: '❌ Lirik tersinkron tidak ditemukan. Coba tulis "judul - penyanyi".' };
    const first = tracks[0];

    const videos = await yt.search(`${first.artistName} ${first.trackName}`, 8);
    const video = lrc.pickVideo(videos, first, title);
    if (!video) return { error: '❌ Videonya tidak ditemukan.' };
    const maxMin = Number(global.maxMediaMinutes) || 15;
    if (video.duration > maxMin * 60) return { error: `❌ Video yang ketemu lebih dari ${maxMin} menit. Coba tulis judul yang lebih spesifik.` };
    if (video.duration) {
        if (start >= video.duration - minSec) return { error: `❌ Durasi awal melewati panjang lagu (${fmt(video.duration)}).` };
        end = Math.min(end, video.duration);
    }

    const track = lrc.bestForDuration(tracks, first, video.duration);
    const lines = sliceLines(track.syncedLyrics, start, end, offset);
    if (!lines.length) return { error: `❌ Tidak ada lirik di rentang ${fmt(start)}-${fmt(end)}.` };
    if (!isLatin(lines.map((l) => l.text).join(' '))) return { error: '❌ Untuk sekarang hanya lirik berhuruf Latin yang didukung.' };

    const gap = video.duration && track.duration ? Math.abs(video.duration - track.duration) : 0;
    const notice =
        `🎧 *${track.trackName}* - ${track.artistName}\nAudio: ${video.title}\n⏳ Mengunduh dan merender ${fmt(start)}-${fmt(end)}, bisa beberapa menit...` +
        (gap > 4 ? `\n⚠️ Durasi audio beda ${Math.round(gap)} detik dari lirik. Kalau tidak pas, tambahkan geseran, mis. | +2` : '');
    return { track, video, lines, start, end, notice };
}

module.exports = { findSong, fmt };
