/*
 * ZACKIRA AI - WhatsApp bot with AI, made by ZACK
 * (c) 2026 ZACK. Free and open source.
 *
 * Don't sell this script or re-upload it without my permission.
 * If you modify or share it, keep this header and credit me as the original author.
 * Please don't remove or change the watermark.
 */

/*
 * Pemasangan paket npm otomatis untuk command hasil .addcase.
 *
 * Memasang paket dari kode yang ditempel berarti menjalankan kode orang lain di
 * servermu, jadi ada beberapa pengaman:
 *   - hanya nama paket dari registry npm (tidak ada URL, git, atau path)
 *   - versi dikunci persis, dan dipilih versi terbaru yang sudah rilis minimal
 *     ADDCASE_MIN_PKG_AGE_DAYS hari (bawaan 7), supaya versi yang baru diunggah
 *     tidak langsung terpasang
 *   - --ignore-scripts: skrip pemasangan paket tidak dijalankan
 *   - nama yang mirip paket populer tapi kurang dikenal ditolak (salah ketik / paket tiruan)
 *   - maksimal 5 paket per perintah, dan semua pemasangan dicatat
 *
 * ADDCASE_AUTO_INSTALL=false mematikan fitur ini.
 */

const fs = require('fs');
const path = require('path');
const Module = require('module');
const { execFile } = require('child_process');
const axios = require('axios');

const ROOT = path.join(__dirname, '..');
const CUSTOM = path.join(ROOT, 'commands', 'custom');
const REGISTRY = 'https://registry.npmjs.org';
const MAX_PKGS = 5;
const INSTALL_TIMEOUT = 240000;
const LOW_DOWNLOADS = 50000;

class DepError extends Error {
    constructor(message) {
        super(message);
        this.name = 'DepError';
    }
}

const autoInstallEnabled = () => String(process.env.ADDCASE_AUTO_INSTALL || 'true').toLowerCase() !== 'false';
const minAgeDays = () => {
    const n = Number(process.env.ADDCASE_MIN_PKG_AGE_DAYS);
    return Number.isFinite(n) && n >= 0 ? n : 7;
};

// ---------------------------------------------------------------- membaca kebutuhan paket

const BUILTINS = new Set(Module.builtinModules);

// "@scope/nama/sub" -> "@scope/nama", "nama/sub" -> "nama". null kalau bukan paket npm (relatif, bawaan Node, node:).
function packageOf(spec) {
    spec = String(spec || '').trim();
    if (!spec || /^[./]/.test(spec) || /^(node|file|data|http|https|git|npm|github):/i.test(spec)) return null;
    const parts = spec.split('/');
    const name = spec.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
    if (BUILTINS.has(name) || BUILTINS.has(spec)) return null;
    return name;
}

// Nama paket yang aman untuk diteruskan ke npm: tidak ada URL, git, path, atau spasi.
const NAME_RE = /^(?:@[A-Za-z0-9][A-Za-z0-9._~-]*\/)?[A-Za-z0-9][A-Za-z0-9._~-]*$/;
const validName = (n) => typeof n === 'string' && n.length <= 214 && NAME_RE.test(n);

