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

const URL_RE = /https?:\/\/|www\./i;
const LIST_RE = /^\s*(?:\d+[.)]|[-*•])\s+/m;

const enabled = () => !['off', 'false', '0', 'no'].includes(String(process.env.AI_HUMAN_DELAY ?? 'on').toLowerCase());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const typingMs = (s) => Math.min(1600, 450 + String(s).length * 22);

function splitBubbles(text, { max = 3, minLen = 110 } = {}) {
    const t = String(text || '').trim();
    if (!t || t.length < minLen) return [t];
    if (/```/.test(t) || LIST_RE.test(t) || URL_RE.test(t) || /\|.*\|/.test(t)) return [t];
    let parts = t.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
    if (parts.length < 2) return [t];
    while (parts.length > max) {
        let k = 0;
        for (let i = 1; i < parts.length - 1; i++) if (parts[i].length < parts[k].length) k = i;
        if (parts[k].length > parts[parts.length - 1].length && k === 0) k = parts.length - 2;
        const merged = `${parts[k]}\n\n${parts[k + 1]}`;
        parts.splice(k, 2, merged);
    }
    return parts;
}

async function sendBubbles(zack, jid, text, sendOne) {
    const parts = enabled() ? splitBubbles(text) : [String(text || '').trim()];
    if (parts.length < 2) {
        await sendOne(parts[0] || '');
        return 1;
    }
    for (let i = 0; i < parts.length; i++) {
        await zack.sendPresenceUpdate('composing', jid).catch(() => {});
        await sleep(typingMs(parts[i]));
        await sendOne(parts[i]);
        await zack.sendPresenceUpdate('paused', jid).catch(() => {});
        if (i < parts.length - 1) await sleep(350);
    }
    return parts.length;
}

module.exports = { enabled, sleep, splitBubbles, sendBubbles, typingMs };
