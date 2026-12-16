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

const fs = require('fs');
const path = require('path');
const { getChatMode, getBotMode, getFlag } = require('../lib/settings.js');
const { getOwnerNumbers } = require('../lib/owner.js');
const { current, getVar } = require('../lib/botContext.js');
const ui = require('../lib/interactive.js');

function formatRuntime(ms) {
    const totalSec = Math.floor(ms / 1000);
    const d = Math.floor(totalSec / 86400);
    const h = Math.floor((totalSec % 86400) / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    if (d > 0) return `${d}d ${h}h ${m}m`;
    if (h > 0) return `${h}h ${m}m ${s}s`;
    return `${m}m ${s}s`;
}

function modeLabel(mode) {
    if (mode === 'private') return '🔒 Private';
    if (mode === 'group') return '👥 Group';
    return '🌐 Public';
}

const box = (icon, label, lines) => `┌───「 ${icon} *${label}* 」\n${lines.map((l) => `│  ${l}`).join('\n')}\n└───`;

function loadImage() {
    const file = path.join(process.cwd(), 'image', 'menu.jpg');
    return fs.existsSync(file) ? fs.readFileSync(file) : undefined;
}

function linkButtons() {
    const out = [];
    const site = String(process.env.BOT_WEBSITE || (current().isMain ? 'https://zackuplay.web.id' : '')).trim();
    if (/^https?:\/\//i.test(site)) out.push({ type: 'url', label: 'Website', url: site });
    const owner = getOwnerNumbers()[0];
    if (owner) out.push({ type: 'url', label: 'Kontak Owner', url: `https://wa.me/${owner}` });
    return out;
}

module.exports = {
    name: 'tentang',
    aliases: ['about', 'infobot'],
    category: 'umum',
    usage: 'tentang',
    description: 'Info tentang bot: versi, status, dan fitur utama',
    ownerOnly: false,
    async execute({ zack, jid, prefix, commands }) {
        const total = [...new Set(commands.values())].filter((c) => !c.mainOnly || current().isMain).length;

        const info = box('🤖', 'TENTANG BOT', [
            `• *Nama* : ${getVar('botname')}`,
            `• *Versi* : ${global.botVersion}`,
            `• *Author* : ${getVar('author')}`,
            `• *Runtime* : ${formatRuntime(Date.now() - current().startTime)}`,
            `• *Mode AI* : ${getFlag('autoAiOff') ? '⛔ Mati' : modeLabel(getChatMode())}`,
            `• *Mode Bot* : ${modeLabel(getBotMode())}`,
            `• *Perintah* : ${total}`,
        ]);
        const fitur = box('✨', 'FITUR UTAMA', [
            '• Ngobrol dengan AI (Groq)',
            '• Lagu, video, dan pencarian gambar',
            '• Stiker bersuara',
            '• Admin grup dan proteksi',
            '• Jadibot: pasang bot di nomormu',
        ]);
        const text = `${info}\n\n${fitur}\n\nKetik *${prefix}menu* untuk melihat semua perintah.`;

        const buttons = [{ type: 'reply', label: '📋 Buka Menu', id: `${prefix}menu` }, ...linkButtons()];
        try {
            await ui.sendButtons(zack, jid, { title: 'TENTANG BOT', text, footer: `© ${getVar('author')}`, imageUrl: loadImage(), buttons });
        } catch (e) {
            console.log('Tentang bot (tombol) gagal, fallback teks:', e.message);
            await zack.sendMessage(jid, { text }, { quoted: null });
        }
    },
};
