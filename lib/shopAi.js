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

const shop = require('./shop.js');
const shopOrder = require('./shopOrder.js');
const shopUi = require('./shopUi.js');
const { current, getVar } = require('./botContext.js');

const rp = shop.rp;
const clip = (s, n) => {
    s = String(s ?? '').trim();
    return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s;
};
const done = (obj) => JSON.stringify({ ok: true, ...obj });
const fail = (error, extra = {}) => JSON.stringify({ ok: false, error, ...extra });
const sent = (kind, extra = {}) => JSON.stringify({ ok: true, sent: kind, quiet: true, ...extra });

const active = () => {
    try {
        return shop.enabled() && !!current().isMain;
    } catch {
        return false;
    }
};
const hasCatalog = () => active() && shop.list().length > 0;

const TOOLS = [
    {
        type: 'function',
        function: {
            name: 'shop_search',
            description:
                'Lihat katalog produk yang DIJUAL bot ini (produk digital: file, script, template, dll) dan cari yang cocok. ' +
                'Pakai saat user tanya produk apa saja yang dijual, harga, stok, atau minta rekomendasi sesuai kebutuhan/budget. ' +
                'Hasil: daftar produk (id, nama, harga, kategori, stok, deskripsi). Kosongkan query untuk melihat semua produk.',
            parameters: {
                type: 'object',
                properties: {
                    query: { type: 'string', description: 'Kata kunci atau kebutuhan user, mis. "bot whatsapp", "template website". Kosong = semua produk.' },
                    category: { type: 'string', description: 'Filter kategori (opsional)' },
                    max_price: { type: 'integer', description: 'Batas harga maksimum dalam Rupiah (opsional)' },
                    limit: { type: 'integer', description: 'Jumlah maksimum hasil, default 8' },
                },
                required: [],
            },
        },
    },
    {
        type: 'function',
        function: {
            name: 'shop_send_product',
            description:
                'Kirim kartu detail satu produk (gambar preview, harga, deskripsi, tombol Beli) ke chat user. ' +
                'Pakai saat user minta lihat/detail/foto produk tertentu.',
            parameters: {
                type: 'object',
                properties: { product: { type: 'string', description: 'ID atau nama produk persis seperti di katalog' } },
                required: ['product'],
            },
        },
    },
    {
        type: 'function',
        function: {
            name: 'shop_create_payment',
            description:
                'Buat tagihan pembayaran QRIS untuk satu produk dan kirim QR-nya ke chat pribadi user. ' +
                'Pakai HANYA setelah user jelas ingin membeli produk tertentu (mis. "beli yang itu", "mau order", "checkout"). ' +
                'Produk dikirim otomatis begitu pembayaran terdeteksi. Harga ditentukan katalog, tidak bisa diubah lewat tool ini.',
            parameters: {
                type: 'object',
                properties: { product: { type: 'string', description: 'ID atau nama produk persis seperti di katalog' } },
                required: ['product'],
            },
        },
    },
    {
        type: 'function',
        function: {
            name: 'shop_check_payment',
            description:
                'Cek status pembayaran pesanan terakhir user. Kalau sudah dibayar, produk langsung dikirim. ' +
                'Pakai saat user bilang sudah bayar / sudah transfer / tanya status pesanan atau produk belum datang.',
            parameters: { type: 'object', properties: {}, required: [] },
        },
    },
    {
        type: 'function',
        function: {
            name: 'shop_cancel_payment',
            description: 'Batalkan tagihan QRIS yang masih menunggu pembayaran milik user. Pakai saat user minta membatalkan pesanan/tagihan.',
            parameters: { type: 'object', properties: {}, required: [] },
        },
    },
];

const NAMES = new Set(TOOLS.map((t) => t.function.name));
const isShopTool = (name) => NAMES.has(name);
const definitions = () => (active() ? TOOLS : []);

function stockText(p) {
    if (p.stock === null) return 'tersedia';
    return p.stock > 0 ? `sisa ${p.stock}` : 'habis';
}

