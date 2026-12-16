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

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const axios = require('axios');
const { getVar } = require('./botContext.js');

const MOODS = ['senang', 'ketawa', 'sedih', 'nangis', 'marah', 'kaget', 'bingung', 'mikir', 'love', 'malu', 'ngantuk', 'keren', 'semangat', 'jahil', 'makasih', 'ok', 'halo'];

const ALIAS = {
    lucu: 'ketawa', ngakak: 'ketawa', haha: 'ketawa', hahaha: 'ketawa', wkwk: 'ketawa', wkwkwk: 'ketawa', tawa: 'ketawa', laugh: 'ketawa', lol: 'ketawa',
    happy: 'senang', seneng: 'senang', bahagia: 'senang', gembira: 'senang', hepi: 'senang', smile: 'senang', senyum: 'senang',
    sad: 'sedih', galau: 'sedih', kecewa: 'sedih', huhu: 'sedih',
    cry: 'nangis', crying: 'nangis', nangis: 'nangis', tangis: 'nangis',
    angry: 'marah', kesel: 'marah', emosi: 'marah', sebel: 'marah', kesal: 'marah',
    shock: 'kaget', syok: 'kaget', wow: 'kaget', terkejut: 'kaget', heran: 'kaget',
    confused: 'bingung', hah: 'bingung', bingung: 'bingung',
    think: 'mikir', thinking: 'mikir', berpikir: 'mikir', hmm: 'mikir',
    cinta: 'love', sayang: 'love', heart: 'love', suka: 'love',
    blush: 'malu', salting: 'malu', malu: 'malu',
    sleepy: 'ngantuk', tidur: 'ngantuk', capek: 'ngantuk', lelah: 'ngantuk', ngantuk: 'ngantuk',
    cool: 'keren', mantap: 'keren', asik: 'keren', asyik: 'keren',
    gas: 'semangat', ayo: 'semangat', yuk: 'semangat', fighting: 'semangat',
    iseng: 'jahil', wink: 'jahil', usil: 'jahil',
    thanks: 'makasih', thx: 'makasih', terimakasih: 'makasih', terima_kasih: 'makasih',
    oke: 'ok', okay: 'ok', setuju: 'ok', jempol: 'ok', siap: 'ok',
    hai: 'halo', hello: 'halo', hi: 'halo', hay: 'halo',
};

const EMOJI_MOOD = {
    ketawa: ['😂', '🤣', '😹', '😆'],
    senang: ['😀', '😃', '😄', '😁', '😊', '🙂', '☺'],
    love: ['😍', '🥰', '😘', '❤', '💕', '💖', '😻', '🫶', '💗'],
    sedih: ['😢', '😞', '😔', '☹', '🙁', '🥺'],
    nangis: ['😭', '😿'],
    marah: ['😡', '🤬', '😠', '👿', '😤'],
    kaget: ['😱', '😮', '😯', '😲', '🙀', '😧'],
    malu: ['😳', '🙈', '🫣'],
    bingung: ['😕', '😵', '🤨', '🫤', '❓'],
    mikir: ['🤔', '🧐'],
    ngantuk: ['😴', '🥱', '😪'],
    keren: ['😎', '🤙', '😏'],
    semangat: ['💪', '🔥', '🚀', '✊', '🎉', '🥳'],
    jahil: ['😜', '😝', '😛', '🤪', '😈'],
    makasih: ['🙏', '🤗'],
    ok: ['👍', '👌', '✅', '🆗'],
    halo: ['👋', '🖐', '🤚'],
};

const MAX_FILE = 1024 * 1024;
const MAX_CACHE = 150;
const MAX_NEW_PER_SYNC = 8;
const FETCH_COUNT = 40;
const MAX_SEEN = 400;
const MAX_SOURCES = 8;

const root = () => path.resolve(process.env.STICKER_DIR || 'stiker');
const cacheDir = () => path.join(root(), '.saluran');
const indexFile = () => path.join(root(), '.index.json');

let mem = null;
let lastScan = 0;
let syncing = null;

function load() {
    if (mem) return mem;
    try {
        mem = JSON.parse(fs.readFileSync(indexFile(), 'utf8'));
    } catch {
        mem = {};
    }
    mem.items ||= [];
    mem.sources ||= [];
    mem.seen ||= {};
    mem.lastSync ||= {};
    mem.seeded ||= [];
    return mem;
}

