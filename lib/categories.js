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

const CATEGORIES = [
    { id: 'umum', title: 'Menu Umum', icon: '📌', desc: 'Menu, info, dan status bot' },
    { id: 'media', title: 'Menu Media', icon: '🎧', desc: 'Lagu, video, gambar, dan pencarian' },
    { id: 'toko', title: 'Menu Toko', icon: '🛒', desc: 'Katalog produk dan pembelian QRIS' },
    { id: 'grup', title: 'Menu Grup', icon: '👥', desc: 'Admin grup dan proteksi' },
    { id: 'owner', title: 'Menu Owner', icon: '👑', desc: 'Pengaturan khusus pemilik bot' },
    { id: 'jadibot', title: 'Menu Jadibot', icon: '🤖', desc: 'Sewa bot dan premium' },
];

const byId = (id) => CATEGORIES.find((c) => c.id === id) || null;
const categoryOf = (cmd) => cmd.category || 'umum';

module.exports = { CATEGORIES, byId, categoryOf };
