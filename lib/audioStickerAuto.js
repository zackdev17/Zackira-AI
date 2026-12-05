/*
 * ZACKIRA AI - WhatsApp bot with AI, made by ZACK
 * (c) 2026 ZACK. Free and open source.
 *
 * Don't sell this script or re-upload it without my permission.
 * If you modify or share it, keep this header and credit me as the original author.
 * Please don't remove or change the watermark.
 */

/*
 * Alur stiker bersuara yang dipakai bersama oleh command .saudio, tool AI
 * (create_audio_sticker), dan hook pesan masuk di botCore.
 *
 * Tiga hal yang diurus di sini:
 *  1. Media terbaru. Foto / stiker dan audio / VN yang baru dikirim user dicatat sebentar
 *     (hanya referensi pesan, belum diunduh). Jadi kalau gambar dan audionya dikirim
 *     terpisah, keduanya bisa dipasangkan tanpa reply dan tanpa caption satu-satu.
 *  2. Sesi. Kalau baru ada satu bagian (gambar saja atau audio saja), sesi dibuka dan
 *     bagian berikutnya yang dikirim user otomatis digabung, tanpa perlu mengetik command.
 *  3. Penggabungan. Foto / stiker / video + audio -> satu pesan stiker bersuara.
 *
 * Video tetap seperti sebelumnya: suara diambil dari videonya sendiri.
 */

const as = require('./audioSticker.js');
const ui = require('./interactive.js');
const { current, getVar } = require('./botContext.js');

const SESSION_SEC = Math.max(15, parseInt(process.env.SAUDIO_SESSION_SEC) || 60); // menunggu bagian yang kurang
const RECENT_SEC = Math.max(30, parseInt(process.env.SAUDIO_RECENT_SEC) || 180); // media terbaru yang masih boleh dipasangkan
const MAX_SESSIONS = 50;
const MAX_RECENT = 300;

// key = bot:chat:pengirim
// sesi   -> { expecting: 'audio' | 'visual', sticker, animated, audioMsg, pack, author, prefix, timer }
// recent -> { visual: { media, at }, audio: { media, at } }
const sessions = new Map();
const recent = new Map();
const busy = new Set();

const clip = (s, n) => String(s || '').slice(0, n);
const isVisual = (m) => !!m && (m.kind === 'image' || m.kind === 'sticker' || m.kind === 'video');
const say = (zack, jid, text) => zack.sendMessage(jid, { text }, { quoted: null });
const react = (zack, jid, z, emoji) => zack.sendMessage(jid, { react: { text: emoji, key: z.key } }).catch(() => {});

const keyOf = (jid, sender) => `${current().id}:${jid}:${sender}`;

// ---------------------------------------------------------------- media terbaru

function prune() {
    const now = Date.now();
    for (const [k, e] of recent) {
        for (const slot of ['visual', 'audio']) {
            if (e[slot] && now - e[slot].at > RECENT_SEC * 1000) delete e[slot];
        }
        if (!e.visual && !e.audio) recent.delete(k);
    }
    while (recent.size > MAX_RECENT) recent.delete(recent.keys().next().value);
}

// Video tidak dicatat: video selalu membawa suaranya sendiri.
function remember(key, media) {
    if (!media || media.kind === 'video') return;
    const slot = media.kind === 'audio' ? 'audio' : 'visual';
    const e = recent.get(key) || {};
    e[slot] = { media, at: Date.now() };
    recent.delete(key);
    recent.set(key, e);
    prune();
}

function recentOf(key, slot) {
    const r = recent.get(key)?.[slot];
    return r && Date.now() - r.at <= RECENT_SEC * 1000 ? r.media : null;
}

function forget(key, ...slots) {
    const e = recent.get(key);
    if (!e) return;
    for (const s of slots.length ? slots : ['visual', 'audio']) delete e[s];
    if (!e.visual && !e.audio) recent.delete(key);
}

// ---------------------------------------------------------------- sesi

function clearSession(key) {
    const s = sessions.get(key);
    if (s) clearTimeout(s.timer);
    sessions.delete(key);
}

// Kirim pesan tombol, kalau gagal kirim sebagai teks biasa.
async function sendWithButtons(zack, jid, { title, text, footer, buttons }) {
    try {
        await ui.sendButtons(zack, jid, { title, text, footer, buttons });
    } catch (e) {
        console.log('[SAUDIO] pesan tombol gagal, fallback teks:', e.message);
        await say(zack, jid, text);
    }
}

function openSession(zack, jid, key, data) {
    clearSession(key);
    require('./stickerTools.js').cancel(key); // sesi .sticker / .tomedia diganti sesi ini
    if (sessions.size >= MAX_SESSIONS) clearSession(sessions.keys().next().value);
    const s = { ...data, prefix: getVar('prefix') };
    s.timer = setTimeout(() => {
        if (sessions.get(key) !== s) return;
        sessions.delete(key);
        sendWithButtons(zack, jid, {
            title: 'SESI BERAKHIR',
            text: 'Sesi stiker bersuara berakhir. Kirim ulang untuk memulai lagi.',
            buttons: [{ type: 'reply', label: '📖 Cara pakai', id: `${s.prefix}saudio help` }],
        }).catch(() => {});
    }, SESSION_SEC * 1000);
    if (s.timer.unref) s.timer.unref();
    sessions.set(key, s);
    return s;
}

