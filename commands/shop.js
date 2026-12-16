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

const shop = require('../lib/shop.js');
const shopOrder = require('../lib/shopOrder.js');
const shopUi = require('../lib/shopUi.js');

const rp = shop.rp;
const reply = (zack, jid, text) => zack.sendMessage(jid, { text }, { quoted: null });

function notAvailableText(r, prefix) {
    return (
        {
            unavailable: 'Produk ini sedang tidak bisa dibeli. Coba produk lain lewat *' + prefix + 'katalog*.',
            soldout: 'Maaf, stok produk ini habis 🙏',
            not_configured: 'Pembayaran QRIS belum dikonfigurasi di server ini. Hubungi owner.',
            price: 'Harga produk ini belum diatur dengan benar. Hubungi owner.',
            slow: `Tunggu ${r.waitSec} detik sebelum membuat tagihan lagi.`,
            gateway: `Gagal membuat tagihan: ${r.message}`,
        }[r.reason] || 'Gagal memproses pembelian.'
    );
}

const disabled = (zack, jid) => reply(zack, jid, 'Toko sedang tidak aktif.');

const katalog = {
    name: 'katalog',
    aliases: ['produk', 'shop', 'toko', 'store'],
    category: 'toko',
    usage: 'katalog [kategori | nama produk]',
    description: 'Lihat katalog produk yang dijual',
    ownerOnly: false,
    mainOnly: true,
    async execute({ zack, jid, isGroup, args, raw, prefix }) {
        if (!shop.enabled()) return disabled(zack, jid);
        const q = String(raw || '').trim();
        if (!q) return shopUi.sendCatalog(zack, jid, prefix, {});

        const first = (args[0] || '').toLowerCase();
        if (first === 'semua' || first === 'all') {
            return shopUi.sendCatalog(zack, jid, prefix, { all: true, page: parseInt(args[1], 10) || 1 });
        }
        if (['kategori', 'kat', 'category'].includes(first)) {
            const rest = args.slice(1);
            const cats = shop.categories();
            const has = (name) => cats.some((c) => c.name.toLowerCase() === name.toLowerCase());
            let name = rest.join(' ');
            let page = 1;
            if (!has(name) && rest.length > 1 && /^\d+$/.test(rest[rest.length - 1])) {
                page = parseInt(rest[rest.length - 1], 10);
                name = rest.slice(0, -1).join(' ');
            }
            if (!name || !has(name)) {
                return reply(zack, jid, cats.length ? `Kategori tidak ditemukan. Pilihan: ${cats.map((c) => c.name).join(', ')}` : 'Katalog masih kosong.');
            }
            return shopUi.sendCatalog(zack, jid, prefix, { category: name, page: page > 1 ? page : 0 });
        }

        if (shop.categories().some((c) => c.name.toLowerCase() === q.toLowerCase())) {
            return shopUi.sendCatalog(zack, jid, prefix, { category: q });
        }
        const r = shop.find(q);
        if (r.product) return shopUi.sendDetail(zack, jid, prefix, r.product, { canBuy: !isGroup });
        return shopUi.sendCatalog(zack, jid, prefix, { query: q });
    },
};

async function checkLatest(zack, jid, prefix) {
    const last = shopOrder.ordersFor(jid, 10).find((o) => o.status === 'pending' || o.status === 'paid') || shopOrder.lastFor(jid);
    if (!last) return reply(zack, jid, `Belum ada pesanan. Lihat produk dengan *${prefix}katalog*.`);
    if (last.status === 'delivered') {
        return reply(zack, jid, `Pesanan terakhirmu (${last.productName}, ${last.id}) sudah terkirim ✅\nKalau filenya perlu dikirim ulang, hubungi owner dengan menyebut ID pesanan.`);
    }
    const r = await shopUi.settle(zack, last.id, { force: true });
    if (r.state === 'delivered') return;
    return reply(zack, jid, shopUi.stateText(r.state, prefix, { error: r.error }));
}