// info = hasil scan() dari addcase.js (penanda posisi kode), supaya require di komentar/string diabaikan.
function scanSpecifiers(src, info) {
    const found = new Set();
    const isCode = (i) => !info || !!info.code[i];
    const add = (spec, idx) => {
        if (isCode(idx)) found.add(spec);
    };
    let m;
    const calls = /\b(?:require|import)\s*\(\s*(['"`])([^'"`\n]+?)\1\s*\)/g;
    while ((m = calls.exec(src))) add(m[2], m.index);
    const stat = /^[ \t]*(?:import\s+(?:[^'"`;]*?\s+from\s+)?|export\s+[^'"`;]*?\s+from\s+)(['"`])([^'"`\n]+?)\1/gm;
    while ((m = stat.exec(src))) add(m[2], m.index + m[0].search(/\S/));
    return [...found];
}

function isInstalled(name) {
    try {
        require.resolve(name, { paths: [CUSTOM, ROOT] });
        return true;
    } catch (e) {
        // paket ada tapi tidak bisa di-require (mis. ESM murni) tetap dianggap terpasang
        return !(e && e.code === 'MODULE_NOT_FOUND');
    }
}

// ---------------------------------------------------------------- pengaman nama

const POPULAR = (
    'axios lodash express moment moment-timezone dayjs cheerio node-fetch got request chalk uuid fs-extra jimp sharp canvas ytdl-core yt-search youtube-sr play-dl ' +
    'fluent-ffmpeg ffmpeg-static baileys pino qrcode qrcode-terminal mongoose mongodb ws cors dotenv form-data cross-fetch node-cron cron nodemailer jsdom puppeteer playwright ' +
    'colors ora yargs commander minimist async bluebird underscore ramda rxjs typescript webpack jest mocha chai sinon react vue jquery bootstrap socket.io mysql mysql2 pg redis ' +
    'sqlite3 better-sqlite3 lowdb nanoid shortid crypto-js bcrypt bcryptjs jsonwebtoken passport multer body-parser cookie-parser morgan helmet compression glob rimraf mkdirp ' +
    'semver debug winston bunyan ejs pug handlebars marked markdown-it sanitize-html validator joi yup zod mime mime-types file-type image-size node-webpmux ' +
    'wa-sticker-formatter awesome-phonenumber libphonenumber-js openai groq-sdk tough-cookie https-proxy-agent socks-proxy-agent yt-dlp-wrap youtube-dl-exec node-schedule ' +
    'express-session cors-anywhere qs querystring-es3 string-similarity similarity fuse.js luxon date-fns numeral accounting big.js decimal.js mathjs'
).split(/\s+/);

// Jarak edit yang menghitung dua huruf bersebelahan yang tertukar ("axois" vs "axios") sebagai 1 langkah.
function lev(a, b) {
    const m = a.length;
    const n = b.length;
    if (!m) return n;
    if (!n) return m;
    const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
    for (let j = 0; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) {
        for (let j = 1; j <= n; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
        }
    }
    return d[m][n];
}

function projectDeps() {
    try {
        const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
        return Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
    } catch {
        return [];
    }
}

// Nama yang hampir sama dengan paket populer (tapi bukan paket itu sendiri) -> kemungkinan salah ketik / typosquat.
function similarTo(name) {
    if (name.startsWith('@') || name.length < 4) return null;
    const known = [...new Set([...POPULAR, ...projectDeps()])];
    if (known.includes(name)) return null;
    for (const p of known) {
        if (p.startsWith('@') || p.length < 4) continue;
        const d = lev(name, p);
        if (d > 0 && d <= (p.length >= 8 ? 2 : 1)) return p;
    }
    return null;
}

// ---------------------------------------------------------------- registry

async function registryDoc(name) {
    const url = `${REGISTRY}/${name.replace('/', '%2F')}`;
    let res;
    try {
        res = await axios.get(url, { headers: { Accept: 'application/json' }, timeout: 25000, maxContentLength: 40 * 1024 * 1024, validateStatus: () => true });
    } catch (e) {
        throw new DepError(`Tidak bisa menghubungi registry npm untuk "${name}": ${e.code || e.message}`);
    }
    if (res.status === 404) throw new DepError(`Paket "${name}" tidak ada di npm. Mungkin nama paketnya salah.`);
    if (res.status !== 200 || !res.data || typeof res.data !== 'object') throw new DepError(`Registry npm membalas HTTP ${res.status} untuk "${name}".`);
    return res.data;
}

async function weeklyDownloads(name) {
    try {
        const res = await axios.get(`https://api.npmjs.org/downloads/point/last-week/${name}`, { timeout: 8000, validateStatus: () => true });
        if (res.status === 200 && res.data && Number.isFinite(res.data.downloads)) return res.data.downloads;
    } catch {
        /* tidak wajib */
    }
    return null;
}

// Versi terbaru yang sudah rilis cukup lama dan bukan prarilis. Yang deprecated hanya dipakai kalau tidak ada pilihan lain.
function pickVersion(doc, name) {
    const versions = doc.versions || {};
    const time = doc.time || {};
    const latest = doc['dist-tags'] && doc['dist-tags'].latest;
    const minMs = minAgeDays() * 86400000;
    const now = Date.now();
    const ordered = Object.keys(versions)
        .filter((v) => !v.includes('-'))
        .sort((a, b) => (Date.parse(time[b]) || 0) - (Date.parse(time[a]) || 0))
        .slice(0, 80);
    const candidates = [...new Set([latest, ...ordered].filter((v) => v && versions[v] && !v.includes('-')))];

    let newest = null;
    let deprecatedFallback = null;
    for (const v of candidates) {
        const t = Date.parse(time[v]);
        if (Number.isFinite(t) && now - t < minMs) {
            if (!newest) newest = { v, days: Math.floor((now - t) / 86400000) };
            continue;
        }
        const meta = versions[v];
        if (meta.deprecated) {
            deprecatedFallback = deprecatedFallback || v;
            continue;
        }
        return { version: v, deprecated: false, installScript: !!meta.hasInstallScript };
    }
    if (deprecatedFallback) return { version: deprecatedFallback, deprecated: true, installScript: !!versions[deprecatedFallback].hasInstallScript };
    if (newest) {
        throw new DepError(`Semua versi "${name}" dirilis kurang dari ${minAgeDays()} hari lalu (terbaru ${newest.v}, ${newest.days} hari). Ditolak demi keamanan, coba lagi nanti atau pasang manual.`);
    }
    throw new DepError(`Tidak ada versi "${name}" yang bisa dipasang.`);
}

// ---------------------------------------------------------------- pemasangan

function npmInstall(specs) {
    const win = process.platform === 'win32';
    const args = ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--save-exact', '--loglevel=error', ...specs];
    return new Promise((resolve, reject) => {
        execFile(
            win ? 'npm.cmd' : 'npm',
            args,
            {
                cwd: ROOT,
                timeout: INSTALL_TIMEOUT,
                maxBuffer: 8 * 1024 * 1024,
                shell: win, // nama paket sudah divalidasi ketat (huruf, angka, . _ ~ - dan @scope/)
                env: { ...process.env, npm_config_ignore_scripts: 'true', npm_config_audit: 'false', npm_config_fund: 'false', npm_config_update_notifier: 'false', npm_config_progress: 'false' },
            },
            (err, _out, stderr) => {
                if (!err) return resolve();
                const tail = String(stderr || err.message).trim().split('\n').slice(-3).join(' | ').slice(0, 300);
                let why = tail;
                if (err.killed) why = 'waktu pemasangan habis';
                else if (/EACCES|EPERM/.test(tail)) why = `tidak punya izin menulis ke folder bot (${tail})`;
                else if (/ENOTFOUND|ETIMEDOUT|ECONNRESET|EAI_AGAIN/.test(tail)) why = `tidak bisa menghubungi npm (${tail})`;
                else if (err.code === 'ENOENT') why = 'npm tidak ditemukan di server ini';
                reject(new DepError(`npm install gagal: ${why}`));
            }
        );
    });
}

let installer = npmInstall;
function _setInstaller(fn) {
    installer = fn || npmInstall;
}

function audit(line) {
    try {
        fs.mkdirSync(CUSTOM, { recursive: true });
        fs.appendFileSync(path.join(CUSTOM, '.install.log'), `${new Date().toISOString()} ${line}\n`);
    } catch {
        /* log tidak wajib */
    }
}

// Memasang paket yang belum ada. Hasil: { installed: [{name, version, warnings}], warnings: [...] }
async function ensureNames(names) {
    const todo = [...new Set(names)].filter((n) => n && !isInstalled(n));
    if (!todo.length) return { installed: [], warnings: [] };

    if (!autoInstallEnabled()) {
        throw new DepError(`Paket belum terpasang: ${todo.join(', ')}. Pasang manual dengan: npm i ${todo.join(' ')} (pemasangan otomatis dimatikan lewat ADDCASE_AUTO_INSTALL=false).`);
    }
    if (todo.length > MAX_PKGS) {
        throw new DepError(`Kode ini butuh ${todo.length} paket (${todo.join(', ')}), melebihi batas ${MAX_PKGS} per perintah. Pasang manual dengan: npm i ${todo.join(' ')}`);
    }

    const plan = [];
    for (const name of todo) {
        if (!validName(name)) throw new DepError(`Nama paket "${name.slice(0, 60)}" tidak valid. Hanya nama dari registry npm yang diterima (bukan URL, git, atau path).`);
        const doc = await registryDoc(name);
        const pick = pickVersion(doc, name);
        const warnings = [];

        const near = similarTo(name);
        const downloads = await weeklyDownloads(name);
        if (near && (downloads == null || downloads < LOW_DOWNLOADS)) {
            throw new DepError(`Nama paket "${name}" mirip dengan "${near}" tapi kurang dikenal${downloads == null ? '' : ` (${downloads} unduhan/minggu)`}. Kemungkinan salah ketik atau paket tiruan berbahaya, jadi tidak dipasang. Maksudmu "${near}"?`);
        }
        if (downloads != null && downloads < 500) warnings.push(`"${name}" kurang populer (${downloads} unduhan/minggu)`);
        if (pick.deprecated) warnings.push(`"${name}@${pick.version}" ditandai deprecated`);
        if (pick.installScript) warnings.push(`"${name}" punya skrip pemasangan yang dilewati (kalau butuh build native, jalankan: npm rebuild ${name})`);
        plan.push({ name, version: pick.version, warnings });
    }

    await installer(plan.map((p) => `${p.name}@${p.version}`));

    for (const p of plan) {
        if (!isInstalled(p.name)) throw new DepError(`"${p.name}" sudah dipasang tapi tidak bisa ditemukan oleh Node. Coba restart bot.`);
        audit(`install ${p.name}@${p.version}`);
    }
    return { installed: plan, warnings: plan.flatMap((p) => p.warnings) };
}

// Memindai kode, lalu memasang paket yang belum ada.
async function ensureDeps(source, info) {
    const names = scanSpecifiers(source, info).map(packageOf).filter(Boolean);
    return ensureNames(names);
}

module.exports = {
    DepError,
    autoInstallEnabled,
    packageOf,
    validName,
    scanSpecifiers,
    isInstalled,
    similarTo,
    pickVersion,
    ensureNames,
    ensureDeps,
    _setInstaller,
};
