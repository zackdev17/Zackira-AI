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

const ALIASES = {
    id: ['id', 'kode', 'sku'],
    nama: ['nama', 'name', 'judul', 'title'],
    harga: ['harga', 'price'],
    kategori: ['kategori', 'category'],
    deskripsi: ['deskripsi', 'description', 'desc', 'keterangan'],
    file: ['file', 'files', 'berkas'],
    gambar: ['gambar', 'image', 'foto', 'preview'],
    stok: ['stok', 'stock'],
    aktif: ['aktif', 'active', 'enabled'],
    tag: ['tag', 'tags'],
    catatan: ['catatan', 'note', 'pesan'],
};

const LIMITS = { id: 40, nama: 80, kategori: 30, deskripsi: 1000, catatan: 1000, tag: 10, tagLen: 20 };
const DEFAULT_CATEGORY = 'Umum';
const MAX_PRICE = 1e9;

const filesDir = () => path.resolve(process.env.SHOP_FILES_DIR || path.join(process.cwd(), 'fileproduk'));
const jsonDir = () => path.resolve(process.env.SHOP_JSON_DIR || path.join(process.cwd(), 'dataproduk'));
const trashDir = () => path.join(jsonDir(), '.trash');
const enabled = () => String(process.env.SHOP_ENABLED || 'true').toLowerCase() !== 'false';
const minPrice = () => Math.max(1, parseInt(process.env.SHOP_MIN_PRICE, 10) || 1000);

const rp = (n) => (Number(n) === 0 ? 'Gratis' : `Rp ${Number(n || 0).toLocaleString('id-ID')}`);
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const clean = (v, max) =>
    String(v ?? '')
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
        .replace(/[ \t]+/g, ' ')
        .trim()
        .slice(0, max);

function ensureDirs() {
    fs.mkdirSync(filesDir(), { recursive: true });
    fs.mkdirSync(jsonDir(), { recursive: true });
}

function slug(text, max = LIMITS.id) {
    const s = String(text ?? '')
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, max)
        .replace(/-+$/g, '');
    return s;
}

function parsePrice(input) {
    if (typeof input === 'number') return Number.isSafeInteger(input) && input >= 0 && input <= MAX_PRICE ? input : null;
    let s = String(input ?? '').toLowerCase().trim();
    if (!s) return null;
    if (/^(gratis|free)$/.test(s)) return 0;
    s = s.replace(/rp\.?/g, '').replace(/\s+/g, '');
    const m = s.match(/^(\d+(?:[.,]\d+)*)(k|rb|ribu|jt|juta)?$/);
    if (!m) return null;
    const [, num, suffix] = m;
    let value;
    if (suffix) {
        if (!/^\d+(?:[.,]\d+)?$/.test(num)) return null;
        const mult = suffix === 'jt' || suffix === 'juta' ? 1e6 : 1e3;
        value = Math.round(parseFloat(num.replace(',', '.')) * mult);
    } else if (/^\d+$/.test(num)) {
        value = parseInt(num, 10);
    } else if (/^\d{1,3}(?:[.,]\d{3})+$/.test(num)) {
        value = parseInt(num.replace(/[.,]/g, ''), 10);
    } else {
        return null;
    }
    return Number.isSafeInteger(value) && value >= 0 && value <= MAX_PRICE ? value : null;
}

function parseBool(v, fallback) {
    if (v === undefined || v === null || v === '') return fallback;
    if (typeof v === 'boolean') return v;
    if (typeof v === 'number') return v !== 0;
    const s = String(v).trim().toLowerCase();
    if (/^(true|on|ya|yes|y|1|aktif|ok)$/.test(s)) return true;
    if (/^(false|off|tidak|no|n|0|nonaktif|mati)$/.test(s)) return false;
    return null;
}

