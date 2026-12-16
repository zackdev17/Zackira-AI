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

const { current } = require('../lib/botContext.js');

module.exports = {
    name: 'help',
    category: 'umum',
    usage: 'help',
    description: 'Lihat daftar command yang tersedia',
    ownerOnly: false,
    async execute({ zack, jid, prefix, commands }) {
        const lines = [...new Set(commands.values())]
            .filter((c) => !c.mainOnly || current().isMain)
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((c) => `${prefix}${c.name} - ${c.description}${c.ownerOnly ? ' (khusus owner)' : ''}`);

        await zack.sendMessage(jid, { text: `Daftar command:\n\n${lines.join('\n')}` }, { quoted: null });
    },
};