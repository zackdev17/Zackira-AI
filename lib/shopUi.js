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
const axios = require('axios');
const chalk = require('chalk');
const ui = require('./interactive.js');
const shop = require('./shop.js');
const shopOrder = require('./shopOrder.js');
const { fetchImage } = require('./linkSearch.js');
const { renderShopReceipt } = require('./receipt.js');
const { getVar } = require('./botContext.js');

const PAGE_SIZE = 10;
const MAX_PREVIEW_BYTES = 8 * 1024 * 1024;
const POLL_MS = 10000;

const rp = shop.rp;
const clip = (s, n) => {
    s = String(s ?? '').trim();
    return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s;
};
const send = (zack, jid, content) => zack.sendMessage(jid, typeof content === 'string' ? { text: content } : content, { quoted: null });

function fmtDate(ms) {
    const s = new Intl.DateTimeFormat('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    }).format(new Date(ms));
    return `${s.replace(/\./g, ':').replace(',', '')} WIB`;
}

async function loadQr(source) {
    if (!source) return undefined;
    const m = String(source).match(/^data:image\/[a-z]+;base64,(.+)$/i);
    if (m) return Buffer.from(m[1], 'base64');
    try {
        const res = await axios.get(source, { responseType: 'arraybuffer', timeout: 15000, maxContentLength: 3 * 1024 * 1024 });
        return Buffer.from(res.data);
    } catch {
        return source;
    }
}

async function loadPreview(p) {
    if (!p.image) return undefined;
    try {
        if (/^https?:\/\//i.test(p.image)) return (await fetchImage(p.image)).buffer;
        const f = shop.fileState(p.image);
        if (!f.ok || f.size > MAX_PREVIEW_BYTES) return undefined;
        return fs.readFileSync(f.abs);
    } catch (e) {
        console.log(`[TOKO] preview ${p.id} gagal dimuat: ${e.message}`);
        return undefined;
    }
}

function stockLabel(p) {
    if (p.stock === null) return 'Tersedia';
    return p.stock > 0 ? `Sisa ${p.stock}` : 'Habis';
}

function productText(p, { full = true } = {}) {
    const lines = [`*${p.name}*`, '', `💰 ${rp(p.price)}`, `📁 ${p.category}`, `📦 ${stockLabel(p)}`, `🆔 ${p.id}`];
    if (full && p.description) lines.push('', p.description);
    return lines.join('\n');
}

function listLine(p, n) {
    return `*${n}. ${p.name}*\n   ${rp(p.price)} • ${p.category}${p.stock !== null && p.stock <= 0 ? ' • Habis' : ''}\n   ID: ${p.id}`;
}

async function sendRows(zack, jid, prefix, { title, text, items }) {
    const rows = items.map((p) => ({
        title: clip(p.name, 24),
        description: clip(`${rp(p.price)} • ${p.category}${p.stock !== null && p.stock <= 0 ? ' • Habis' : ''}`, 72),
        id: `${prefix}katalog ${p.id}`,
    }));
    await ui.sendList(zack, jid, {
        title,
        text,
        footer: `Beli: ${prefix}buy <id>`,
        buttonLabel: 'Lihat Produk',
        sections: [{ title: 'Produk', rows }],
    });
}

async function sendTextList(zack, jid, prefix, { heading, items, page, pageCmd }) {
    const everyone = shop.list();
    const pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
    const cur = Math.min(Math.max(page || 1, 1), pages);
    const slice = items.slice((cur - 1) * PAGE_SIZE, cur * PAGE_SIZE);
    const body = slice.map((p) => listLine(p, everyone.findIndex((x) => x.id === p.id) + 1)).join('\n\n');
    const nav = cur < pages ? `\n\n➡️ Halaman berikutnya: *${prefix}${pageCmd} ${cur + 1}*` : '';
    await send(zack, jid, `${heading}${pages > 1 ? ` (hal ${cur}/${pages})` : ''}\n\n${body}${nav}\n\nBeli: *${prefix}buy <nomor atau id>*\nDetail: *${prefix}katalog <id>*`);
}

async function sendCatalog(zack, jid, prefix, view = {}) {
    const name = getVar('botname');
    const everyone = shop.list();
    if (!everyone.length) {
        return send(zack, jid, `🛒 *Katalog ${name}*\n\nBelum ada produk yang dijual. Coba lagi nanti ya 🙏`);
    }

    let items = null;
    let heading = '';
    let title = 'KATALOG';
    let pageCmd = 'katalog semua';
    if (view.category) {
        items = everyone.filter((p) => p.category.toLowerCase() === view.category.toLowerCase());
        const label = items[0]?.category || view.category;
        heading = `📁 *${label}*`;
        title = clip(label, 60);
        pageCmd = `katalog kategori ${label}`;
    } else if (view.query) {
        items = shop.search({ query: view.query, limit: PAGE_SIZE });
        heading = `🔎 *Hasil "${clip(view.query, 40)}"*`;
        title = 'HASIL PENCARIAN';
    } else if (view.all) {
        items = everyone;
        heading = `🛒 *Semua Produk ${name}*`;
        title = clip(`SEMUA PRODUK`, 60);
    }

    if (items) {
        if (!items.length) return send(zack, jid, `${heading}\n\nTidak ada produk yang cocok. Ketik *${prefix}katalog* untuk melihat semuanya.`);
        if (items.length <= ui.LIMITS.maxRows && !view.page) {
            try {
                return await sendRows(zack, jid, prefix, { title, text: `${heading}\n${items.length} produk. Pilih satu untuk melihat detail.`, items });
            } catch (e) {
                console.log('[TOKO] daftar interaktif gagal, fallback teks:', e.message);
            }
        }
        return sendTextList(zack, jid, prefix, { heading, items, page: view.page, pageCmd });
    }

    const text = `🛒 *Katalog ${name}*\n\n${everyone.length} produk tersedia. Pilih produk untuk melihat detail dan harga, lalu beli lewat QRIS.`;
    if (everyone.length <= ui.LIMITS.maxRows) {
        try {
            return await sendRows(zack, jid, prefix, { title: `KATALOG ${name}`, text, items: everyone });
        } catch (e) {
            console.log('[TOKO] katalog interaktif gagal, fallback teks:', e.message);
            return sendTextList(zack, jid, prefix, { heading: `🛒 *Katalog ${name}*`, items: everyone, page: 1, pageCmd: 'katalog semua' });
        }
    }
    const cats = shop.categories();
    const rows = cats.slice(0, ui.LIMITS.maxRows - 1).map((c) => ({ title: clip(`📁 ${c.name}`, 24), description: `${c.count} produk`, id: `${prefix}katalog kategori ${c.name}` }));
    rows.push({ title: '📋 Semua produk', description: `${everyone.length} produk (daftar teks)`, id: `${prefix}katalog semua` });
    try {
        await ui.sendList(zack, jid, { title: `KATALOG ${name}`, text, footer: `Beli: ${prefix}buy <id>`, buttonLabel: 'Pilih Kategori', sections: [{ title: 'Kategori', rows }] });
    } catch (e) {
        console.log('[TOKO] kategori interaktif gagal, fallback teks:', e.message);
        await send(zack, jid, `${text}\n\n${cats.map((c) => `• ${c.name} (${c.count}) → *${prefix}katalog kategori ${c.name}*`).join('\n')}\n• Semua → *${prefix}katalog semua*`);
    }
}

async function sendDetail(zack, jid, prefix, p, { canBuy = true } = {}) {
    const st = shop.status(p);
    const text = productText(p);
    const buttons = [];
    if (st.buyable && canBuy) buttons.push({ type: 'reply', label: '🛒 Beli Sekarang', id: `${prefix}buy ${p.id}` });
    buttons.push({ type: 'reply', label: '📚 Katalog', id: `${prefix}katalog` });
    const image = await loadPreview(p);
    try {
        await ui.sendButtons(zack, jid, {
            title: clip(p.name, 60),
            text: clip(text, ui.LIMITS.body),
            footer: st.buyable ? (canBuy ? 'Bayar QRIS, produk dikirim otomatis' : `Beli lewat chat pribadi: ${prefix}buy ${p.id}`) : 'Stok habis',
            imageUrl: image,
            buttons,
        });
    } catch (e) {
        console.log('[TOKO] detail (tombol) gagal, fallback:', e.message);
        const caption = `${text}\n\n${st.buyable ? `Beli: *${prefix}buy ${p.id}*` : 'Stok habis.'}`;
        await send(zack, jid, image ? { image, caption } : caption);
    }
}

async function sendInvoice(zack, jid, prefix, order, reused) {
    const text =
        `🧾 *Tagihan Pembelian*${reused ? ' (tagihan yang masih aktif)' : ''}\n\n` +
        `• Produk : ${order.productName}\n` +
        `• Harga  : ${rp(order.amount)}\n` +
        `• Biaya layanan : ${rp(order.fee)}\n` +
        `• *Total bayar : ${rp(order.total)}*\n` +
        `• Bayar sebelum : ${fmtDate(order.expiresAt)}\n\n` +
        `Scan QRIS dengan e-wallet atau m-banking. Produk dikirim otomatis begitu pembayaran terdeteksi.`;
    const buttons = [
        { type: 'reply', label: 'Cek Pembayaran', id: `${prefix}buy cek` },
        { type: 'reply', label: 'Batalkan', id: `${prefix}buy batal` },
    ];
    if (order.payUrl) buttons.push({ type: 'url', label: 'Buka Halaman Bayar', url: order.payUrl });
    const qr = await loadQr(order.qrImage);
    try {
        await ui.sendButtons(zack, jid, { title: 'QRIS PEMBELIAN', text, footer: `ID ${order.id}`.slice(0, 60), imageUrl: qr, buttons });
    } catch (e) {
        console.log('[TOKO] tagihan (tombol) gagal, fallback:', e.message);
        const caption = `${text}\n\nCek: ${prefix}buy cek\nBatal: ${prefix}buy batal${order.payUrl ? `\nLink bayar: ${order.payUrl}` : ''}`;
        await send(zack, jid, qr && typeof qr !== 'string' ? { image: qr, caption } : caption);
    }
    shopOrder.patchOrder(order.id, { lastSentAt: Date.now() });
}

const digitsOf = (jid) => String(jid || '').split('@')[0].split(':')[0].replace(/[^0-9]/g, '');

function buyerLabel(order) {
    const num = String(order.jid || '').endsWith('@s.whatsapp.net') ? digitsOf(order.jid) : '';
    return `${order.buyerName || 'Pembeli'}${num ? ` (wa.me/${num})` : ''}`;
}

async function notifyOwners(zack, text) {
    if (String(process.env.SHOP_NOTIFY_OWNER || 'true').toLowerCase() === 'false') return;
    const owners = (global.ownerNumbers || []).map((n) => String(n).replace(/[^0-9]/g, '')).filter(Boolean);
    for (const n of new Set(owners)) {
        try {
            await send(zack, `${n}@s.whatsapp.net`, text);
        } catch (e) {
            console.log(chalk.yellow(`[TOKO] gagal memberi tahu owner ${n}: ${e.message}`));
        }
    }
}

async function deliver(zack, id, { notifyBuyer = false } = {}) {
    if (!shopOrder.claim(id)) return { ok: false, busy: true };
    try {
        let order = shopOrder.getOrder(id);
        if (!order) return { ok: false, error: 'pesanan tidak ditemukan' };
        if (order.status === 'delivered') return { ok: true, already: true, order };
        if (order.status !== 'paid') return { ok: false, error: `status pesanan ${order.status}` };
        const jid = order.jid;
        const prefix = getVar('prefix');

        const live = shop.get(order.productId);
        const names = live ? live.files : order.files || [];
        const note = (live ? live.note : order.note) || '';
        const files = names.map(shop.fileState);
        const bad = files.filter((f) => !f.ok);

        try {
            if (bad.length) throw new Error(`file produk bermasalah: ${bad.map((f) => `${f.name} (${f.reason})`).join(', ')}`);

            if (!order.headerSent) {
                const head = order.free ? '🎁 *Produk gratis untukmu!*' : '✅ *Pembayaran diterima, terima kasih!*';
                await send(
                    zack,
                    jid,
                    `${head}\n\n🛍️ Produk : *${order.productName}*\n🧾 Pesanan : ${order.id}${order.free ? '' : `\n💳 Total : ${rp(order.total)}`}` +
                        `${note ? `\n\n${note}` : ''}${files.length ? `\n\n📎 Mengirim ${files.length} file...` : ''}`
                );
                order = shopOrder.patchOrder(id, { headerSent: true });
            }

            for (let i = order.filesSent || 0; i < files.length; i++) {
                const f = files[i];
                await zack.sendMessage(
                    jid,
                    { document: { url: f.abs }, fileName: path.basename(f.abs), mimetype: shop.mimeOf(f.abs), caption: i === 0 ? order.productName : undefined },
                    { quoted: null }
                );
                order = shopOrder.patchOrder(id, { filesSent: i + 1 });
            }
        } catch (e) {
            const tries = (order.deliveryTries || 0) + 1;
            shopOrder.patchOrder(id, { deliveryTries: tries, deliveryError: clip(e.message, 200), lastTryAt: Date.now() });
            console.log(chalk.red(`[TOKO] pengiriman ${id} gagal (percobaan ${tries}): ${e.message}`));
            if (notifyBuyer && tries === 1) {
                await send(zack, jid, `⚠️ Pembayaran sudah kami terima, tapi produk belum bisa terkirim otomatis.\n\nOwner sudah diberi tahu dan bot akan mencoba lagi. Kamu juga bisa cek dengan *${prefix}buy cek*. Jangan bayar lagi ya.`).catch(() => {});
            }
            if (tries === 1 || tries === shopOrder.MAX_DELIVERY_TRIES) {
                await notifyOwners(
                    zack,
                    `⚠️ *Pengiriman produk gagal*\n\nPesanan ${id}\nProduk: ${order.productName}\nPembeli: ${buyerLabel(order)}\nTotal: ${rp(order.total)} (SUDAH DIBAYAR)\nAlasan: ${clip(e.message, 200)}\n\nPerbaiki file produknya${tries >= shopOrder.MAX_DELIVERY_TRIES ? ', lalu minta pembeli mengetik .buy cek (pengiriman otomatis sudah berhenti)' : ' (bot mencoba lagi otomatis)'}.`
                );
            }
            return { ok: false, error: e.message };
        }

        if (!order.free && !order.receiptSent) {
            try {
                const image = renderShopReceipt(order, { buyerName: order.buyerName, storeName: getVar('botname') });
                await zack.sendMessage(jid, { image, caption: `🧾 Struk pembayaran ${order.id}` }, { quoted: null });
            } catch (e) {
                console.log('[TOKO] gagal mengirim struk:', e.message);
            }
        }

        const done = shopOrder.markDelivered(id);
        console.log(chalk.green(`[TOKO] pesanan ${id} terkirim (${order.productName})`));
        await notifyOwners(
            zack,
            `💰 *Penjualan baru*\n\nProduk: ${order.productName}\nPembeli: ${buyerLabel(order)}\nTotal: ${order.free ? 'Gratis' : rp(order.total)}\nPesanan: ${order.id}`
        );
        return { ok: true, order: done };
    } finally {
        shopOrder.release(id);
    }
}

async function settle(zack, id, { force = false, notifyBuyer = false } = {}) {
    const r = await shopOrder.checkOrder(id, { force });
    if (r.state !== 'paid') return r;
    const d = await deliver(zack, id, { notifyBuyer });
    if (d.ok) return { state: 'delivered', order: d.order || r.order, fresh: !!r.fresh && !d.already, delivered: true };
    return { state: 'paid', order: shopOrder.getOrder(id) || r.order, delivered: false, busy: !!d.busy, error: d.error };
}

function stateText(state, prefix, extra = {}) {
    if (extra.error) return `Pembayaran sudah diterima, tapi produk belum terkirim (${clip(extra.error, 100)}). Owner sudah diberi tahu, coba lagi nanti dengan *${prefix}buy cek*.`;
    return (
        {
            pending: 'Pembayaran belum terdeteksi. Kalau sudah membayar, tunggu beberapa detik lalu coba lagi. Produk dikirim otomatis begitu terdeteksi.',
            paid: 'Pembayaran sudah diterima, produk sedang dikirim. Mohon tunggu sebentar.',
            expired: `Tagihan kedaluwarsa. Pesan lagi dengan *${prefix}buy <produk>*.`,
            canceled: 'Tagihan dibatalkan.',
            rejected: 'Pembayaran tidak cocok dengan pesanan, jadi tidak diproses. Hubungi owner kalau kamu sudah membayar.',
            error: 'Belum bisa mengecek ke penyedia pembayaran. Coba lagi sebentar.',
        }[state] || 'Status pesanan tidak diketahui.'
    );
}

let sock = null;
let timer = null;
let polling = false;
const lastPoll = new Map();

async function tick() {
    if (polling || !sock) return;
    polling = true;
    try {
        const prefix = getVar('prefix');
        const pending = shopOrder.pendingOrders().sort((a, b) => (lastPoll.get(a.id) || 0) - (lastPoll.get(b.id) || 0)).slice(0, 10);
        for (const order of pending) {
            lastPoll.set(order.id, Date.now());
            const r = await settle(sock, order.id, { notifyBuyer: true });
            if (r.state !== 'pending') lastPoll.delete(order.id);
            if (['expired', 'canceled'].includes(r.state)) {
                await send(sock, order.jid, `Pembayaran ${order.id} ${r.state === 'expired' ? 'kedaluwarsa' : 'dibatalkan'}. Ketik *${prefix}buy ${order.productId}* kalau masih mau beli.`).catch(() => {});
            } else if (r.state === 'rejected') {
                await send(sock, order.jid, `Pembayaran ${order.id} tidak cocok dengan pesanan, jadi tidak diproses. Hubungi owner bila kamu sudah membayar.`).catch(() => {});
            }
        }
        for (const order of shopOrder.undelivered().slice(0, 5)) await deliver(sock, order.id, { notifyBuyer: true });
    } catch (e) {
        console.log(chalk.red('[TOKO] poller error:'), e.message);
    } finally {
        polling = false;
    }
}

function start(zack) {
    sock = zack;
    if (timer) return;
    timer = setInterval(tick, POLL_MS);
    timer.unref?.();
    tick();
}

function stop() {
    clearInterval(timer);
    timer = null;
    sock = null;
}

module.exports = {
    fmtDate,
    loadQr,
    loadPreview,
    productText,
    sendCatalog,
    sendDetail,
    sendInvoice,
    notifyOwners,
    deliver,
    settle,
    stateText,
    tick,
    start,
    stop,
};
