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

const { getBotMode, setBotMode } = require('../lib/settings.js');

module.exports = {
    name: 'modebot',
    category: 'owner',
    usage: 'modebot private|group|all',
    description: 'Atur bot (command) aktif di private chat / group / keduanya',
    ownerOnly: true,
    async execute({ zack, jid, args, prefix }) {
        const arg = (args[0] || '').toLowerCase();

        if (!arg) {
            await zack.sendMessage(
                jid,
                {
                    text:
                        `Mode bot saat ini: *${getBotMode()}*\n\n` +
                        `Cara ganti:\n` +
                        `${prefix}modebot all → bot aktif di private chat & group\n` +
                        `${prefix}modebot private → bot cuma aktif di private chat\n` +
                        `${prefix}modebot group → bot cuma aktif di group`,
                },
                { quoted: null }
            );
            return;
        }

        if (!['all', 'private', 'group'].includes(arg)) {
            await zack.sendMessage(
                jid,
                { text: 'Mode tidak dikenali. Pilihan: all, private, group.' },
                { quoted: null }
            );
            return;
        }

        setBotMode(arg);
        await zack.sendMessage(jid, { text: `✅ Mode bot diubah jadi *${arg}*.` }, { quoted: null });
    },
};