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

const lib = require('./stickerLibrary.js');
const { current } = require('./botContext.js');

const MARK_RE = /\[\s*stiker\s*:\s*([^\]\n]{1,24})\]/gi;
const EXPLICIT_RE =
    /\b(?:kirim|kasih|bales|balas|pake|pakai|coba)\w*\s+(?:aku\s+|dong\s+)?(?:satu\s+)?(?:stiker|sticker)\b|\b(?:stiker|sticker)\s+(?:dong|donk|aja|doang)\b/i;
const MAX_USER_TEXT = 500;

const lastSent = new Map();

const enabled = () => !['off', 'false', '0', 'no'].includes(String(process.env.AI_STICKER ?? 'on').toLowerCase());
const gapMs = (isGroup) => Math.max(10, parseInt(process.env.AI_STICKER_GAP) || 120) * 1000 * (isGroup ? 3 : 1);
const keyOf = (jid) => `${current().id}:${jid}`;
const cooldownOk = (jid, isGroup) => Date.now() - (lastSent.get(keyOf(jid)) || 0) >= gapMs(isGroup);
const isExplicit = (text) => EXPLICIT_RE.test(String(text || ''));

function shouldOffer({ zack, jid, isGroup, text }) {
    if (!enabled()) return false;
    if (zack && lib.syncDue()) lib.syncChannels(zack).catch((e) => console.log('[STIKER] sync gagal:', e.message));
    if (!lib.available().length) return false;
    if (String(text || '').length > MAX_USER_TEXT) return false;
    return isExplicit(text) || cooldownOk(jid, isGroup);
}

function rule(text) {
    const moods = lib.available().join(', ');
    const asked = isExplicit(text);
    return (
        '\n\nSTIKER REAKSI (dikirim bot dari koleksinya, kamu tidak perlu membuatnya):\n' +
        (asked
            ? '- User minta stiker: balas dengan stiker yang paling pas lewat penanda di akhir balasan.\n'
            : '- Sesekali saja (sekitar 1 dari 6 balasan), kalau momennya benar-benar pas (lucu, senang, sedih, kaget, bingung, terima kasih, dll), akhiri balasan dengan SATU penanda [stiker:nama]. Jangan di jawaban serius, teknis, atau panjang.\n') +
        '- Boleh membalas stiker saja kalau sudah cukup, tulis penandanya saja.\n' +
        `- nama yang tersedia: ${moods}. Penanda dihapus otomatis sebelum terkirim, jangan menyebutnya.`
    );
}

function take(raw, { jid, isGroup, text }) {
    const marks = [...String(raw || '').matchAll(MARK_RE)].map((m) => m[1]);
    const clean = String(raw || '').replace(MARK_RE, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    if (!marks.length) return { text: clean, mood: null, stored: clean };
    const avail = lib.available();
    const mood = lib.normMood(marks[marks.length - 1]);
    const allowed = enabled() && avail.includes(mood) && (isExplicit(text) || cooldownOk(jid, isGroup));
    if (!allowed) return { text: clean, mood: null, stored: clean };
    lastSent.set(keyOf(jid), Date.now());
    return { text: clean, mood, stored: clean ? `${clean} [stiker:${mood}]` : `[stiker:${mood}]` };
}

async function send(zack, jid, mood) {
    const item = lib.pick(mood, keyOf(jid));
    if (!item) return false;
    try {
        await zack.sendMessage(jid, { sticker: lib.read(item), isAnimated: !!item.animated }, { quoted: null });
        console.log(`[STIKER] ${mood} (${item.src}) -> ${jid}`);
        return true;
    } catch (e) {
        console.log('[STIKER] gagal kirim:', e.message);
        return false;
    }
}

module.exports = { enabled, shouldOffer, rule, take, send, isExplicit, cooldownOk, _lastSent: lastSent };