const hasSession = (key) => sessions.has(key);

function cancel(key) {
    if (!sessions.has(key)) return false;
    clearSession(key);
    return true;
}

// ---------------------------------------------------------------- penggabungan

// Foto / stiker / video -> stiker webp + info animasi.
async function makeVisual(media, buffer, pack, author) {
    const sticker = await as.toSticker(buffer, media.kind, pack, author);
    const animated = media.kind === 'video' || (media.kind === 'sticker' && media.animated);
    return { sticker, animated };
}

// Audio / VN / video -> audioMessage WhatsApp (voice note opus).
const makeAudio = (zack, media, buffer) =>
    as.toAudioMessage(zack, buffer, media.kind === 'video' ? 'mp4' : as.audioExt(media.mimetype), media.seconds);

/*
 * Inti alurnya. Dipanggil oleh command, tool AI, dan hook.
 *
 * Mencari bagian-bagiannya dari (berurutan): pesan ini, pesan yang di-reply, sesi yang
 * sedang menunggu, lalu media terbaru user di chat ini.
 *
 * Hasil: { status } dengan status:
 *   'sent'            stiker bersuara terkirim
 *   'waiting-audio'   stiker sudah siap, menunggu audio (silentVideo: true kalau videonya tanpa suara)
 *   'waiting-visual'  audio sudah siap, menunggu foto / stiker / video
 *   'none'            tidak ada media yang bisa dipakai
 *   'busy'            permintaan sebelumnya dari user yang sama masih diproses
 * Error yang aman ditampilkan dilempar sebagai as.StickerError.
 */
async function run(zack, z, { jid, sender, pack: packArg, author: authorArg }) {
    const key = keyOf(jid, sender);
    if (busy.has(key)) return { status: 'busy' };
    busy.add(key);

    let reacted = false;
    const working = () => {
        if (reacted) return;
        reacted = true;
        return react(zack, jid, z, '⏳');
    };

    try {
        const { own, quoted } = as.getMedias(zack, z);
        const explicit = [own, quoted].filter(Boolean);
        const session = sessions.get(key);
        const pack = clip(packArg || session?.pack || getVar('botname'), 60);
        const author = clip(authorArg || session?.author || getVar('author'), 60);

        // used = bagian dari media terbaru yang ikut terpakai (hanya itu yang dilupakan)
        const finish = async (sticker, animated, audioMsg, ...used) => {
            await as.sendAudioSticker(zack, jid, sticker, animated, audioMsg);
            clearSession(key);
            if (used.length) forget(key, ...used);
            await react(zack, jid, z, '✅');
            return { status: 'sent' };
        };

        // Sesi menunggu audio: stiker sudah jadi, ambil audio dari audio / VN (atau suara video)
        if (session && session.expecting === 'audio') {
            const src = explicit.find((m) => m.kind === 'audio') || explicit.find((m) => m.kind === 'video');
            if (src) {
                as.checkSize(src);
                await working();
                const audioMsg = await makeAudio(zack, src, await src.download());
                return await finish(session.sticker, session.animated, audioMsg, ...(src.kind === 'audio' ? ['audio'] : []));
            }
        }

        // Sesi menunggu gambar: audio sudah siap, ambil foto / stiker / video
        if (session && session.expecting === 'visual') {
            const src = explicit.find(isVisual);
            if (src) {
                as.checkSize(src);
                await working();
                const v = await makeVisual(src, await src.download(), pack, author);
                return await finish(v.sticker, v.animated, session.audioMsg, ...(src.kind === 'video' ? [] : ['visual']));
            }
        }

        // Video: suara diambil dari videonya sendiri (perilaku lama, tidak berubah)
        const video = explicit.find((m) => m.kind === 'video');
        if (video) {
            as.checkSize(video);
            await working();
            const buffer = await video.download();
            const v = await makeVisual(video, buffer, pack, author);
            try {
                return await finish(v.sticker, v.animated, await makeAudio(zack, video, buffer));
            } catch (e) {
                if (!(e instanceof as.NoAudioError)) throw e;
                // video tanpa suara: buka sesi, tunggu audio
            }
            openSession(zack, jid, key, { expecting: 'audio', sticker: v.sticker, animated: v.animated, pack, author });
            await react(zack, jid, z, '🔊');
            return { status: 'waiting-audio', silentVideo: true };
        }

        // Foto / stiker + audio: dari pesan ini / reply, kekurangannya dari media terbaru
        const visual = explicit.find(isVisual) || recentOf(key, 'visual');
        const audio = explicit.find((m) => m.kind === 'audio') || recentOf(key, 'audio');

        if (visual && audio) {
            as.checkSize(visual);
            as.checkSize(audio);
            await working();
            const v = await makeVisual(visual, await visual.download(), pack, author);
            const audioMsg = await makeAudio(zack, audio, await audio.download());
            return await finish(v.sticker, v.animated, audioMsg, 'visual', 'audio');
        }

        if (visual) {
            as.checkSize(visual);
            await working();
            const v = await makeVisual(visual, await visual.download(), pack, author);
            openSession(zack, jid, key, { expecting: 'audio', sticker: v.sticker, animated: v.animated, pack, author });
            forget(key, 'visual');
            await react(zack, jid, z, '🔊');
            return { status: 'waiting-audio' };
        }

        if (audio) {
            as.checkSize(audio);
            await working();
            const audioMsg = await makeAudio(zack, audio, await audio.download());
            openSession(zack, jid, key, { expecting: 'visual', audioMsg, pack, author });
            forget(key, 'audio');
            await react(zack, jid, z, '🔊');
            return { status: 'waiting-visual' };
        }

        return { status: 'none' };
    } finally {
        busy.delete(key);
    }
}

