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

const { getVar } = require('../lib/botContext.js');
const { sampleLive } = require('../lib/sysStats.js');
const { renderStatusCard, fmtBytes, fmtUptime } = require('../lib/statusCard.js');

function nowWib() {
    return new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', hour12: false, day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' WIB';
}

module.exports = {
    name: 'ping',
    category: 'umum',
    usage: 'ping',
    description: 'Status sistem bot secara realtime (gambar)',
    ownerOnly: false,
    async execute({ zack, z, jid }) {
        const t0 = Date.now();
        try {
            await zack.sendPresenceUpdate('composing', jid);
        } catch {}
        let ping = Date.now() - t0;
        const sent = Number(z?.messageTimestamp);
        if ((!ping || ping < 1) && sent) ping = Math.max(1, Date.now() - sent * 1000);

        try {
            const live = await sampleLive(500);
            const png = renderStatusCard({
                ...live,
                ping: Math.max(1, ping),
                title: getVar('botname'),
                version: global.botVersion,
                timestamp: nowWib(),
            });
            const caption =
                `*STATUS SISTEM*\n` +
                `• Latency : ${Math.max(1, ping)} ms\n` +
                `• CPU     : ${live.cpu.toFixed(0)}% (${live.cpuCores} core)\n` +
                `• RAM     : ${fmtBytes(live.ramUsed)} / ${fmtBytes(live.ramTotal)}\n` +
                `• Uptime  : ${fmtUptime(live.uptimeBot)}`;
            await zack.sendMessage(jid, { image: png, caption }, { quoted: null });
        } catch (e) {
            console.log('[PING] gagal membuat gambar status:', e.message);
            await zack.sendMessage(jid, { text: `Pong! ${Math.max(1, ping)} ms` }, { quoted: null });
        }
    },
};
