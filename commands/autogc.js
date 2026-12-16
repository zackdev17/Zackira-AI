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

const auto = require('../lib/autoGroup.js');
const tools = require('../lib/groupTools.js');

const say = (zack, jid, text) => zack.sendMessage(jid, { text }, { quoted: null });

const icon = (a) => (a === 'close' ? '🔒' : '🔓');
const opposite = (a) => (a === 'close' ? 'open' : 'close');

function helpText(prefix) {
    const p = `${prefix}autogc`;
    return (
        `⏰ *TIMER OTOMATIS GRUP*\n\nBuka dan tutup grup otomatis. Jalankan di dalam grup (owner bot). Bot harus jadi admin grup.\n\n` +
        `*Jadwal harian* (jam ${auto.tzLabel()})\n` +
        `• ${p} tutup 22:00 buka 05:00\n• ${p} tutup 23:30  (tutup saja)\n• ${p} buka 06:00  (buka saja)\n\n` +
        `*Sekali jalan*\n` +
        `• ${p} tutup 30m  (tutup 30 menit lagi)\n• ${p} buka 2j  (buka 2 jam lagi)\n\n` +
        `*Sementara* (langsung, lalu kembali sendiri)\n` +
        `• ${p} tutup selama 2j  (tutup sekarang, buka 2 jam lagi)\n• ${p} buka selama 1j30m\n\n` +
        `*Kelola*\n` +
        `• ${p}  (lihat status grup ini)\n• ${p} off  (hapus semua timer grup ini)\n• ${p} off tutup  /  off buka\n• ${p} list  (semua grup yang bertimer)\n• ${p} off <nomor>  (hapus timer dari daftar list)\n\n` +
        `Satuan durasi: m (menit), j (jam), d (hari).`
    );
}

function describe(s, now = Date.now()) {
    const lines = [];
    lines.push(`${icon('close')} Tutup harian : ${s.close ? `${s.close} ${auto.tzLabel()}` : '-'}`);
    lines.push(`${icon('open')} Buka harian  : ${s.open ? `${s.open} ${auto.tzLabel()}` : '-'}`);
    for (const o of [...s.once].sort((a, b) => a.at - b.at)) {
        const left = Math.max(o.at - now, 0);
        lines.push(`⏳ ${auto.verb(o.action)} sekali : ${auto.fmtAt(o.at, now)} (${left < 60000 ? 'sebentar lagi' : `${auto.fmtDuration(left)} lagi`})`);
    }
    return lines;
}

async function statusText(zack, jid, meta, prefix) {
    const s = auto.get(jid);
    const name = meta?.subject ? `*${meta.subject}*` : 'grup ini';
    const empty = !s.open && !s.close && !s.once.length;
    if (empty) return `⏰ Timer ${name} belum diatur.\n\nContoh: *${prefix}autogc tutup 22:00 buka 05:00*\nPanduan lengkap: *${prefix}autogc help*`;
    const now = Date.now();
    const next = ['open', 'close'].map((a) => ({ a, at: auto.nextOf(s, a, now) })).filter((x) => x.at).sort((x, y) => x.at - y.at)[0];
    const lines = [`⏰ *Timer ${name}*`, '', ...describe(s, now), ''];
    if (meta) lines.push(`• Status sekarang : ${meta.announce ? '🔒 hanya admin yang bisa chat' : '🔓 semua anggota bisa chat'}`);
    if (meta) lines.push(`• Bot admin : ${tools.isBotAdmin(zack, meta) ? 'ya' : '⚠️ bukan (timer tidak bisa berjalan)'}`);
    if (next) lines.push(`• Berikutnya : ${auto.verb(next.a)} pukul ${auto.fmtAt(next.at, now)}`);
    lines.push('', `Hapus: *${prefix}autogc off*`);
    return lines.join('\n');
}

async function listText(zack, prefix) {
    const all = auto.entries();
    if (!all.length) return `Belum ada grup yang memakai timer.\nAtur di dalam grup: *${prefix}autogc tutup 22:00 buka 05:00*`;
    const now = Date.now();
    const out = [];
    for (let i = 0; i < Math.min(all.length, 30); i++) {
        const [jid, s] = all[i];
        let name = tools.digits(jid);
        try {
            name = (await tools.getMeta(zack, jid)).subject || name;
        } catch {}
        const bits = [];
        if (s.close) bits.push(`${icon('close')} ${s.close}`);
        if (s.open) bits.push(`${icon('open')} ${s.open}`);
        for (const o of s.once) bits.push(`⏳ ${auto.verb(o.action)} ${auto.fmtAt(o.at, now)}`);
        out.push(`${i + 1}. *${name}*\n   ${bits.join('  •  ')}`);
    }
    return `⏰ *Grup bertimer (${all.length})* — ${auto.tzLabel()}\n\n${out.join('\n\n')}\n\nHapus: *${prefix}autogc off <nomor>*`;
}

