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

const { AsyncLocalStorage } = require('async_hooks');

const als = new AsyncLocalStorage();

const TYPES = ['image', 'video', 'audio', 'sticker', 'document'];

function record(jid, content) {
    const box = als.getStore();
    if (!box || !content || typeof content !== 'object') return;
    const text = typeof content.text === 'string' ? content.text : typeof content.caption === 'string' ? content.caption : '';
    const type = TYPES.find((t) => content[t]) || (content.text !== undefined ? 'text' : 'other');
    box.sent.push({ jid, type, text });
}

async function capture(fn) {
    const box = { sent: [] };
    return als.run(box, async () => {
        try {
            return { value: await fn(), error: null, sent: box.sent };
        } catch (e) {
            return { value: undefined, error: e, sent: box.sent };
        }
    });
}

function summarize(sent, max = 500) {
    const texts = sent.map((s) => s.text).filter(Boolean).join('\n---\n');
    const media = sent.filter((s) => s.type !== 'text' && s.type !== 'other').map((s) => s.type);
    const out = texts.length > max ? `${texts.slice(0, max)}…` : texts;
    return { text: out, media: [...new Set(media)], count: sent.length };
}

module.exports = { record, capture, summarize };