// ---------------------------------------------------------------- hook pesan masuk

/*
 * Dipanggil botCore untuk SETIAP pesan masuk, sebelum pesan diproses command / AI.
 * - Mencatat foto / stiker / audio terbaru (untuk dipasangkan nanti).
 * - Kalau user punya sesi aktif dan media yang dikirim adalah bagian yang ditunggu,
 *   langsung digabung. Tidak perlu reply atau caption .saudio.
 * Mengembalikan true kalau pesannya sudah diurus di sini (jangan diproses lagi).
 */
async function onIncoming(zack, z, { jid, sender, body }) {
    const { own } = as.getMedias(zack, z);
    if (!own) return false;

    const key = keyOf(jid, sender);
    remember(key, own);

    // Pesan command (.saudio ...) diurus command-nya sendiri
    if (String(body || '').trim().startsWith(getVar('prefix'))) return false;

    const session = sessions.get(key);
    if (!session || busy.has(key)) return false;
    const fits = session.expecting === 'audio' ? own.kind === 'audio' || own.kind === 'video' : isVisual(own);
    if (!fits) return false;

    try {
        const r = await run(zack, z, { jid, sender });
        return r.status === 'sent';
    } catch (e) {
        // Video tanpa suara waktu menunggu audio: biarkan sesi tetap hidup
        if (e instanceof as.NoAudioError) return false;
        if (e instanceof as.StickerError) {
            await say(zack, jid, `❌ ${e.message}`);
            return true;
        }
        console.log('[SAUDIO] hook error:', e.stack || e.message);
        await say(zack, jid, '❌ Gagal membuat stiker bersuara. Coba lagi sebentar.');
        return true;
    }
}

// ---------------------------------------------------------------- tool AI

// Dipanggil dari plugins/tools.js (create_audio_sticker). Hasilnya dibaca model AI.
async function runFromAi({ zack, z, jid }, args = {}) {
    const sender = z.sender || z.key.participant || z.key.remoteJid;
    const hint = 'Jangan ulangi tool ini. Sampaikan singkat ke user.';
    try {
        const r = await run(zack, z, { jid, sender, pack: args.pack, author: args.author });
        switch (r.status) {
            case 'sent':
                return { ok: true, sent: 'audio_sticker', note: 'Stiker bersuara sudah terkirim. Balas singkat saja (maks 1 kalimat).' };
            case 'waiting-audio':
                return {
                    ok: true,
                    waiting: 'audio',
                    note:
                        (r.silentVideo ? 'Videonya tidak punya suara. ' : 'Gambar / stiker sudah diterima. ') +
                        `Minta user kirim voice note atau audio dalam ${SESSION_SEC} detik. Tidak perlu caption atau command, nanti otomatis digabung jadi stiker bersuara.`,
                };
            case 'waiting-visual':
                return {
                    ok: true,
                    waiting: 'visual',
                    note: `Audio sudah diterima. Minta user kirim foto atau stiker dalam ${SESSION_SEC} detik. Tidak perlu caption atau command, nanti otomatis digabung jadi stiker bersuara.`,
                };
            case 'busy':
                return { ok: false, error: 'Permintaan stiker bersuara sebelumnya masih diproses.', hint };
            default:
                return {
                    ok: false,
                    error: 'Belum ada foto / stiker / video maupun audio yang bisa dipakai.',
                    hint:
                        'Jelaskan singkat: kirim foto atau stiker dan voice note / audio-nya (boleh terpisah, urutan bebas), lalu minta lagi. ' +
                        'Atau kirim video yang ada suaranya. Jangan minta URL.',
                };
        }
    } catch (e) {
        if (e instanceof as.StickerError) return { ok: false, error: e.message, hint };
        console.log('[SAUDIO] tool error:', e.stack || e.message);
        return { ok: false, error: 'Gagal membuat stiker bersuara.', hint };
    }
}

module.exports = {
    SESSION_SEC,
    RECENT_SEC,
    keyOf,
    run,
    onIncoming,
    runFromAi,
    hasSession,
    cancel,
    sendWithButtons,
    // untuk pengujian
    _state: { sessions, recent, busy },
};
