/*
 * ZACKIRA AI - WhatsApp bot with AI, made by ZACK
 * (c) 2026 ZACK. Free and open source.
 *
 * Don't sell this script or re-upload it without my permission.
 * If you modify or share it, keep this header and credit me as the original author.
 * Please don't remove or change the watermark.
 */

/*
 * Data anime dari Zackuplay API v1 (https://zackuplay.web.id/developer).
 * Butuh API key (env ANIME_API_KEY), dikirim lewat header X-API-Key.
 * Batas paket gratis: 20 permintaan/menit, 1000/hari, jadi hasil di-cache sebentar.
 */

const API = () => (process.env.ANIME_API_URL || 'https://zackuplay.web.id/api/v1').replace(/\/+$/, '');
const SITE = () => (process.env.ANIME_SITE_URL || 'https://zackuplay.web.id').replace(/\/+$/, '');
const KEY = () => String(process.env.ANIME_API_KEY || process.env.ZACKUPLAY_API_KEY || '').trim();
const TIMEOUT_MS = 12000;
const CACHE_TTL = 10 * 60 * 1000;
const CACHE_MAX = 200;

const configured = () => !!KEY();

const cache = new Map();
function cached(key) {
    const hit = cache.get(key);
    if (hit && hit.exp > Date.now()) return hit.value;
    cache.delete(key);
    return undefined;
}
function remember(key, value) {
    if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value);
    cache.set(key, { value, exp: Date.now() + CACHE_TTL });
    return value;
}

const ERRORS = {
    missing_api_key: 'API key anime belum diisi (ANIME_API_KEY).',
    invalid_api_key: 'API key anime tidak valid atau sudah dicabut.',
    rate_limited: 'Terlalu banyak permintaan anime, coba lagi sebentar.',
    quota_exceeded: 'Kuota harian API anime habis (reset 07:00 WIB).',
    not_found: 'Anime tidak ditemukan.',
    upstream_error: 'Sumber data anime sedang bermasalah, coba lagi nanti.',
    service_unavailable: 'Layanan anime sedang tidak tersedia, coba lagi nanti.',
    not_configured: 'API anime belum diaktifkan di server.',
};

class AnimeError extends Error {
    constructor(message, code) {
        super(message);
        this.code = code;
    }
}

async function request(path, params = {}) {
    if (!configured()) throw new AnimeError(ERRORS.missing_api_key, 'missing_api_key');
    const url = new URL(API() + path);
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));

    let res;
    try {
        res = await fetch(url, { headers: { 'X-API-Key': KEY(), accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch (e) {
        throw new AnimeError(e.name === 'TimeoutError' ? 'API anime timeout, coba lagi nanti.' : 'API anime tidak bisa dihubungi.', 'network');
    }
    let body = null;
    try {
        body = await res.json();
    } catch {}
    if (!res.ok || !body || body.ok !== true) {
        const code = body?.error?.code || `http_${res.status}`;
        throw new AnimeError(ERRORS[code] || body?.error?.message || `API anime error (HTTP ${res.status})`, code);
    }
    return body.data;
}

async function getCached(path, params) {
    const key = path + JSON.stringify(params || {});
    const hit = cached(key);
    if (hit !== undefined) return hit;
    return remember(key, await request(path, params));
}

const str = (v) => (v === undefined || v === null ? '' : Array.isArray(v) ? v.map(str).filter(Boolean).join(', ') : String(v).trim());
const clip = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);

// Ringkas satu objek anime (hasil list atau detail) jadi bentuk yang seragam
function normalize(a) {
    if (!a) return null;
    const id = str(a.id || a.animeId);
    return {
        id,
        url: id ? `${SITE()}/anime/${encodeURIComponent(id)}` : '',
        title: str(a.title),
        japanese: str(a.japanese),
        poster: str(a.poster || a.cover),
        score: str(a.score),
        status: str(a.status),
        type: str(a.type),
        episodes: str(a.totalEpisodes ?? a.episodeCount),
        genres: Array.isArray(a.genres) ? a.genres.map(str).filter(Boolean) : [],
        studio: str(a.studio || a.studios),
        aired: str(a.aired),
        duration: str(a.duration),
        year: str(a.year),
        day: str(a.releaseDay || a.day),
        synopsis: str(a.synopsis).replace(/\s+/g, ' '),
    };
}

async function search(q) {
    const data = await getCached('/search', { q: String(q).trim().slice(0, 100) });
    return (data?.items || []).filter((x) => x && (x.id || x.animeId) && x.title).map(normalize);
}

async function detail(id) {
    const d = await getCached(`/anime/${encodeURIComponent(id)}`);
    return normalize(d);
}

// Cari judul, ambil detail hasil terbaik; hasil lain jadi saran.
async function find(q) {
    const items = await search(q);
    if (!items.length) return null;
    const q0 = String(q).trim().toLowerCase();
    const best = items.find((i) => i.title.toLowerCase() === q0) || items[0];
    let main = best;
    try {
        const d = await detail(best.id);
        if (d && d.title) main = { ...best, ...Object.fromEntries(Object.entries(d).filter(([, v]) => v && v.length !== 0)) };
    } catch (e) {
        if (e.code === 'quota_exceeded' || e.code === 'invalid_api_key' || e.code === 'rate_limited') throw e;
    }
    return { main, others: items.filter((i) => i.id !== best.id).slice(0, 5) };
}

const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const todayName = () => DAYS[new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Jakarta' })).getDay()];

// Daftar populer / terbaru / jadwal rilis (kompak)
async function browse(kind, day) {
    if (kind === 'schedule') {
        const data = await getCached('/schedule');
        const want = DAYS.find((d) => d.toLowerCase() === String(day || todayName()).toLowerCase()) || todayName();
        const list = Array.isArray(data?.[want]) ? data[want] : [];
        return { day: want, items: list.slice(0, 15).map(normalize).filter((x) => x && x.title) };
    }
    const data = await getCached(kind === 'popular' ? '/popular' : '/latest', { page: 1 });
    return { items: (data?.items || []).slice(0, 10).map(normalize).filter((x) => x && x.title) };
}

function caption(a) {
    const rows = [
        a.japanese && `🇯🇵 ${a.japanese}`,
        a.score && `⭐ Skor: ${a.score}`,
        (a.type || a.status) && `📺 ${[a.type, a.status].filter(Boolean).join(' • ')}`,
        a.episodes && `🎞️ Episode: ${a.episodes}`,
        a.genres.length && `🏷️ Genre: ${a.genres.join(', ')}`,
        a.studio && `🏢 Studio: ${a.studio}`,
        a.aired && `📅 Tayang: ${a.aired}`,
        a.duration && `⏱️ Durasi: ${a.duration}`,
    ].filter(Boolean);
    const syn = a.synopsis ? `\n\n📖 ${clip(a.synopsis, 450)}` : '';
    const link = a.url ? `\n\n🔗 Tonton di sini:\n${a.url}` : '';
    return `*${a.title}*\n${rows.join('\n')}${syn}${link}`;
}

module.exports = { configured, search, detail, find, browse, caption, AnimeError };