function parseStock(v) {
    if (v === undefined || v === null) return null;
    if (typeof v === 'string') {
        const s = v.trim().toLowerCase();
        if (!s || /^(-|unlimited|tak terbatas|tidak terbatas|ready|∞)$/.test(s)) return null;
        if (!/^\d+$/.test(s)) return NaN;
        return parseInt(s, 10);
    }
    return Number.isInteger(v) && v >= 0 ? v : NaN;
}

function parseList(v, max, itemMax) {
    const arr = Array.isArray(v) ? v : String(v ?? '').split(/[,\n]/);
    return [...new Set(arr.map((x) => clean(x, itemMax)).filter(Boolean))].slice(0, max);
}

function pick(raw, key) {
    for (const k of ALIASES[key]) if (raw[k] !== undefined) return { key: k, value: raw[k] };
    return null;
}

function normalize(raw, fallbackId) {
    if (!isObj(raw)) throw new Error('isi JSON harus berupa objek produk');
    const get = (key) => {
        const p = pick(raw, key);
        return p ? p.value : undefined;
    };

    const name = clean(get('nama'), LIMITS.nama);
    if (!name) throw new Error('"nama" wajib diisi');

    const price = parsePrice(get('harga'));
    if (price === null) throw new Error('"harga" wajib berupa angka rupiah, contoh 25000 (0 = gratis)');

    const id = slug(get('id') || fallbackId || name);
    if (!id) throw new Error('"id" tidak valid (pakai huruf, angka, dan tanda -)');

    const stock = parseStock(get('stok'));
    if (Number.isNaN(stock)) throw new Error('"stok" harus angka bulat >= 0, atau kosong untuk tak terbatas');

    const active = parseBool(get('aktif'), true);
    if (active === null) throw new Error('"aktif" harus true atau false');

    const fileRaw = get('file');
    const files = (Array.isArray(fileRaw) ? fileRaw : fileRaw ? [fileRaw] : []).map((f) => String(f).trim()).filter(Boolean);

    const image = clean(get('gambar'), 300);

    return {
        id,
        name,
        price,
        category: clean(get('kategori'), LIMITS.kategori) || DEFAULT_CATEGORY,
        description: String(get('deskripsi') ?? '')
            .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
            .trim()
            .slice(0, LIMITS.deskripsi),
        files,
        image,
        stock,
        active,
        tags: parseList(get('tag'), LIMITS.tag, LIMITS.tagLen).map((t) => t.toLowerCase()),
        note: String(get('catatan') ?? '')
            .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
            .trim()
            .slice(0, LIMITS.catatan),
    };
}

const cache = new Map();

function readSource(file) {
    let st;
    try {
        st = fs.statSync(file);
    } catch {
        cache.delete(file);
        return null;
    }
    const sig = `${st.mtimeMs}:${st.size}`;
    const hit = cache.get(file);
    if (hit && hit.sig === sig) return hit;

    const entry = { sig, items: [], problems: [] };
    const label = path.basename(file);
    try {
        const raw = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
        const list = Array.isArray(raw) ? raw : [raw];
        const stem = path.basename(file, '.json');
        list.forEach((item, index) => {
            const where = Array.isArray(raw) ? `${label} #${index + 1}` : label;
            try {
                const product = normalize(item, Array.isArray(raw) ? '' : stem);
                entry.items.push({ ...product, src: { file, index: Array.isArray(raw) ? index : null } });
            } catch (e) {
                entry.problems.push({ file: where, error: e.message });
            }
        });
    } catch (e) {
        entry.problems.push({ file: label, error: `JSON tidak valid (${String(e.message).slice(0, 80)})` });
    }
    cache.set(file, entry);
    return entry;
}

