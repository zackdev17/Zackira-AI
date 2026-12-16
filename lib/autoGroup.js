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

const chalk = require('chalk');
const settings = require('./groupSettings.js');
const tools = require('./groupTools.js');
const { runWithBot, mainCtx } = require('./botContext.js');

const TICK_MS = 20000;
const MAX_TRIES = 3;
const GAP_MS = 900;
const MIN_ONCE_MS = 60000;
const MAX_ONCE_MS = 30 * 86400000;
const MAX_ONCE_PER_GROUP = 4;

const tz = () => process.env.AUTOGC_TZ || 'Asia/Jakarta';
const graceMin = () => Math.max(1, parseInt(process.env.AUTOGC_GRACE_MIN, 10) || 10);
const tzLabel = () => (tz() === 'Asia/Jakarta' ? 'WIB' : tz());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ACTIONS = ['open', 'close'];
const verb = (a) => (a === 'close' ? 'tutup' : 'buka');

function validZone() {
    try {
        new Intl.DateTimeFormat('id-ID', { timeZone: tz() });
        return true;
    } catch {
        return false;
    }
}

function parts(ms = Date.now()) {
    const f = new Intl.DateTimeFormat('en-CA', { timeZone: validZone() ? tz() : 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    const o = Object.fromEntries(f.formatToParts(new Date(ms)).map((p) => [p.type, p.value]));
    const hour = parseInt(o.hour, 10) % 24;
    const minute = parseInt(o.minute, 10);
    return { date: `${o.year}-${o.month}-${o.day}`, hm: `${String(hour).padStart(2, '0')}:${o.minute}`, minutes: hour * 60 + minute, ddmm: `${o.day}/${o.month}` };
}

function parseTime(input) {
    const s = String(input || '').trim().toLowerCase().replace(/wib$|wita$|wit$/, '');
    const m = /^(\d{1,2})(?:[:.](\d{2}))?$/.exec(s) || /^(\d{2})(\d{2})$/.exec(s);
    if (!m) return null;
    const h = parseInt(m[1], 10);
    const min = m[2] === undefined ? 0 : parseInt(m[2], 10);
    if (h > 23 || min > 59) return null;
    return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

const toMin = (hm) => parseInt(hm.slice(0, 2), 10) * 60 + parseInt(hm.slice(3), 10);

function parseDuration(input) {
    const s = String(input || '').trim().toLowerCase().replace(/\s+/g, '');
    const m = /^(?:(\d+)(?:d|hari))?(?:(\d+)(?:j|jam|hour|hours))?(?:(\d+)(?:m|mnt|min|menit))?$/.exec(s);
    if (!m || !s || (!m[1] && !m[2] && !m[3])) return null;
    const ms = ((parseInt(m[1], 10) || 0) * 1440 + (parseInt(m[2], 10) || 0) * 60 + (parseInt(m[3], 10) || 0)) * 60000;
    return ms > 0 ? ms : null;
}

function fmtDuration(ms) {
    let min = Math.max(1, Math.round(ms / 60000));
    const d = Math.floor(min / 1440);
    min -= d * 1440;
    const h = Math.floor(min / 60);
    min -= h * 60;
    return [d && `${d} hari`, h && `${h} jam`, min && `${min} menit`].filter(Boolean).join(' ') || '1 menit';
}

function fmtAt(ms, now = Date.now()) {
    const p = parts(ms);
    const today = parts(now);
    let suffix = '';
    if (p.date !== today.date) suffix = p.date === parts(now + 86400000).date ? ' (besok)' : ` (${p.ddmm})`;
    return `${p.hm} ${tzLabel()}${suffix}`;
}

const OPEN = ['buka', 'open'];
const CLOSE = ['tutup', 'close'];
const FOR = ['selama', 'lama', 'for'];
const OFF = ['off', 'hapus', 'reset', 'batal', 'stop', 'matikan', 'nonaktif'];
const UNITS = new Set(['m', 'mnt', 'min', 'menit', 'j', 'jam', 'hour', 'hours', 'd', 'hari']);

const actionOf = (w) => (OPEN.includes(w) ? 'open' : CLOSE.includes(w) ? 'close' : null);
function mergeUnits(tokens) {
    const out = [];
    for (let i = 0; i < tokens.length; i++) {
        if (/^\d+$/.test(tokens[i]) && UNITS.has(tokens[i + 1])) out.push(tokens[i] + tokens[++i]);
        else out.push(tokens[i]);
    }
    return out;
}

function durationError(raw) {
    return `Durasi "${raw}" tidak valid. Pakai satuan m (menit), j (jam), d (hari), contoh: 30m, 2j, 1j30m, 1d. Maksimal ${fmtDuration(MAX_ONCE_MS)}.`;
}

function parseCommand(args) {
    const t = mergeUnits(args.map((x) => String(x).toLowerCase()));
    if (!t.length) return { op: 'status' };
    if (['help', 'bantuan', '?'].includes(t[0])) return { op: 'help' };
    if (['list', 'daftar'].includes(t[0])) return { op: 'list' };
    if (OFF.includes(t[0])) {
        const w = t[1];
        if (!w || w === 'semua' || w === 'all') return { op: 'off', which: 'all' };
        if (/^\d+$/.test(w)) return { op: 'off', which: 'all', index: parseInt(w, 10) };
        const a = actionOf(w);
        return a ? { op: 'off', which: a } : { error: 'Pakai: off, off tutup, off buka, atau off <nomor> (lihat list).' };
    }

    const set = { op: 'set', daily: {}, once: [], now: [] };
    for (let i = 0; i < t.length; i += 2) {
        const action = actionOf(t[i]);
        if (!action) return { error: `"${t[i]}" tidak dikenal. Pakai kata tutup atau buka.` };
        const next = t[i + 1];
        if (!next) return { error: `Sebutkan waktunya setelah "${t[i]}".` };

        if (FOR.includes(next)) {
            const ms = parseDuration(t[i + 2]);
            if (!ms || ms < MIN_ONCE_MS || ms > MAX_ONCE_MS) return { error: durationError(t[i + 2] || '') };
            set.now.push({ action, ms });
            i += 1;
            continue;
        }
        const hm = parseTime(next);
        if (hm) {
            set.daily[action] = hm;
            continue;
        }
        const ms = parseDuration(next);
        if (!ms || ms < MIN_ONCE_MS || ms > MAX_ONCE_MS) {
            return { error: /^\d+$/.test(next) ? `"${next}" bukan jam yang valid (00:00 sampai 23:59). Untuk durasi tambahkan satuan, mis. ${next}m atau ${next}j.` : durationError(next) };
        }
        set.once.push({ action, ms });
    }
    if (set.daily.open && set.daily.close && set.daily.open === set.daily.close) return { error: 'Jam buka dan jam tutup tidak boleh sama.' };
    return set;
}


const emptySchedule = () => ({ open: null, close: null, once: [], fired: {} });

function normalize(raw) {
    const s = { ...emptySchedule(), ...(raw || {}) };
    s.once = Array.isArray(s.once) ? s.once.filter((o) => o && ACTIONS.includes(o.action) && Number.isFinite(o.at)) : [];
    s.fired = s.fired && typeof s.fired === 'object' ? s.fired : {};
    return s;
}

const isEmpty = (s) => !s.open && !s.close && !s.once.length;
const get = (jid) => normalize(settings.get(jid).autogc);

function mutate(jid, fn) {
    const next = normalize(settings.get(jid).autogc);
    fn(next);
    settings.set(jid, { autogc: isEmpty(next) ? null : next });
    return next;
}

function setDaily(jid, { open, close }, by) {
    const now = Date.now();
    const nowMin = parts(now).minutes;
    return mutate(jid, (s) => {
        for (const [action, hm] of [['open', open], ['close', close]]) {
            if (!hm) continue;
            s[action] = hm;
            const diff = (nowMin - toMin(hm) + 1440) % 1440;
            if (diff <= graceMin()) s.fired[action] = parts(now - diff * 60000).date;
            else delete s.fired[action];
        }
        s.by = by || s.by;
        s.updatedAt = now;
    });
}

function addOnce(jid, action, at, kind = 'manual') {
    return mutate(jid, (s) => {
        s.once = s.once.filter((o) => o.action !== action);
        s.once.push({ id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, action, at, kind });
        s.once = s.once.slice(-MAX_ONCE_PER_GROUP);
    });
}

function clear(jid, which = 'all') {
    return mutate(jid, (s) => {
        for (const a of ACTIONS) {
            if (which === 'all' || which === a) {
                s[a] = null;
                s.once = s.once.filter((o) => o.action !== a);
                delete s.fired[a];
            }
        }
    });
}

function entries() {
    return settings
        .all()
        .map(([jid, v]) => [jid, normalize(v.autogc)])
        .filter(([, s]) => !isEmpty(s))
        .sort((a, b) => a[0].localeCompare(b[0]));
}

function nextDaily(hm, now = Date.now()) {
    const minuteStart = Math.floor(now / 60000) * 60000;
    const diff = (toMin(hm) - parts(now).minutes + 1440) % 1440 || 1440;
    return minuteStart + diff * 60000;
}

function nextOf(s, action, now = Date.now()) {
    const times = [];
    if (s[action]) times.push(nextDaily(s[action], now));
    for (const o of s.once) if (o.action === action) times.push(Math.max(o.at, now));
    return times.length ? Math.min(...times) : null;
}

async function apply(zack, jid, action) {
    let meta;
    try {
        meta = await tools.getMeta(zack, jid, true);
    } catch (e) {
        return { ok: false, reason: 'meta', error: e.message };
    }
    if (!!meta.announce === (action === 'close')) return { ok: true, skipped: true, meta };
    if (!tools.isBotAdmin(zack, meta)) return { ok: false, reason: 'not_admin', meta };
    try {
        await zack.groupSettingUpdate(jid, action === 'close' ? 'announcement' : 'not_announcement');
    } catch (e) {
        return { ok: false, reason: 'update', error: e.message, meta };
    }
    tools.dropMeta(zack, jid);
    return { ok: true, meta };
}

function noticeText(action, s) {
    const head = action === 'close' ? '🔒 *Grup ditutup otomatis.* Hanya admin yang bisa kirim pesan.' : '🔓 *Grup dibuka otomatis.* Semua anggota bisa kirim pesan.';
    const back = nextOf(s, action === 'close' ? 'open' : 'close');
    const tail = back ? `\n${action === 'close' ? 'Dibuka lagi' : 'Ditutup lagi'} pukul ${fmtAt(back)}.` : '';
    return `${head}${tail}`;
}

const reasonText = (r) =>
    ({
        not_admin: 'bot bukan admin grup. Jadikan bot admin supaya jadwal bisa berjalan.',
        meta: 'data grup tidak bisa dibaca (bot mungkin sudah keluar dari grup).',
        update: 'WhatsApp menolak perubahan pengaturan grup.',
    }[r.reason] || 'terjadi kesalahan.');

const tries = new Map();

async function runEvent(zack, jid, action, key) {
    const r = await apply(zack, jid, action);
    if (r.ok) {
        tries.delete(key);
        if (!r.skipped) {
            const s = get(jid);
            await zack.sendMessage(jid, { text: noticeText(action, s) }, { quoted: null }).catch(() => {});
            console.log(chalk.cyan(`[AUTOGC] ${jid} ${action === 'close' ? 'ditutup' : 'dibuka'}`));
            await sleep(GAP_MS);
        }
        return 'done';
    }
    const n = (tries.get(key) || 0) + 1;
    tries.set(key, n);
    console.log(chalk.yellow(`[AUTOGC] ${jid} gagal ${verb(action)} (${n}/${MAX_TRIES}): ${r.reason}${r.error ? ` ${r.error}` : ''}`));
    if (n < MAX_TRIES) return 'retry';
    tries.delete(key);
    await zack.sendMessage(jid, { text: `⚠️ Timer otomatis gagal *${verb(action)}* grup: ${reasonText(r)}` }, { quoted: null }).catch(() => {});
    if (r.reason === 'meta' && /item-not-found|forbidden/i.test(r.error || '')) {
        mutate(jid, (s) => Object.assign(s, { open: null, close: null, once: [] }));
        console.log(chalk.yellow(`[AUTOGC] ${jid} jadwal dihapus (bot tidak lagi di grup)`));
    }
    return 'done';
}

async function tickBot(zack, now = Date.now()) {
    const nowP = parts(now);
    for (const [jid] of entries()) {
        const s = get(jid);
        const due = [];

        for (const a of ACTIONS) {
            if (!s[a]) continue;
            const diff = (nowP.minutes - toMin(s[a]) + 1440) % 1440;
            if (diff > graceMin()) continue;
            const occurrence = parts(now - diff * 60000).date;
            if (s.fired[a] === occurrence) continue;
            due.push({ kind: 'daily', action: a, diff, occurrence, key: `${jid}|${a}|${occurrence}` });
        }
        for (const o of s.once) {
            if (o.at <= now) due.push({ kind: 'once', action: o.action, diff: Math.floor((now - o.at) / 60000), id: o.id, key: `${jid}|once|${o.id}` });
        }
        due.sort((a, b) => b.diff - a.diff);

        for (const ev of due) {
            const result = await runEvent(zack, jid, ev.action, ev.key);
            if (result !== 'done') continue;
            mutate(jid, (cur) => {
                if (ev.kind === 'daily') cur.fired[ev.action] = ev.occurrence;
                else cur.once = cur.once.filter((o) => o.id !== ev.id);
            });
        }
    }
}

let mainSock = null;
let timer = null;
let busy = false;

async function tick() {
    if (busy) return;
    busy = true;
    try {
        if (mainSock) await runWithBot(mainCtx, () => tickBot(mainSock));
        let subs = [];
        try {
            subs = [...require('./jadibot.js').bots.values()];
        } catch {}
        for (const e of subs) {
            if (e.sock && e.status === 'online') await runWithBot(e.ctx, () => tickBot(e.sock));
        }
    } catch (e) {
        console.log(chalk.red('[AUTOGC] error:'), e.message);
    } finally {
        busy = false;
    }
}

function start(zack) {
    mainSock = zack;
    if (timer) return;
    timer = setInterval(tick, TICK_MS);
    timer.unref?.();
    setTimeout(tick, 5000).unref?.();
}

function stop() {
    clearInterval(timer);
    timer = null;
    mainSock = null;
}

module.exports = {
    ACTIONS,
    MIN_ONCE_MS,
    MAX_ONCE_MS,
    tz,
    tzLabel,
    graceMin,
    verb,
    parts,
    parseTime,
    parseDuration,
    fmtDuration,
    fmtAt,
    parseCommand,
    get,
    setDaily,
    addOnce,
    clear,
    entries,
    nextDaily,
    nextOf,
    apply,
    tickBot,
    tick,
    start,
    stop,
};
