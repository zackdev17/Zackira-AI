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

const outputCapture = require('./outputCapture.js');
const { current, getVar } = require('./botContext.js');
const { CATEGORIES } = require('./categories.js');

const TOOL_NAMES = new Set(['run_command', 'find_command']);
const MAX_SHOWN = 6;
const MAX_RUNS_PER_TURN = 3;
const ARGS_MAX = 1500;
const CONFIRM_TTL_MS = 3 * 60 * 1000;
const EXEC_TIMEOUT_MS = 100 * 1000;

const COVERED = new Set([
    'yts', 'play', 'video', 'pinterest', 'cari', 'cimage', 'edit', 'sticker', 'tomedia', 'saudio', 'anime',
    'download', 'tiktok', 'instagram', 'facebook', 'twitter', 'soundcloud', 'ttmp3',
    'katalog', 'buy', 'pesanan', 'jadibot',
]);

const list = (v, fallback) =>
    String(v ?? fallback)
        .split(/[,\s]+/)
        .map((s) => s.trim().toLowerCase().replace(/^[.!/#]+/, ''))
        .filter(Boolean);

const blocked = () => new Set(list(process.env.AI_CMD_BLOCK, 'addcase,getplugin,addplugin,delplugin,addstiker,delstiker,sumberstiker'));
const confirmSet = () => {
    const l = list(process.env.AI_CMD_CONFIRM, 'kick,promote,demote,leave,ban,block,broadcast,delproduk,setharga,editproduk,addprem,delprem,varcustom,cpanel,clearchat,revoke');
    return l.includes('none') ? new Set() : new Set(l);
};

const enabled = () => !['off', 'false', '0', 'no'].includes(String(process.env.AI_COMMANDS ?? 'on').toLowerCase());

const LYRIC_VIDEO_RE = /\b(?:video\s+(?:\w+\s+){0,2}?(?:lirik|lyrics?)|(?:lirik|lyrics?)\s+(?:\w+\s+){0,2}?video)\b/i;
const MAKE_RE = /\b(?:buat|bikin|generate|render|jadiin|jadikan|edit)\w*\b/i;
const CODE_STYLE_RE = /\b(?:kode|code|coding|koding|ngoding|programming|vs\s*code)\b/i;
const PHOTO_STYLE_RE = /\b(?:aesthetic|estetik|foto|gambar)(?:ku|nya)?\b/i;
const TIME_RE = /\b\d{1,2}:\d{2}\b/;
const wantsVideo = (t) => MAKE_RE.test(t) && LYRIC_VIDEO_RE.test(t);
const LYRIC_KW = {
    lrcode: {
        test: (t) =>
            /\blr\s*code\b|\blirik\s*code\b/i.test(t) ||
            ((wantsVideo(t) || (MAKE_RE.test(t) && /\blirik\b/i.test(t))) && CODE_STYLE_RE.test(t)) ||
            (wantsVideo(t) && !PHOTO_STYLE_RE.test(t)),
    },
    lraesthetic: {
        test: (t) =>
            /\blr\s*aesthetic\b|\blirik\s*(?:aesthetic|estetik)\b/i.test(t) || (wantsVideo(t) && !CODE_STYLE_RE.test(t)),
    },
};

function lyricMatches(text, history = []) {
    const t = String(text || '');
    if (QUESTION_RE.test(t)) return [];
    const match = (s) => Object.keys(LYRIC_KW).filter((n) => LYRIC_KW[n].test(s));
    const direct = match(t);
    if (direct.length || !TIME_RE.test(t)) return direct;
    for (const m of history.slice(-4).reverse()) {
        const names = typeof m.content === 'string' ? match(m.content) : [];
        if (names.length) return names;
    }
    return [];
}
const isLyricRequest = (text, history) => enabled() && lyricMatches(text, history).length > 0;

const KW = {
    ...LYRIC_KW,
    group: /\b(?:tutup|buka|kunci)\w*\s+(?:grup|gc|group)\b|\b(?:grup|gc|group)(?:nya|\s+ini)?\s+(?:di)?(?:tutup|buka|kunci)\w*/i,
    autogc: /\b(?:timer|jadwal|otomatis|auto)\w*\b[^.\n]{0,40}\b(?:tutup|buka|grup|gc|group)\b|\b(?:tutup|buka)\w*\b[^.\n]{0,30}\b(?:jam|pukul|selama|\d+\s*(?:m|j|d|menit|jam|detik)\b)/i,
    kick: /\b(?:kick|tendang|usir|depak|keluarkan|singkirkan)\w*\b/i,
    promote: /\b(?:promote|(?:jadikan|angkat|naikkan)\s+\S*\s*(?:jadi\s+)?admin)\b/i,
    demote: /\b(?:demote|(?:turunkan|copot|cabut)\s+\S*\s*(?:dari\s+)?admin)\b/i,
    add: /\b(?:tambah(?:kan|in)?|masukk?(?:an|in)|undang|invite|add)\b[^.\n]{0,25}(?:\b(?:ke\s+)?(?:grup|gc|group)\b|\d{8,})/i,
    tagall: /\b(?:tag\s*all|tagall|tag\s+semua|tandai\s+semua|mention\s+semua|panggil\s+semua)\b/i,
    hidetag: /\b(?:hidetag|hide\s*tag|tag\s+(?:diam|sembunyi)\w*|tag\s+tanpa)\b/i,
    linkgc: /\b(?:link|tautan|url)\s+(?:undangan\s+)?(?:grup|gc|group)\b|\b(?:grup|gc|group)\s+(?:ini\s+)?(?:link|tautan)\b/i,
    revoke: /\b(?:revoke|reset|setel\s+ulang|ganti|perbarui)\w*\s+(?:link|tautan)\b/i,
    setnamegc: /\b(?:ganti|ubah|set|rename)\w*\s+nama\s+(?:grup|gc|group)\b/i,
    setdesc: /\b(?:ganti|ubah|set|isi)\w*\s+(?:deskripsi|desc|description)\b/i,
    del: /\b(?:hapus|delete|tarik)\w*\s+pesan\b/i,
    infogc: /\b(?:info|status|detail|pengaturan|setelan)\s+(?:grup|gc|group)\b/i,
    listadmin: /\b(?:daftar|list|siapa(?:\s+saja)?)\b[^.\n]{0,12}\badmin\b/i,
    antilink: /\banti\s*link\b|\b(?:blokir|larang|hapus|cegah)\w*\s+(?:semua\s+)?link\b/i,
    antiswgroup: /\banti\s*sw\s*group\b|\bswgroup\b/i,
    antipromosi: /\banti\s*promosi\b|\b(?:larang|blokir|cegah|hapus)\w*\s+(?:promosi|iklan|jualan|spam)\b/i,
    welcome: /\bwelcome\b|\bsambut(?:an)?\b|\bpesan\s+selamat\s+datang\b/i,
    goodbye: /\bgoodbye\b|\bperpisahan\b|\bpesan\s+keluar\b/i,
    anticall: /\banti\s*call\b|\b(?:blokir|tolak)\w*\s+(?:telepon|telpon|panggilan|call)\b/i,
    autoai: /\bauto\s*ai\b|\b(?:nyalakan|matikan|hidupkan|aktifkan|nonaktifkan)\w*\s+(?:ai|balasan\s+ai|respon\s+ai)\b|\bai\s+(?:on|off)\b/i,
    autoread: /\bauto\s*read\b|\bbaca\s+otomatis\b|\bcentang\s+biru\b/i,
    mode: /\bmode\s+ai\b|\bai\s+(?:hanya|cuma)\s+(?:di\s+)?(?:private|pribadi|grup|group)\b|\bbalas\s+(?:di\s+)?(?:private|pribadi|grup|group)\s+(?:saja|aja)\b/i,
    modebot: /\bmode\s*bot\b|\bbot\s+(?:hanya|cuma)\s+(?:di\s+)?(?:private|pribadi|grup|group)\b/i,
    plugin: /\bplugins?\b/i,
    clearchat: /\b(?:hapus|bersihkan|reset|clear)\w*\s+(?:riwayat|history|memori|ingatan)\b|\bclear\s*chat\b/i,
    varcustom: /\bvarcustom\b|\b(?:ganti|ubah|set)\w*\s+(?:nama\s+bot|prefix|persona|gaya\s+bicara)\b/i,
    broadcast: /\bbroadcast\b|\bsiaran\b|\bkirim\w*\s+(?:pesan\s+)?(?:ke\s+)?semua\s+(?:grup|gc|chat|user|orang)\b/i,
    listgc: /\b(?:daftar|list)\s+(?:grup|gc|group)\b/i,
    leave: /\b(?:keluar\s+dari\s+grup|suruh\s+keluar|tinggalkan\s+grup)\b/i,
    join: /\b(?:join|masuk)\w*\s+(?:ke\s+)?(?:grup|gc|group)\b|chat\.whatsapp\.com/i,
    ban: /\bban\s+(?:@\S*|\+?\d{6,}|nomor\b|dia\b|user\b|orang\b)|\bbanned?\s+(?:@\S*|\+?\d{6,})/i,
    unban: /\bunban\b|\b(?:cabut|buka)\s+ban\b/i,
    listban: /\blist\s*ban\b|\bdaftar\s+ban\b/i,
    block: /\bblock\b|\bblokir\w*\s+(?:nomor|\d{8,})/i,
    unblock: /\bunblock\b|\bbuka\s+blokir\b/i,
    addprem: /\b(?:add|tambah(?:kan)?)\s*prem(?:ium)?\b|\bjadikan\s+premium\b/i,
    delprem: /\b(?:del|hapus)\s*prem(?:ium)?\b|\bcabut\s+premium\b/i,
    listprem: /\b(?:list|daftar)\s*prem(?:ium)?\b/i,
    cekprem: /\bcek\s*prem(?:ium)?\b|\bstatus\s+premium\b|\bpremium\s+(?:aku|ku|saya)\b/i,
    cpanel: /\bc?panel\b|\bpterodactyl\b|\bhosting\s+bot\b/i,
    ping: /\bping\b|\bstatus\s+(?:bot|server|sistem)\b|\b(?:speed|kecepatan)\s+bot\b|\bbot\s+(?:hidup|aktif|online)\b/i,
    owner: /\b(?:owner|pemilik|pembuat|creator|developer)\s+(?:bot|kamu|mu)\b|\bkontak\s+owner\b/i,
    tentang: /\btentang\s+(?:bot|kamu)\b|\binfo\s*bot\b|\bversi\s+bot\b/i,
    help: /\bhelp\b|\bbantuan\b|\bdaftar\s+(?:command|perintah|fitur)\b/i,
    menu: /\bmenu\s+(?:bot|utama|command|perintah)\b|\b(?:tampilkan|lihat|buka|kirim)\w*\s+menu\b|^\s*menu\s*[?!.]*\s*$/i,
    addproduk: /\b(?:tambah(?:kan)?|upload|unggah)\w*\s+produk\b/i,
    setfile: /\b(?:ganti|ubah)\w*\s+file\s+produk\b/i,
    setgambar: /\b(?:ganti|ubah|atur)\w*\s+(?:gambar|foto|preview)\s+produk\b/i,
    setharga: /\b(?:ganti|ubah|naik|turun|set)\w*\s+harga\b/i,
    editproduk: /\b(?:edit|ubah|ganti)\w*\s+(?:produk|stok|deskripsi\s+produk)\b/i,
    delproduk: /\b(?:hapus|delete|buang)\w*\s+produk\b/i,
    listproduk: /\blistproduk\b|\b(?:daftar|list)\s+(?:semua\s+)?produk\b[^.\n]*(?:admin|semua|nonaktif)/i,
    penjualan: /\b(?:penjualan|laporan\s+(?:toko|jualan)|omzet|rekap\s+jualan|berapa\s+(?:yang\s+)?terjual)\b/i,
};

const GENERIC_RE =
    /\b(?:fitur|command|perintah|kemampuan)\b[^.\n]{0,30}\b(?:bot|apa|ada|tersedia|kamu)\b|\bbot\s+(?:ini\s+)?bisa\s+apa\b|\bapa\s+(?:saja|aja)\s+(?:yang\s+)?(?:bisa|fitur)\b|\bcara\s+(?:pakai|menggunakan|pake)\b/i;
const ACTION_RE =
    /\b(?:tolong|tlg|bisa|coba|mau|pengen|ayo|yuk|dong|deh|tutup|buka|kunci|kick|tendang|keluarkan|jadikan|angkat|turunkan|ganti|ubah|set|atur|nyalakan|hidupkan|matikan|aktifkan|nonaktifkan|hapus|tambah|kirim|tampilkan|lihat|cek|reset|stop|mulai|pasang)\w*\b/i;
const QUESTION_RE = /^\s*(?:apa|apakah|kenapa|mengapa|gimana|bagaimana|siapa|kapan|dimana|di mana)\b/i;

const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function allCommands() {
    const map = require('./commandHandler.js').commands;
    return [...new Set(map.values())];
}

function visible(cmd, env) {
    if (!cmd || !cmd.name || typeof cmd.execute !== 'function') return false;
    const name = String(cmd.name).toLowerCase();
    if (COVERED.has(name) || blocked().has(name)) return false;
    if (cmd.mainOnly && !current().isMain) return false;
    if (cmd.ownerOnly && !env.isOwner) return false;
    if ((cmd.groupOnly || cmd.adminOnly || cmd.botAdmin) && !env.isGroup) return false;
    return true;
}

const catalog = (env) => allCommands().filter((c) => visible(c, env));

function flagsOf(cmd) {
    const f = [];
    if (cmd.ownerOnly) f.push('owner');
    if (cmd.adminOnly) f.push('admin grup');
    if (cmd.botAdmin) f.push('bot harus admin');
    if (cmd.groupOnly && !cmd.adminOnly) f.push('grup');
    if (cmd.premiumOnly) f.push('premium');
    if (confirmSet().has(String(cmd.name).toLowerCase())) f.push('minta konfirmasi');
    return f;
}

const clip = (s, n) => {
    const t = String(s || '').replace(/\s+/g, ' ').trim();
    return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

function line(cmd) {
    const prefix = getVar('prefix') || '.';
    const flags = flagsOf(cmd);
    return `${prefix}${clip(cmd.usage || cmd.name, 70)} — ${clip(cmd.description, 80)}${flags.length ? ` [${flags.join(', ')}]` : ''}`;
}

const nameRes = new Map();
function nameRegexes(n) {
    let r = nameRes.get(n);
    if (!r) {
        const prefixChars = [...new Set([...(getVar('prefix') || '.'), ...'.!/#'])].map(esc).join('');
        r = {
            prefixed: new RegExp(`(?:^|\\s)[${prefixChars}]${esc(n)}(?![\\w])`, 'i'),
            bare: n.length >= 5 ? new RegExp(`(?:^|[^\\w])${esc(n)}(?![\\w])`, 'i') : null,
        };
        nameRes.set(n, r);
    }
    return r;
}

function scoreOf(cmd, text) {
    let s = 0;
    const kw = KW[String(cmd.name).toLowerCase()];
    if (kw && kw.test(text)) s = 3;
    for (const n of [cmd.name, ...(Array.isArray(cmd.aliases) ? cmd.aliases : [])].map((x) => String(x).toLowerCase())) {
        const r = nameRegexes(n);
        if (r.prefixed.test(text)) s = Math.max(s, 3);
        else if (r.bare && r.bare.test(text)) s = Math.max(s, 2);
    }
    return s;
}

const pending = new Map();
const pkey = (jid, sender) => `${current().id}:${jid}:${String(sender || '').split('@')[0].split(':')[0]}`;
const sigOf = (name, raw) => `${name} ${raw}`.toLowerCase().replace(/\s+/g, ' ').trim();

function prunePending() {
    const now = Date.now();
    for (const [k, v] of pending) if (now - v.at > CONFIRM_TTL_MS) pending.delete(k);
    while (pending.size > 200) pending.delete(pending.keys().next().value);
}

function pendingFor(jid, sender) {
    prunePending();
    return pending.get(pkey(jid, sender)) || null;
}

function select({ text, history = [], isOwner = false, isGroup = false, jid, sender }) {
    if (!enabled()) return { hit: false, strong: false, commands: [] };
    const t = String(text || '');
    const env = { isOwner, isGroup };
    const found = [];
    const seen = new Set();

    const wanted = lyricMatches(t, history);
    const lyricCmds = catalog(env).filter((c) => wanted.includes(c.name));
    if (lyricCmds.length) {
        return { hit: true, lyric: true, strong: TIME_RE.test(t), generic: false, pending: false, commands: lyricCmds };
    }

    const p = jid ? pendingFor(jid, sender) : null;
    if (p) {
        const cmd = catalog(env).find((c) => c.name === p.name);
        if (cmd) {
            found.push({ cmd, score: 3, pending: true });
            seen.add(cmd);
        }
    }
    if (t.trim()) {
        for (const cmd of catalog(env)) {
            if (seen.has(cmd)) continue;
            const score = scoreOf(cmd, t);
            if (score >= 2) found.push({ cmd, score });
        }
    }
    found.sort((a, b) => b.score - a.score);
    const generic = !found.length && GENERIC_RE.test(t);
    const top = found[0];
    const strong = !!top && top.score >= 3 && (top.pending || (ACTION_RE.test(t) && !QUESTION_RE.test(t)));
    return {
        hit: found.length > 0 || generic,
        strong: strong && !top.pending,
        generic,
        pending: !!p,
        commands: found.slice(0, MAX_SHOWN).map((f) => f.cmd),
    };
}

function rules(sel) {
    const shown = (sel && sel.commands) || [];
    let out =
        '\n\nFITUR BOT (dijalankan lewat tool run_command):\n' +
        '- User meminta sesuatu yang dikerjakan fitur bot -> panggil run_command SEGERA (command = nama tanpa prefix, args = argumen sesuai usage). Jangan menyuruh user mengetik command sendiri.\n' +
        '- Izin dicek otomatis atas nama pengirim. Kalau ditolak (owner/admin/grup/premium), sampaikan singkat syaratnya, jangan coba lagi.\n' +
        '- Target orang diambil otomatis dari @tag / reply di pesan user. Nomor hanya dari ucapan user, jangan mengarang.\n' +
        '- Hasil run_command berisi needs_confirmation = tanyakan SATU kalimat ke user, lalu JANGAN panggil ulang sebelum user menjawab setuju di pesan berikutnya. Kalau user menolak, batalkan.\n' +
        '- Output sudah dikirim ke user oleh bot: balas maksimal 1 kalimat, jangan menyalin isinya. User cuma bertanya cara pakai / penjelasan -> jelaskan saja tanpa menjalankan.\n' +
        '- Belum tahu nama/cara pakainya -> find_command.';
    if (shown.length) out += `\nCommand yang relevan:\n${shown.map(line).join('\n')}`;
    if (sel && sel.lyric) out += lyricRules();
    return out;
}

function lyricRules() {
    const { LANGS } = require('./lrcodeLang.js');
    const { THEMES } = require('./lrcodeThemes.js');
    const { FONTS } = require('./aestheticFonts.js');
    const { RATIOS } = require('./aestheticRender.js');
    return (
        '\n\nVIDEO LIRIK:\n' +
        '- Gaya ketik kode -> lrcode. Dari foto/gambar user / aesthetic -> lraesthetic. Belum jelas gayanya -> tanya (kalau ada gambar, pakai lraesthetic).\n' +
        '- args WAJIB: "judul penyanyi | mm:ss-mm:ss". Judul atau rentang waktu belum disebut -> tanya sekali, jangan mengarang waktu.\n' +
        '- Tambahan dipisah "|" HANYA kalau user menyebutnya: geser lirik "+1.5", kecepatan "0.8x".\n' +
        `- lrcode: bahasa (${Object.keys(LANGS).join(', ')}) dan tema (${Object.keys(THEMES).join(', ')}). Tema tidak disebut -> kosongkan, bot mengirim pilihan.\n` +
        `- lraesthetic: font (${Object.keys(FONTS).join(', ')}) dan rasio (${Object.keys(RATIOS).join(', ')}). Tidak disebut -> kosongkan, bot mengirim pilihan.\n` +
        '- lraesthetic mengambil gambar otomatis dari pesan ini atau yang di-reply. Kalau belum ada, minta user mengirim/reply gambar sambil menyebut judul dan waktunya.\n' +
        '- Jangan pakai tool YouTube/Pinterest untuk permintaan ini.'
    );
}

function definitions() {
    if (!enabled()) return [];
    return [
        {
            type: 'function',
            function: {
                name: 'run_command',
                description:
                    'Jalankan satu fitur/command bot atas permintaan user (pengaturan grup, timer grup, proteksi, admin toko, pengaturan owner, dll). ' +
                    'Izin dicek otomatis sesuai pengirim. Hasilnya langsung terkirim ke user.',
                parameters: {
                    type: 'object',
                    properties: {
                        command: { type: 'string', description: 'Nama command tanpa prefix, mis. "group", "autogc", "antilink"' },
                        args: { type: 'string', description: 'Argumen setelah nama sesuai usage, mis. "close" atau "tutup 22:00 buka 05:00". Kosong kalau tidak perlu.' },
                    },
                    required: ['command'],
                },
            },
        },
        {
            type: 'function',
            function: {
                name: 'find_command',
                description: 'Cari command bot yang cocok untuk kebutuhan user, atau lihat daftar fitur. Pakai kalau belum tahu nama atau cara pakai command-nya.',
                parameters: {
                    type: 'object',
                    properties: { query: { type: 'string', description: 'Kata kunci (mis. "timer grup"). Kosong = daftar semua fitur.' } },
                },
            },
        },
    ];
}

const isTool = (name) => TOOL_NAMES.has(name);

function findCommand(args, ctx) {
    const env = { isOwner: !!ctx.isOwner, isGroup: !!ctx.isGroup };
    const cmds = catalog(env);
    const q = String(args.query || '').toLowerCase().trim();
    if (!q) {
        const byCat = {};
        for (const c of cmds) (byCat[c.category || 'umum'] ||= []).push(c.name);
        const titled = {};
        for (const [id, names] of Object.entries(byCat)) titled[(CATEGORIES.find((x) => x.id === id) || { title: id }).title] = names;
        return {
            ok: true,
            commands: titled,
            note: 'Panggil find_command dengan kata kunci untuk melihat cara pakai. Lagu, video, unduhan sosmed, gambar, stiker, anime, dan toko dilayani tool khusus yang aktif saat user memintanya.',
        };
    }
    const tokens = q.split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
    const scored = cmds
        .map((c) => {
            let s = 0;
            const names = [c.name, ...(Array.isArray(c.aliases) ? c.aliases : [])].map((n) => String(n).toLowerCase());
            if (names.includes(q)) s += 5;
            if (KW[String(c.name).toLowerCase()]?.test(q)) s += 4;
            const hay = `${c.usage || ''} ${c.description || ''}`.toLowerCase();
            for (const w of tokens) {
                if (names.some((n) => n.includes(w))) s += 3;
                if (hay.includes(w)) s += 1;
            }
            return { c, s };
        })
        .filter((x) => x.s > 0)
        .sort((a, b) => b.s - a.s);
    const cut = scored.length ? Math.max(2, scored[0].s * 0.4) : 0;
    scored.splice(0, scored.length, ...scored.filter((x) => x.s >= cut).slice(0, MAX_SHOWN));
    if (!scored.length) return { ok: true, found: false, note: 'Tidak ada command yang cocok (atau user tidak punya izin untuk itu).' };
    return { ok: true, commands: scored.map(({ c }) => ({ name: c.name, usage: clip(c.usage || c.name, 90), desc: clip(c.description, 90), perlu: flagsOf(c) })) };
}

const fail = (error, hint, extra = {}) => ({ ok: false, error, hint: hint || 'Jangan ulangi. Sampaikan singkat ke user.', ...extra });

function withTimeout(promise, ms) {
    let t;
    return Promise.race([promise, new Promise((resolve) => (t = setTimeout(() => resolve({ timeout: true }), ms)))]).finally(() => clearTimeout(t));
}

async function runCommand(args, ctx) {
    const env = { isOwner: !!ctx.isOwner, isGroup: !!ctx.isGroup };
    const prefix = getVar('prefix') || '.';
    let name = String(args.command || '').trim().toLowerCase().replace(/^[.!/#]+/, '').split(/\s+/)[0];
    let raw = Array.isArray(args.args) ? args.args.join(' ') : String(args.args ?? '');
    raw = raw.trim();
    const dup = new RegExp(`^[${esc(prefix)}.!/#]?${esc(name)}(?:\\s+|$)`, 'i');
    if (dup.test(raw)) raw = raw.replace(dup, '').trim();
    if (raw.length > ARGS_MAX) return fail(`Argumen terlalu panjang (maks ${ARGS_MAX} karakter).`);
    if (!name) return fail('Nama command kosong.', 'Panggil find_command untuk mencari yang cocok.');

    const cmd = catalog(env).find((c) => [c.name, ...(Array.isArray(c.aliases) ? c.aliases : [])].some((n) => String(n).toLowerCase() === name));
    if (!cmd) {
        const known = allCommands().some((c) => [c.name, ...(Array.isArray(c.aliases) ? c.aliases : [])].some((n) => String(n).toLowerCase() === name));
        return fail(
            known ? `Command "${name}" tidak tersedia lewat AI / untuk pengirim ini.` : `Command "${name}" tidak ada.`,
            known ? 'Sampaikan singkat ke user bahwa fitur itu tidak bisa dijalankan dari sini (mungkin khusus owner/grup, atau ketik command-nya langsung).' : 'Panggil find_command untuk mencari nama yang benar.'
        );
    }
    name = cmd.name;

    ctx._cmdRuns = ctx._cmdRuns || new Set();
    const sig = sigOf(name, raw);
    if (ctx._cmdRuns.has(sig)) return { ok: true, sent: false, note: 'Sudah dijalankan di giliran ini. Jangan ulangi, balas singkat saja.' };
    if (ctx._cmdRuns.size >= MAX_RUNS_PER_TURN) return fail('Terlalu banyak command dalam satu permintaan.', 'Berhenti dan minta user melanjutkan di pesan berikutnya.');

    if (confirmSet().has(name.toLowerCase())) {
        prunePending();
        const key = pkey(ctx.jid, ctx.z?.sender || ctx.z?.key?.participant || ctx.jid);
        const p = pending.get(key);
        const msgId = ctx.z?.key?.id || '';
        if (p && p.sig === sig && p.msgId !== msgId) {
            pending.delete(key);
        } else {
            pending.set(key, { name, sig, msgId, at: Date.now() });
            return {
                ok: false,
                needs_confirmation: true,
                command: `${prefix}${name}${raw ? ` ${raw}` : ''}`,
                hint: 'Belum dijalankan. Tanyakan SATU kalimat ke user apakah yakin (sebutkan apa yang akan dilakukan). Jangan panggil run_command lagi sampai user menjawab setuju di pesan berikutnya.',
            };
        }
    }

    ctx._cmdRuns.add(sig);
    const { execCommand } = require('./commandHandler.js');
    const parsed = { name, args: raw ? raw.split(/\s+/) : [], raw };
    console.log(`[AI-CMD] ${prefix}${name} ${raw}`.trim());

    const res = await withTimeout(
        outputCapture.capture(() => execCommand(ctx.zack, ctx.z, parsed, { collect: true })),
        EXEC_TIMEOUT_MS
    );
    if (res.timeout) return { ok: true, sent: false, note: 'Command masih berjalan di latar belakang. Beri tahu user hasilnya akan menyusul.' };

    const out = outputCapture.summarize(res.sent);
    const r = res.value || {};
    if (res.error || r.error) {
        const msg = (res.error && res.error.message) || r.error;
        console.log(`[AI-CMD] ${name} error: ${msg}`);
        return fail(String(msg).slice(0, 200), 'Jangan ulangi. Sampaikan singkat bahwa command gagal.', out.count ? { output: out.text } : {});
    }
    if (r.denied) return fail(r.message || 'Ditolak.', 'Sampaikan singkat syaratnya ke user (owner / admin grup / bot harus admin / premium / mode bot). Jangan coba lagi.', { denied: r.denied });
    if (r.handled === false) return fail(`Command "${name}" tidak bisa dijalankan di bot ini.`);
    if (!out.count) return { ok: true, sent: false, note: 'Command dijalankan tanpa pesan balasan. Konfirmasi singkat ke user.' };
    return {
        ok: true,
        sent: true,
        output: out.text || undefined,
        media: out.media.length ? out.media : undefined,
        note: 'Hasil sudah dikirim ke user oleh bot. Balas maksimal 1 kalimat, jangan salin isinya.',
    };
}

async function run(name, args, ctx) {
    try {
        const result = name === 'find_command' ? findCommand(args || {}, ctx) : await runCommand(args || {}, ctx);
        return JSON.stringify(result);
    } catch (e) {
        console.log(`[AI-CMD] ${name} gagal: ${e.stack || e.message}`);
        return JSON.stringify(fail(String(e.message || e).slice(0, 200)));
    }
}

module.exports = { isLyricRequest, enabled, select, rules, definitions, isTool, run, pendingFor, KW, COVERED };