function scan() {
    const dir = jsonDir();
    const products = [];
    const problems = [];
    let names = [];
    try {
        names = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
        return { products, problems };
    }
    const candidates = [];
    for (const d of names.filter((x) => x.isFile() && /\.json$/i.test(x.name) && !/^[_.]/.test(x.name)).sort((a, b) => a.name.localeCompare(b.name))) {
        const entry = readSource(path.join(dir, d.name));
        if (!entry) continue;
        problems.push(...entry.problems);
        candidates.push(...entry.items);
    }
    const stemOf = (p) => path.basename(p.src.file, '.json');
    candidates.sort((a, b) => (stemOf(a) === a.id ? 0 : 1) - (stemOf(b) === b.id ? 0 : 1));
    const seen = new Map();
    for (const p of candidates) {
        if (seen.has(p.id)) {
            problems.push({ file: path.basename(p.src.file), error: `id "${p.id}" sudah dipakai di ${seen.get(p.id)}, produk ini dilewati` });
            continue;
        }
        seen.set(p.id, path.basename(p.src.file));
        products.push(p);
    }
    for (const key of [...cache.keys()]) if (!names.some((x) => path.join(dir, x.name) === key)) cache.delete(key);
    return { products, problems };
}

function resolveFile(name) {
    const n = String(name ?? '').trim();
    if (!n || n.includes('\0') || /^[a-z]+:\/\//i.test(n)) return null;
    const base = filesDir();
    const abs = path.resolve(base, n);
    const rel = path.relative(base, abs);
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null;
    if (rel.split(path.sep).some((part) => part.startsWith('.'))) return null;
    return abs;
}

function fileState(name) {
    const abs = resolveFile(name);
    if (!abs) return { name, ok: false, reason: 'nama file tidak valid' };
    try {
        const st = fs.statSync(abs);
        if (!st.isFile()) return { name, ok: false, reason: 'bukan file' };
        const real = fs.realpathSync(abs);
        const base = fs.realpathSync(filesDir());
        if (real !== base && !real.startsWith(base + path.sep)) return { name, ok: false, reason: 'di luar folder file produk' };
        return { name, ok: true, abs: real, size: st.size };
    } catch {
        return { name, ok: false, reason: 'file tidak ada di folder fileproduk/' };
    }
}

function status(p) {
    const problems = [];
    const files = p.files.map(fileState);
    const missing = files.filter((f) => !f.ok);
    if (!p.active) problems.push('nonaktif');
    if (!p.files.length && !p.note) problems.push('belum ada file (kirim file dengan .setfile) atau catatan pengiriman');
    if (missing.length) problems.push(`file bermasalah: ${missing.map((f) => `${f.name} (${f.reason})`).join(', ')}`);
    if (p.price > 0 && p.price < minPrice()) problems.push(`harga di bawah minimum ${rp(minPrice())}`);
    const visible = problems.length === 0;
    const soldOut = p.stock !== null && p.stock <= 0;
    return { visible, buyable: visible && !soldOut, soldOut, problems, files };
}

const byCategoryThenName = (a, b) => a.category.localeCompare(b.category, 'id') || a.name.localeCompare(b.name, 'id') || a.id.localeCompare(b.id);

function list({ all = false } = {}) {
    const { products } = scan();
    return products.filter((p) => all || status(p).visible).sort(byCategoryThenName);
}

const problems = () => scan().problems;

function get(id) {
    const key = slug(id);
    return key ? scan().products.find((p) => p.id === key) || null : null;
}

function categories() {
    const map = new Map();
    for (const p of list()) {
        const k = p.category.toLowerCase();
        map.set(k, { name: map.get(k)?.name || p.category, count: (map.get(k)?.count || 0) + 1 });
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'id'));
}

const STOP = new Set(['yang', 'untuk', 'buat', 'dan', 'atau', 'dengan', 'dari', 'ada', 'gak', 'ga', 'nggak', 'dong', 'ya', 'kak', 'min', 'bot', 'produk', 'cari', 'carikan', 'mau', 'pengen', 'butuh', 'tolong', 'apa', 'aja', 'saja', 'yg', 'the', 'a', 'an', 'for', 'of']);

function tokens(q, { keepStop = false } = {}) {
    const all = String(q ?? '')
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter(Boolean);
    const kept = all.filter((t) => keepStop || !STOP.has(t));
    return kept.length ? kept : all;
}