function save() {
    const db = load();
    fs.mkdirSync(root(), { recursive: true });
    const tmp = `${indexFile()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, indexFile());
}

function reset() {
    mem = null;
    lastScan = 0;
}

function normMood(s) {
    const t = String(s || '').toLowerCase().replace(/[^a-z0-9_ ]/g, '').trim().replace(/\s+/g, '_');
    return ALIAS[t] || t;
}

const moodFromFile = (name) => {
    const base = String(name).replace(/\.webp$/i, '').toLowerCase();
    const m = base.match(/^([a-z][a-z_]*?)\d*(?:-[a-z0-9]+)?$/);
    return normMood(m ? m[1] : base);
};

const fileOf = (item) => path.join(item.src === 'saluran' ? cacheDir() : root(), item.file);
const exists = (item) => {
    try {
        return fs.statSync(fileOf(item)).isFile();
    } catch {
        return false;
    }
};

function isWebp(buf) {
    return Buffer.isBuffer(buf) && buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP';
}
const isAnimated = (buf) => isWebp(buf) && buf.subarray(0, 512).indexOf('ANIM') > 0;
const hashOf = (buf) => crypto.createHash('sha1').update(buf).digest('hex');

function exifEmojis(buf) {
    if (!isWebp(buf)) return [];
    let i = 12;
    while (i + 8 <= buf.length) {
        const tag = buf.toString('ascii', i, i + 4);
        const size = buf.readUInt32LE(i + 4);
        if (tag === 'EXIF') {
            const text = buf.subarray(i + 8, i + 8 + size).toString('utf8');
            const a = text.indexOf('{');
            const b = text.lastIndexOf('}');
            if (a >= 0 && b > a) {
                try {
                    const j = JSON.parse(text.slice(a, b + 1));
                    return Array.isArray(j.emojis) ? j.emojis.filter((e) => typeof e === 'string') : [];
                } catch {}
            }
            return [];
        }
        i += 8 + size + (size % 2);
    }
    return [];
}

function moodFromEmojis(list) {
    for (const e of list) {
        const clean = e.replace(/\uFE0F/g, '');
        for (const [mood, arr] of Object.entries(EMOJI_MOOD)) if (arr.some((x) => clean.startsWith(x.replace(/\uFE0F/g, '')))) return mood;
    }
    return null;
}

const visionModels = () => (global.groqVisionModels && global.groqVisionModels.length ? global.groqVisionModels : ['qwen/qwen3.8-27b']);

async function toPngDataUrl(buf) {
    const { createCanvas, loadImage } = require('@napi-rs/canvas');
    const img = await loadImage(buf);
    const c = createCanvas(256, 256);
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 256, 256);
    const k = Math.min(256 / img.width, 256 / img.height);
    g.drawImage(img, (256 - img.width * k) / 2, (256 - img.height * k) / 2, img.width * k, img.height * k);
    return `data:image/png;base64,${c.toBuffer('image/png').toString('base64')}`;
}

async function visionMood(buf) {
    const apiKey = getVar('groqkey');
    if (!apiKey) return { error: 'GROQ_API_KEY belum diset' };
    const { groqChat } = require('./groqPool.js');
    const url = await toPngDataUrl(buf);
    const body = {
        messages: [
            {
                role: 'system',
                content:
                    `Kamu memberi label stiker WhatsApp. Jawab dengan SATU kata saja dari daftar ini: ${MOODS.join(', ')}. ` +
                    'Pilih ekspresi/emosi yang paling cocok. Jawab "skip" kalau stiker berisi iklan/promosi/nomor kontak/link, konten dewasa atau vulgar, kekerasan, SARA/politik/ujaran kebencian, atau tidak ada ekspresi yang jelas.',
            },
            { role: 'user', content: [{ type: 'text', text: 'Label stiker ini?' }, { type: 'image_url', image_url: { url } }] },
        ],
        temperature: 0,
        max_tokens: 60,
    };
    const res = await groqChat({ apiKey, models: visionModels(), body });
    const raw = String(res.data.choices[0].message.content || '').replace(/<think>[\s\S]*?<\/think>/gi, '').toLowerCase();
    const word = (raw.match(/[a-z_]+/g) || []).map(normMood).find((w) => w === 'skip' || MOODS.includes(w));
    return { mood: word || null };
}

async function classify(buf, { useVision = true } = {}) {
    const byEmoji = moodFromEmojis(exifEmojis(buf));
    if (!useVision) return { mood: byEmoji };
    const v = await visionMood(buf);
    if (v.error) return { mood: byEmoji, error: v.error };
    return { mood: v.mood || null };
}

function reconcile(force = false) {
    const db = load();
    const now = Date.now();
    if (!force && now - lastScan < 15000) return db;
    lastScan = now;
    let dirty = false;
    const before = db.items.length;
    db.items = db.items.filter((i) => exists(i));
    if (db.items.length !== before) dirty = true;
    try {
        const known = new Set(db.items.filter((i) => i.src === 'koleksi').map((i) => i.file));
        for (const f of fs.readdirSync(root())) {
            if (f.startsWith('.') || !/\.webp$/i.test(f) || known.has(f)) continue;
            const buf = fs.readFileSync(path.join(root(), f));
            if (!isWebp(buf)) continue;
            db.items.push({ id: hashOf(buf).slice(0, 6), file: f, mood: moodFromFile(f), src: 'koleksi', animated: isAnimated(buf), at: now });
            dirty = true;
        }
    } catch {}
    if (dirty) save();
    return db;
}

const items = () => reconcile().items;

function available() {
    const set = new Set(items().map((i) => i.mood).filter(Boolean));
    const known = MOODS.filter((m) => set.has(m));
    const custom = [...set].filter((m) => !MOODS.includes(m)).sort();
    return [...known, ...custom].slice(0, 24);
}

const hasAny = () => items().length > 0;
const countBy = (src) => items().filter((i) => i.src === src).length;

function addToCollection(buf, mood) {
    if (!isWebp(buf)) throw new Error('Bukan file stiker (webp).');
    if (buf.length > MAX_FILE) throw new Error('Stiker terlalu besar (maksimal 1 MB).');
    const m = normMood(mood);
    if (!/^[a-z][a-z0-9_]{1,23}$/.test(m)) throw new Error('Nama mood harus huruf/angka/underscore, 2-24 karakter.');
    const db = reconcile(true);
    const h = hashOf(buf);
    const dup = db.items.find((i) => i.src === 'koleksi' && i.id === h.slice(0, 6) && exists(i));
    if (dup) return { duplicate: true, item: dup };
    fs.mkdirSync(root(), { recursive: true });
    const file = `${m}-${h.slice(0, 6)}.webp`;
    fs.writeFileSync(path.join(root(), file), buf);
    const item = { id: h.slice(0, 6), file, mood: m, src: 'koleksi', animated: isAnimated(buf), at: Date.now() };
    db.items.push(item);
    save();
    return { item };
}

function removeItems(pred) {
    const db = reconcile(true);
    const gone = db.items.filter(pred);
    for (const i of gone) {
        try {
            fs.unlinkSync(fileOf(i));
        } catch {}
    }
    db.items = db.items.filter((i) => !pred(i));
    if (gone.length) save();
    return gone;
}

const recentPick = new Map();

function pick(mood, chatKey = '') {
    const m = normMood(mood);
    const all = items().filter((i) => i.mood === m);
    if (!all.length) return null;
    const col = all.filter((i) => i.src === 'koleksi');
    const pool = col.length ? col : all;
    const hist = recentPick.get(chatKey) || [];
    const fresh = pool.filter((i) => !hist.includes(i.id));
    const choices = fresh.length ? fresh : pool;
    const item = choices[Math.floor(Math.random() * choices.length)];
    recentPick.set(chatKey, [...hist, item.id].slice(-6));
    return item;
}

const read = (item) => fs.readFileSync(fileOf(item));

function parseChannel(input) {
    const s = String(input || '').trim();
    const jid = s.match(/(\d{8,}@newsletter)/);
    if (jid) return { jid: jid[1] };
    const link = s.match(/whatsapp\.com\/channel\/([A-Za-z0-9_-]{10,})/i);
    if (link) return { code: link[1] };
    if (/^[A-Za-z0-9_-]{15,40}$/.test(s)) return { code: s };
    return null;
}

function seedFromEnv() {
    const db = load();
    const tokens = String(process.env.STICKER_CHANNELS || '').split(/[,\s]+/).filter(Boolean);
    let dirty = false;
    for (const t of tokens) {
        if (db.seeded.includes(t)) continue;
        db.seeded.push(t);
        const p = parseChannel(t);
        if (p && !db.sources.some((x) => (p.jid && x.jid === p.jid) || (p.code && x.code === p.code))) {
            db.sources.push({ ...p, name: '', at: Date.now() });
            dirty = true;
        }
        dirty = true;
    }
    if (dirty) save();
}

const sources = () => {
    seedFromEnv();
    return load().sources;
};

async function addSource(zack, input) {
    const p = parseChannel(input);
    if (!p) throw new Error('Link saluran tidak dikenali. Contoh: https://whatsapp.com/channel/XXXXXXXX');
    const db = load();
    seedFromEnv();
    if (db.sources.length >= MAX_SOURCES) throw new Error(`Maksimal ${MAX_SOURCES} saluran sumber.`);
    if (typeof zack.newsletterMetadata !== 'function') throw new Error('Versi WhatsApp library ini belum mendukung saluran.');
    const meta = p.code ? await zack.newsletterMetadata('invite', p.code) : await zack.newsletterMetadata('jid', p.jid);
    if (!meta || !meta.id) throw new Error('Saluran tidak ditemukan.');
    if (db.sources.some((x) => x.jid === meta.id)) return { duplicate: true, source: db.sources.find((x) => x.jid === meta.id) };
    const src = { jid: meta.id, code: p.code || '', name: String(meta.name || '').slice(0, 60), at: Date.now() };
    const withoutJid = db.sources.findIndex((x) => !x.jid && p.code && x.code === p.code);
    if (withoutJid >= 0) db.sources[withoutJid] = src;
    else db.sources.push(src);
    save();
    return { source: src };
}

function removeSource(index) {
    const db = load();
    const i = index - 1;
    if (!db.sources[i]) return null;
    const [gone] = db.sources.splice(i, 1);
    removeItems((it) => it.src === 'saluran' && it.ch === gone.jid);
    save();
    return gone;
}

function collectMessages(node, out = []) {
    if (!node) return out;
    if (Array.isArray(node)) {
        node.forEach((n) => collectMessages(n, out));
        return out;
    }
    if (typeof node !== 'object') return out;
    if (node.tag === 'message') out.push(node);
    collectMessages(node.content, out);
    return out;
}

function stickersFrom(result) {
    const { proto } = require('@whiskeysockets/baileys');
    const found = [];
    for (const n of collectMessages(result)) {
        const pt = Array.isArray(n.content) ? n.content.find((c) => c && c.tag === 'plaintext') : null;
        if (!pt || !pt.content) continue;
        try {
            const buf = typeof pt.content === 'string' ? Buffer.from(pt.content, 'binary') : Buffer.from(pt.content);
            const msg = proto.Message.decode(buf).toJSON();
            if (msg.stickerMessage) found.push({ mid: String(n.attrs?.server_id || n.attrs?.id || ''), t: +n.attrs?.t || 0, sticker: msg.stickerMessage });
        } catch {}
    }
    return found;
}

async function downloadSticker(zack, s) {
    const url = s.url && /^https?:\/\//i.test(s.url) ? s.url : s.directPath ? `https://mmg.whatsapp.net${s.directPath}` : '';
    if (!url) throw new Error('tanpa url');
    const res = await axios.get(url, { responseType: 'arraybuffer', timeout: 20000, maxContentLength: MAX_FILE, headers: { Origin: 'https://web.whatsapp.com' } });
    let buf = Buffer.from(res.data);
    if (isWebp(buf)) return buf;
    if (s.mediaKey) {
        const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
        const stream = await downloadContentFromMessage({ mediaKey: Buffer.from(s.mediaKey, 'base64'), directPath: s.directPath, url: s.url }, 'sticker');
        const parts = [];
        for await (const c of stream) parts.push(c);
        buf = Buffer.concat(parts);
        if (isWebp(buf)) return buf;
    }
    throw new Error('format media tidak dikenali');
}

