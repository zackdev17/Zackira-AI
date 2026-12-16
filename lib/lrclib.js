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

const BASE = 'https://lrclib.net/api/search';

async function lrclibSearch(query) {
    const url = `${BASE}?${new URLSearchParams({ q: query })}`;
    try {
        const res = await fetch(url, {
            signal: AbortSignal.timeout(12000),
            headers: { 'User-Agent': 'ZackiraAI/1.1 (WhatsApp bot)' },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        return Array.isArray(data) ? data : [];
    } catch (e) {
        console.log(`[LRCODE] lrclib gagal untuk "${query}": ${e.message}`);
        return null;
    }
}

const norm = (s) => String(s || '').toLowerCase().replace(/\(.*?\)|\[.*?\]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

async function findSynced(query) {
    const stripped = query.replace(/\b(feat\.?|ft\.?|featuring)\b.*$/i, '').trim();
    const queries = [...new Set([query, stripped, query.replace(/\s*[-–|]\s*/g, ' ')])].filter(Boolean);
    let reached = false;
    for (const q of queries) {
        const found = await lrclibSearch(q);
        if (!found) continue;
        reached = true;
        const synced = found.filter((t) => t && t.syncedLyrics);
        if (synced.length) return synced;
    }
    return reached ? [] : null;
}

function bestForDuration(tracks, first, duration) {
    const same = tracks.filter((t) => norm(t.trackName) === norm(first.trackName) && norm(t.artistName) === norm(first.artistName));
    if (!duration || !same.length) return first;
    const diff = (t) => (t.duration ? Math.abs(t.duration - duration) : 999);
    return same.reduce((a, b) => (diff(b) < diff(a) ? b : a), first);
}

function pickVideo(videos, track, query) {
    const wanted = norm(`${query} ${track.trackName}`);
    const score = (v, i) => {
        const title = String(v.title || '').toLowerCase();
        let s = -i * 2;
        if (track.duration && v.duration) s -= Math.min(Math.abs(v.duration - track.duration), 120);
        if (/official audio|lyric/.test(title) || /- topic$/i.test(v.channel || '')) s += 8;
        for (const tag of ['live', 'cover', 'remix', 'karaoke', 'instrumental', 'sped up', 'slowed', 'reaction', '1 hour', '1 jam']) {
            if (new RegExp(`\\b${tag}\\b`).test(title) && !wanted.includes(tag)) s -= 60;
        }
        return s;
    };
    return videos.map((v, i) => [score(v, i), v]).sort((a, b) => b[0] - a[0])[0]?.[1] || null;
}

module.exports = { findSynced, bestForDuration, pickVideo };