const autogc = {
    name: 'autogc',
    aliases: ['timergc', 'grouptimer', 'autogroup'],
    category: 'grup',
    ownerOnly: true,
    needMeta: true,
    usage: 'autogc tutup 22:00 buka 05:00 | autogc tutup selama 2j | autogc off',
    description: 'Timer otomatis buka/tutup grup (owner)',
    async execute({ zack, z, jid, isGroup, meta, args, prefix }) {
        const cmd = auto.parseCommand(args);
        if (cmd.error) return say(zack, jid, `❌ ${cmd.error}\n\nPanduan: *${prefix}autogc help*`);
        if (cmd.op === 'help') return say(zack, jid, helpText(prefix));
        if (cmd.op === 'list') return say(zack, jid, await listText(zack, prefix));

        if (cmd.op === 'off') {
            if (cmd.index) {
                const target = auto.entries()[cmd.index - 1];
                if (!target) return say(zack, jid, `Nomor ${cmd.index} tidak ada. Lihat daftar dengan *${prefix}autogc list*.`);
                auto.clear(target[0], 'all');
                return say(zack, jid, `✅ Timer grup nomor ${cmd.index} dihapus.`);
            }
            if (!isGroup) return say(zack, jid, `Jalankan di dalam grupnya, atau pakai *${prefix}autogc off <nomor>* (lihat *${prefix}autogc list*).`);
            const before = auto.get(jid);
            if (!before.open && !before.close && !before.once.length) return say(zack, jid, 'Grup ini memang belum punya timer.');
            auto.clear(jid, cmd.which);
            const what = cmd.which === 'all' ? 'semua timer' : `timer ${auto.verb(cmd.which)}`;
            return say(zack, jid, `✅ ${what} grup ini dihapus.`);
        }

        if (!isGroup) {
            if (cmd.op === 'status') return say(zack, jid, `Timer diatur di dalam grup.\nLihat semua yang aktif: *${prefix}autogc list*\nPanduan: *${prefix}autogc help*`);
            return say(zack, jid, `Timer diatur di dalam grup yang mau diatur. Kirim *${prefix}autogc ...* di grup itu.`);
        }
        if (cmd.op === 'status') return say(zack, jid, await statusText(zack, jid, meta, prefix));

        const lines = [];
        const botAdmin = tools.isBotAdmin(zack, meta);
        const now = Date.now();

        if (cmd.daily.open || cmd.daily.close) {
            auto.setDaily(jid, cmd.daily, tools.digits(z.sender));
            if (cmd.daily.close) lines.push(`${icon('close')} Tutup setiap hari pukul *${cmd.daily.close} ${auto.tzLabel()}*`);
            if (cmd.daily.open) lines.push(`${icon('open')} Buka setiap hari pukul *${cmd.daily.open} ${auto.tzLabel()}*`);
        }
        for (const o of cmd.once) {
            auto.addOnce(jid, o.action, now + o.ms);
            lines.push(`⏳ ${auto.verb(o.action)} sekali pada *${auto.fmtAt(now + o.ms, now)}* (${auto.fmtDuration(o.ms)} lagi)`);
        }
        for (const n of cmd.now) {
            const r = await auto.apply(zack, jid, n.action);
            if (!r.ok) {
                lines.push(`⚠️ Gagal ${auto.verb(n.action)} grup sekarang: ${r.reason === 'not_admin' ? 'bot bukan admin grup' : r.error || r.reason}. Timer kembali tidak dipasang.`);
                continue;
            }
            auto.addOnce(jid, opposite(n.action), now + n.ms, 'revert');
            lines.push(`${icon(n.action)} Grup *${n.action === 'close' ? 'ditutup' : 'dibuka'}* sekarang${r.skipped ? ' (sudah dalam keadaan itu)' : ''}, lalu *${auto.verb(opposite(n.action))}* otomatis pukul ${auto.fmtAt(now + n.ms, now)} (${auto.fmtDuration(n.ms)} lagi)`);
        }

        const warn = botAdmin ? '' : '\n\n⚠️ Bot belum jadi *admin grup*. Jadikan admin dulu, kalau tidak timer tidak bisa membuka/menutup grup.';
        await say(zack, jid, `✅ *Timer grup diatur*\n\n${lines.join('\n')}${warn}\n\nCek: *${prefix}autogc*  •  Hapus: *${prefix}autogc off*`);
    },
};

module.exports = [autogc];