function pruneCache() {
    const db = load();
    const cached = db.items.filter((i) => i.src === 'saluran').sort((a, b) => a.at - b.at);
    const extra = cached.length - MAX_CACHE;
    if (extra > 0) {
        const drop = new Set(cached.slice(0, extra).map((i) => i.id));
        removeItems((i) => i.src === 'saluran' && drop.has(i.id));
    }
}

async function resolveSource(zack, src) {
    if (src.jid) return src;
    const p = src.code ? { code: src.code } : null;
    if (!p) return null;
    const meta = await zack.newsletterMetadata('invite', p.code);
    if (!meta || !meta.id) return null;
    src.jid = meta.id;
    src.name = String(meta.name || '').slice(0, 60);
    save();
    return src;
}

async function runSync(zack) {
    const report = { channels: 0, seen: 0, added: 0, skipped: 0, errors: [] };
    const db = load();
    const list = sources();
    if (!list.length) return report;
    if (typeof zack.newsletterFetchMessages !== 'function') {
        report.errors.push('library belum mendukung saluran');
        return report;
    }
    fs.mkdirSync(cacheDir(), { recursive: true });
    let budget = MAX_NEW_PER_SYNC;
    for (const src of list) {
        if (budget <= 0) break;
        try {
            const ch = await resolveSource(zack, src);
            if (!ch) {
                report.errors.push(`${src.code || src.jid}: saluran tidak ketemu`);
                continue;
            }
            report.channels++;
            const result = await zack.newsletterFetchMessages(ch.jid, FETCH_COUNT);
            const stickers = stickersFrom(result).sort((a, b) => b.t - a.t);
            const seen = (db.seen[ch.jid] ||= []);
            for (const st of stickers) {
                if (budget <= 0) break;
                if (!st.mid || seen.includes(st.mid)) continue;
                report.seen++;
                let buf;
                try {
                    buf = await downloadSticker(zack, st.sticker);
                } catch (e) {
                    report.errors.push(`unduh: ${String(e.message).slice(0, 60)}`);
                    seen.push(st.mid);
                    continue;
                }
                if (buf.length > MAX_FILE) {
                    seen.push(st.mid);
                    report.skipped++;
                    continue;
                }
                let verdict;
                try {
                    verdict = await classify(buf);
                } catch (e) {
                    report.errors.push(`label: ${String(e.message).slice(0, 60)}`);
                    break;
                }
                if (verdict.error) {
                    report.errors.push(verdict.error);
                    break;
                }
                seen.push(st.mid);
                budget--;
                if (!verdict.mood || verdict.mood === 'skip') {
                    report.skipped++;
                    continue;
                }
                const h = hashOf(buf);
                if (db.items.some((i) => i.id === h.slice(0, 6))) {
                    report.skipped++;
                    continue;
                }
                const file = `${h.slice(0, 10)}.webp`;
                fs.writeFileSync(path.join(cacheDir(), file), buf);
                db.items.push({ id: h.slice(0, 6), file, mood: verdict.mood, src: 'saluran', ch: ch.jid, animated: isAnimated(buf), at: Date.now() });
                report.added++;
            }
            if (seen.length > MAX_SEEN) db.seen[ch.jid] = seen.slice(-MAX_SEEN);
            db.lastSync[ch.jid] = Date.now();
        } catch (e) {
            report.errors.push(`${src.name || src.code || src.jid}: ${String(e.message || e).slice(0, 80)}`);
        }
    }
    pruneCache();
    save();
    return report;
}

function syncChannels(zack) {
    if (!syncing) {
        syncing = runSync(zack).finally(() => {
            syncing = null;
        });
    }
    return syncing;
}

const syncEveryMs = () => Math.max(1, parseFloat(process.env.STICKER_SYNC_HOURS) || 6) * 3600 * 1000;

function syncDue() {
    const list = sources();
    if (!list.length) return false;
    const last = Math.min(...list.map((s) => load().lastSync[s.jid] || 0));
    return Date.now() - last > syncEveryMs();
}

function status() {
    const all = items();
    const byMood = {};
    for (const i of all) {
        const m = (byMood[i.mood] ||= { koleksi: 0, saluran: 0 });
        m[i.src]++;
    }
    return { total: all.length, koleksi: all.filter((i) => i.src === 'koleksi').length, saluran: all.filter((i) => i.src === 'saluran').length, byMood, sources: sources(), lastSync: load().lastSync };
}

module.exports = {
    MOODS, normMood, isWebp, isAnimated, hashOf, exifEmojis, moodFromEmojis, classify, items, available, hasAny, countBy,
    addToCollection, removeItems, pick, read, parseChannel, sources, addSource, removeSource, syncChannels, syncDue, status, stickersFrom, reset, root,
};