function haystack(p) {
    return {
        name: p.name.toLowerCase(),
        id: p.id,
        tags: p.tags.join(' '),
        category: p.category.toLowerCase(),
        description: p.description.toLowerCase(),
    };
}

function search({ query = '', category = '', maxPrice = null, limit = 8 } = {}) {
    let items = list();
    const cat = String(category || '').trim().toLowerCase();
    if (cat) items = items.filter((p) => p.category.toLowerCase() === cat || p.category.toLowerCase().includes(cat));
    if (Number.isFinite(maxPrice) && maxPrice !== null) items = items.filter((p) => p.price <= maxPrice);

    const toks = tokens(query);
    if (String(query || '').trim() && toks.length) {
        items = items
            .map((p) => {
                const h = haystack(p);
                let score = 0;
                for (const t of toks) {
                    if (h.name.includes(t)) score += 5;
                    if (h.id.includes(t)) score += 3;
                    if (h.tags.includes(t)) score += 3;
                    if (h.category.includes(t)) score += 2;
                    if (h.description.includes(t)) score += 1;
                }
                return { p, score };
            })
            .filter((x) => x.score > 0)
            .sort((a, b) => b.score - a.score || a.p.price - b.p.price)
            .map((x) => x.p);
    }
    return items.slice(0, Math.max(1, Math.min(50, limit | 0 || 8)));
}

function find(query, { allowNumber = true } = {}) {
    const q = String(query ?? '').trim();
    if (!q) return {};
    const items = list();

    const byId = items.find((p) => p.id === slug(q));
    if (byId) return { product: byId };

    if (allowNumber && /^\d{1,3}$/.test(q)) {
        const p = items[parseInt(q, 10) - 1];
        return p ? { product: p } : {};
    }

    const lower = q.toLowerCase();
    const exact = items.filter((p) => p.name.toLowerCase() === lower);
    if (exact.length === 1) return { product: exact[0] };

    const toks = tokens(q, { keepStop: true });
    const hits = items.filter((p) => {
        const h = haystack(p);
        const blob = `${h.name} ${h.id} ${h.tags}`;
        return toks.every((t) => blob.includes(t));
    });
    if (hits.length === 1) return { product: hits[0] };
    if (hits.length > 1) {
        const starts = hits.filter((p) => p.name.toLowerCase().startsWith(lower));
        if (starts.length === 1) return { product: starts[0] };
        return { candidates: hits.slice(0, 8) };
    }
    return {};
}