const buy = {
    name: 'buy',
    aliases: ['beli'],
    category: 'toko',
    usage: 'buy <id | nomor | nama produk>',
    description: 'Beli produk lewat QRIS (produk dikirim otomatis setelah bayar)',
    ownerOnly: false,
    mainOnly: true,
    async execute({ zack, z, jid, isGroup, args, raw, prefix }) {
        if (!shop.enabled()) return disabled(zack, jid);
        if (isGroup) {
            return reply(zack, jid, `Pembelian cuma bisa lewat chat pribadi ya 🙏 (tagihan dan produk dikirim ke sana).\nChat bot langsung lalu ketik *${prefix}buy <produk>*.`);
        }

        const sub = (args[0] || '').toLowerCase();
        if (sub === 'cek') return checkLatest(zack, jid, prefix);
        if (sub === 'batal') {
            const o = await shopOrder.cancelPending(jid);
            return reply(zack, jid, o ? `Tagihan ${o.id} (${o.productName}) dibatalkan.` : 'Tidak ada tagihan yang menunggu pembayaran.');
        }

        const q = String(raw || '').trim();
        if (!q) {
            return reply(zack, jid, `Format: *${prefix}buy <id, nomor, atau nama produk>*\n\nContoh: *${prefix}buy script-bot*\nLihat daftar produk dengan *${prefix}katalog*.`);
        }

        const found = shop.find(q);
        if (found.candidates) {
            const lines = found.candidates.map((p) => `• ${p.name} (${rp(p.price)}) → *${prefix}buy ${p.id}*`);
            return reply(zack, jid, `Maksud kamu yang mana?\n\n${lines.join('\n')}`);
        }
        const product = found.product;
        if (!product) return reply(zack, jid, `Produk "${q}" tidak ditemukan. Lihat daftar produk dengan *${prefix}katalog*.`);

        if (product.price === 0) {
            const res = await shopOrder.createFree({ jid, product, buyerName: z.pushName });
            if (!res.ok) return reply(zack, jid, notAvailableText(res, prefix));
            const d = await shopUi.deliver(zack, res.order.id);
            if (!d.ok && !d.busy) return reply(zack, jid, `Produk gratis belum bisa dikirim (${d.error}). Owner sudah diberi tahu.`);
            return;
        }

        const res = await shopOrder.createOrder({ jid, product, buyerName: z.pushName });
        if (!res.ok) return reply(zack, jid, notAvailableText(res, prefix));
        return shopUi.sendInvoice(zack, jid, prefix, res.order, res.reused);
    },
};

const STATUS_LABEL = {
    pending: '⏳ Menunggu pembayaran',
    paid: '📦 Dibayar, sedang dikirim',
    delivered: '✅ Selesai',
    expired: '⌛ Kedaluwarsa',
    canceled: '🚫 Dibatalkan',
    rejected: '❌ Ditolak',
};

const pesanan = {
    name: 'pesanan',
    aliases: ['myorder', 'orderku'],
    category: 'toko',
    usage: 'pesanan',
    description: 'Lihat 5 pesanan terakhirmu',
    ownerOnly: false,
    mainOnly: true,
    async execute({ zack, jid, isGroup, prefix }) {
        if (!shop.enabled()) return disabled(zack, jid);
        if (isGroup) return reply(zack, jid, `Cek pesanan lewat chat pribadi ya 🙏 ketik *${prefix}pesanan* di sana.`);
        const list = shopOrder.ordersFor(jid, 5);
        if (!list.length) return reply(zack, jid, `Belum ada pesanan. Lihat produk dengan *${prefix}katalog*.`);
        const lines = list.map(
            (o) => `*${o.productName}*\n${STATUS_LABEL[o.status] || o.status}\n${o.free ? 'Gratis' : rp(o.total)} • ${shopUi.fmtDate(o.createdAt)}\nID: ${o.id}`
        );
        const hasOpen = list.some((o) => o.status === 'pending' || o.status === 'paid');
        return reply(zack, jid, `🧾 *Pesananmu*\n\n${lines.join('\n\n')}${hasOpen ? `\n\nSudah bayar? Ketik *${prefix}buy cek*.` : ''}`);
    },
};

module.exports = [katalog, buy, pesanan];
