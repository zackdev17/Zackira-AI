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
const { isOwner } = require('./owner.js');

const handled = new Set();

async function handleCalls(zack, calls) {
    if (!getFlag('antiCall')) return;
    for (const call of calls || []) {
        if (!call || call.status !== 'offer' || handled.has(call.id)) continue;
        handled.add(call.id);
        if (handled.size > 200) handled.delete(handled.values().next().value);

        const caller = call.callerPn || call.from;
        try {
            await zack.rejectCall(call.id, call.from);
        } catch (e) {
            console.log('[CALL] gagal menolak telepon:', e.message);
        }
        if (call.isGroup) {
            console.log('[CALL] telepon grup ditolak');
            continue;
        }
        if ((await isOwner(zack, call.from)) || (await isOwner(zack, caller))) {
            console.log('[CALL] telepon owner ditolak, tidak diblokir');
            continue;
        }
        try {
            await zack.sendMessage(caller, { text: '📵 Maaf, bot tidak menerima telepon. Nomor kamu diblokir otomatis.' });
        } catch (e) {
            console.log('[CALL] gagal kirim pesan peringatan:', e.message);
        }
        try {
            await zack.updateBlockStatus(caller, 'block');
            console.log(`[CALL] ${caller} menelepon -> ditolak & diblokir`);
        } catch (e) {
            console.log('[CALL] gagal memblokir:', e.message);
        }
    }
}

module.exports = { handleCalls };
