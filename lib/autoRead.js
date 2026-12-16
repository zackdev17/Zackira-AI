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

const { getFlag } = require('./settings.js');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function readDelay(text) {
    const len = String(text || '').length;
    return Math.min(4000, 800 + Math.min(len, 120) * 25 + Math.floor(Math.random() * 1200));
}

async function humanRead(zack, z, text) {
    if (!getFlag('autoRead')) return;
    try {
        const jid = z.key.remoteJid;
        await zack.sendPresenceUpdate('available', jid).catch(() => {});
        await sleep(readDelay(text));
        await zack.readMessages([z.key]);
    } catch (e) {
        console.log('[READ] gagal menandai dibaca:', e.message);
    }
}

module.exports = { humanRead, readDelay };