function writeJson(file, data) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`);
    fs.renameSync(tmp, file);
    cache.delete(file);
}

function uniqueId(base) {
    const root = slug(base) || 'produk';
    const taken = new Set(scan().products.map((p) => p.id));
    let id = root;
    for (let n = 2; taken.has(id) || fs.existsSync(path.join(jsonDir(), `${id}.json`)); n++) {
        id = `${root.slice(0, LIMITS.id - String(n).length - 1)}-${n}`;
    }
    return id;
}

const fileValue = (files) => (files.length === 1 ? files[0] : files);

function create({ name, price, category, description, files = [], image = '', stock = null, tags = [], note = '' }) {
    ensureDirs();
    const id = uniqueId(name);
    const doc = {
        id,
        nama: clean(name, LIMITS.nama),
        harga: price,
        kategori: clean(category, LIMITS.kategori) || DEFAULT_CATEGORY,
        deskripsi: String(description || '').trim().slice(0, LIMITS.deskripsi),
        file: fileValue(files),
        gambar: image || '',
        stok: stock,
        aktif: true,
        tag: tags,
        catatan: note || '',
        dibuat: new Date().toISOString(),
    };
    normalize(doc, id);
    const file = path.join(jsonDir(), `${id}.json`);
    writeJson(file, doc);
    return get(id);
}

function sourceOf(id) {
    const p = get(id);
    if (!p) return null;
    const raw = JSON.parse(fs.readFileSync(p.src.file, 'utf8').replace(/^\uFEFF/, ''));
    const target = p.src.index === null ? raw : raw[p.src.index];
    return { product: p, raw, target };
}

function update(id, patch) {
    const src = sourceOf(id);
    if (!src) throw new Error('Produk tidak ditemukan.');
    const next = { ...src.target };
    for (const [key, value] of Object.entries(patch)) {
        if (!ALIASES[key] || key === 'id') throw new Error(`Field "${key}" tidak dikenal.`);
        const found = pick(next, key);
        const k = found ? found.key : ALIASES[key][0];
        next[k] = key === 'file' && Array.isArray(value) ? fileValue(value) : value;
        if (found) for (const alias of ALIASES[key]) if (alias !== k && alias in next) delete next[alias];
    }
    normalize(next, src.product.id);
    next.diubah = new Date().toISOString();
    if (src.product.src.index === null) writeJson(src.product.src.file, next);
    else {
        src.raw[src.product.src.index] = next;
        writeJson(src.product.src.file, src.raw);
    }
    return get(src.product.id);
}

function remove(id) {
    const src = sourceOf(id);
    if (!src) return null;
    fs.mkdirSync(trashDir(), { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    fs.writeFileSync(path.join(trashDir(), `${src.product.id}-${stamp}.json`), `${JSON.stringify(src.target, null, 2)}\n`);
    if (src.product.src.index === null) {
        fs.unlinkSync(src.product.src.file);
        cache.delete(src.product.src.file);
    } else {
        src.raw.splice(src.product.src.index, 1);
        writeJson(src.product.src.file, src.raw);
    }
    return src.product;
}

function consumeStock(id) {
    const p = get(id);
    if (!p || p.stock === null) return p;
    return update(id, { stok: Math.max(0, p.stock - 1) });
}

const MIME_BY_EXT = {
    zip: 'application/zip',
    rar: 'application/vnd.rar',
    '7z': 'application/x-7z-compressed',
    tar: 'application/x-tar',
    gz: 'application/gzip',
    pdf: 'application/pdf',
    apk: 'application/vnd.android.package-archive',
    txt: 'text/plain',
    md: 'text/markdown',
    csv: 'text/csv',
    json: 'application/json',
    js: 'text/javascript',
    html: 'text/html',
    css: 'text/css',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ppt: 'application/vnd.ms-powerpoint',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    mp3: 'audio/mpeg',
    m4a: 'audio/mp4',
    ogg: 'audio/ogg',
    opus: 'audio/ogg',
    wav: 'audio/wav',
    mp4: 'video/mp4',
    mkv: 'video/x-matroska',
    webm: 'video/webm',
    mov: 'video/quicktime',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    gif: 'image/gif',
};

const extOf = (name) => path.extname(String(name || '')).slice(1).toLowerCase();
const mimeOf = (name) => MIME_BY_EXT[extOf(name)] || 'application/octet-stream';

function extFromMime(mime) {
    const m = String(mime || '').split(';')[0].trim().toLowerCase();
    if (m === 'audio/mpeg') return 'mp3';
    if (m === 'image/jpeg') return 'jpg';
    if (m === 'audio/ogg') return 'ogg';
    return Object.keys(MIME_BY_EXT).find((k) => MIME_BY_EXT[k] === m) || '';
}

module.exports = {
    mimeOf,
    extOf,
    extFromMime,
    ALIASES,
    LIMITS,
    DEFAULT_CATEGORY,
    enabled,
    filesDir,
    jsonDir,
    minPrice,
    rp,
    slug,
    clean,
    parsePrice,
    parseBool,
    parseStock,
    parseList,
    ensureDirs,
    resolveFile,
    fileState,
    status,
    list,
    problems,
    get,
    categories,
    search,
    find,
    create,
    update,
    remove,
    consumeStock,
};
