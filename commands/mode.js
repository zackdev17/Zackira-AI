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

const { getChatMode, setChatMode } = require('../lib/settings.js');

module.exports = {
    name: 'modeai',
    category: 'owner',
    usage: 'mode private|group|all',
    description: 'Atur AI balas di private chat / group / keduanya',
    ownerOnly: true,
    async execute({ zack, jid, args, prefix }) {
        const arg = (args[0] || '').toLowerCase();

        if (!arg) {
            await zack.sendMessage(
                jid,
                {
                    text:
                        `Mode chat AI saat ini: *${getChatMode()}*\n\n` +
                        `Cara ganti:\n` +
                        `${prefix}mode all → balas di private chat & group\n` +
                        `${prefix}mode private → cuma balas di private chat\n` +
                        `${prefix}mode group → cuma balas di group`,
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

        setChatMode(arg);
        await zack.sendMessage(jid, { text: `✅ Mode chat AI diubah jadi *${arg}*.` }, { quoted: null });
    },
};