const brief = (p) => ({
    id: p.id,
    nama: p.name,
    harga: p.price,
    harga_teks: rp(p.price),
    kategori: p.category,
    stok: stockText(p),
    deskripsi: clip(p.description, 220),
    ...(p.tags.length ? { tag: p.tags } : {}),
});

function resolve(query) {
    const r = shop.find(query, { allowNumber: false });
    if (r.product) return { product: r.product };
    if (r.candidates) {
        return { error: fail('Nama produk cocok dengan beberapa produk.', { kandidat: r.candidates.map(brief), hint: 'Tanyakan ke user mau yang mana (sebut nama produknya), jangan menebak.' }) };
    }
    return { error: fail(`Produk "${clip(query, 60)}" tidak ditemukan di katalog.`, { hint: 'Panggil shop_search untuk melihat produk yang ada, jangan mengarang produk.' }) };
}

const reasonText = (r) =>
    ({
        unavailable: 'Produk ini sedang tidak bisa dibeli.',
        soldout: 'Stok produk ini habis.',
        not_configured: 'Pembayaran QRIS belum dikonfigurasi di bot ini. Minta user menghubungi owner.',
        price: 'Harga produk belum valid. Minta user menghubungi owner.',
        slow: `Terlalu cepat membuat tagihan, tunggu ${r.waitSec} detik.`,
        gateway: `Gagal membuat tagihan di penyedia pembayaran (${clip(r.message, 100)}).`,
    }[r.reason] || 'Gagal memproses pembelian.');

async function search(args) {
    const q = String(args.query || '').trim();
    const maxPrice = Number.isFinite(Number(args.max_price)) && Number(args.max_price) > 0 ? Number(args.max_price) : null;
    const all = shop.list();
    if (!all.length) return done({ total: 0, produk: [], note: 'Katalog masih kosong, belum ada produk yang dijual.' });

    const items = shop.search({ query: q, category: args.category, maxPrice, limit: Math.min(12, Number(args.limit) || 8) });
    if (!items.length) {
        return done({
            total: 0,
            produk: [],
            kategori_tersedia: shop.categories(),
            note: 'Tidak ada produk yang cocok dengan pencarian itu. Katakan apa adanya, jangan mengarang produk; tawarkan kategori yang tersedia atau tampilkan semua produk.',
        });
    }
    return done({
        total: items.length,
        total_katalog: all.length,
        kategori_tersedia: shop.categories(),
        produk: items.map(brief),
        note: 'Rekomendasikan hanya dari daftar ini. Sebut nama produk persis, harga, dan alasan singkat. Untuk membeli, user cukup bilang produk mana.',
    });
}

async function sendProduct(args, ctx) {
    const r = resolve(args.product);
    if (r.error) return r.error;
    await shopUi.sendDetail(ctx.zack, ctx.jid, getVar('prefix'), r.product, { canBuy: !String(ctx.jid).endsWith('@g.us') });
    return sent('product_card', { produk: r.product.id, note: 'Kartu produk sudah terkirim. Balas singkat saja, jangan ulangi isi kartu.' });
}

