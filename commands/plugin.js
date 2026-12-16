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

const loader = require('../lib/pluginLoader.js');

module.exports = {
    name: 'plugin',
    aliases: ['plugins'],
    category: 'owner',
    usage: 'plugin [reload]',
    description: 'Lihat dan muat ulang plugin di folder plugins',
    ownerOnly: true,
    async execute({ zack, jid, args, prefix }) {
        const say = (text) => zack.sendMessage(jid, { text }, { quoted: null });
        const list = args[0] === 'reload' ? await loader.reload() : loader.status();
        if (!list.length) {
            return say('Belum ada plugin. Taruh file .js di folder *plugins/*, nanti dikenali otomatis.');
        }
        const lines = list.map((p) => {
            const parts = [...p.commands.map((n) => `${prefix}${n}`), ...p.tools.map((n) => `tool ${n}`)];
            const mark = p.error && !parts.length ? '❌' : '✅';
            return `${mark} *${p.key}*${parts.length ? `: ${parts.join(', ')}` : ''}${p.error ? `\n   ${p.error}` : ''}`;
        });
        return say(`*Plugin (${list.length})*\n\n${lines.join('\n')}\n\nKetik *${prefix}plugin reload* untuk memuat ulang semuanya.`);
    },
};