async function createPayment(args, ctx) {
    const { zack, z, jid } = ctx;
    const prefix = getVar('prefix');
    if (String(jid).endsWith('@g.us')) {
        return fail('Pembelian hanya bisa lewat chat pribadi.', { hint: `Minta user chat bot secara pribadi lalu minta beli lagi (atau ketik ${prefix}buy <produk> di sana). Jangan buat tagihan di grup.` });
    }
    const r = resolve(args.product);
    if (r.error) return r.error;
    const product = r.product;

    if (product.price === 0) {
        const res = await shopOrder.createFree({ jid, product, buyerName: z.pushName });
        if (!res.ok) return fail(reasonText(res));
        const d = await shopUi.deliver(zack, res.order.id);
        if (!d.ok && !d.busy) return fail(`Produk gratis belum bisa dikirim (${clip(d.error, 100)}). Owner sudah diberi tahu.`);
        return sent('product', { produk: product.name, gratis: true, note: 'Produk gratis sudah dikirim. Balas singkat saja.' });
    }

    const res = await shopOrder.createOrder({ jid, product, buyerName: z.pushName });
    if (!res.ok) return fail(reasonText(res));
    const order = res.order;
    const summary = { id: order.id, produk: order.productName, harga: rp(order.amount), biaya_layanan: rp(order.fee), total_bayar: rp(order.total), batas_bayar: shopUi.fmtDate(order.expiresAt) };

    if (res.reused && order.lastSentAt && Date.now() - order.lastSentAt < 20000) {
        return sent('invoice', { sudah_dikirim: true, tagihan: summary, note: 'Tagihan yang sama baru saja dikirim. Balas singkat saja.' });
    }
    await shopUi.sendInvoice(zack, jid, prefix, order, res.reused);
    return sent('invoice', {
        tagihan: summary,
        note: 'QRIS sudah terkirim sebagai gambar bertombol (rincian lengkap ada di sana). Produk dikirim otomatis setelah pembayaran terdeteksi. Balas SINGKAT saja, jangan ulangi rincian tagihan atau mengarang QR/link/nomor rekening.',
    });
}

async function checkPayment(_args, ctx) {
    const { zack, jid } = ctx;
    const last = shopOrder.ordersFor(jid, 10).find((o) => o.status === 'pending' || o.status === 'paid') || shopOrder.lastFor(jid);
    if (!last) return fail('User belum punya pesanan.', { hint: 'Tawarkan melihat katalog.' });
    if (last.status === 'delivered') return done({ status: 'delivered', produk: last.productName, note: 'Pesanan terakhir sudah selesai dan produk sudah dikirim. Kalau user minta kirim ulang, arahkan hubungi owner dengan menyebut ID pesanan.', id: last.id });

    const r = await shopUi.settle(zack, last.id, { force: true });
    if (r.state === 'delivered') return sent('product', { produk: last.productName, note: 'Pembayaran terdeteksi dan produk sudah dikirim. Balas singkat saja.' });
    if (r.state === 'paid') {
        return done({
            status: 'paid',
            note: r.busy ? 'Pembayaran diterima dan produk sedang dikirim. Minta user menunggu sebentar.' : `Pembayaran diterima tapi produk belum terkirim (${clip(r.error, 100)}). Owner sudah diberi tahu dan bot mencoba lagi otomatis. Minta user tidak bayar lagi.`,
        });
    }
    return done({ status: r.state, note: shopUi.stateText(r.state, getVar('prefix')) });
}

async function cancelPayment(_args, ctx) {
    const o = await shopOrder.cancelPending(ctx.jid);
    return o ? done({ dibatalkan: o.id, produk: o.productName }) : fail('Tidak ada tagihan yang sedang menunggu pembayaran.');
}

async function run(name, args, ctx) {
    if (!active()) return fail('Fitur toko tidak tersedia di bot ini.');
    try {
        switch (name) {
            case 'shop_search':
                return await search(args || {});
            case 'shop_send_product':
                return await sendProduct(args || {}, ctx);
            case 'shop_create_payment':
                return await createPayment(args || {}, ctx);
            case 'shop_check_payment':
                return await checkPayment(args || {}, ctx);
            case 'shop_cancel_payment':
                return await cancelPayment(args || {}, ctx);
            default:
                return fail(`Tool ${name} tidak dikenal.`);
        }
    } catch (e) {
        console.log('[TOKO][AI] error:', e);
        return fail(clip(e.message, 160), { hint: 'Jangan ulangi tool ini. Sampaikan singkat ke user bahwa ada kendala dan sarankan coba lagi atau pakai command .katalog / .buy.' });
    }
}

module.exports = { TOOLS, definitions, isShopTool, hasCatalog, active, run };
