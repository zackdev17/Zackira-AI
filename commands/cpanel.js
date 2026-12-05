/*
 * ZACKIRA AI - WhatsApp bot with AI, made by ZACK
 * (c) 2026 ZACK. Free and open source.
 *
 * Don't sell this script or re-upload it without my permission.
 * If you modify or share it, keep this header and credit me as the original author.
 * Please don't remove or change the watermark.
 */

const axios = require('axios');
const ui = require('../lib/interactive.js');
const panelOrder = require('../lib/panelOrder.js');
const { renderPanelReceipt } = require('../lib/receipt.js');
const { getOwnerNumbers, isOwner, resolveNumber } = require('../lib/owner.js');
const premium = require('../lib/premium.js');
const { current, getVar } = require('../lib/botContext.js');

const SUBS = new Set(['ram', 'cek', 'batal']);
const USERNAME_RE = /^[a-zA-Z][a-zA-Z0-9_]{2,19}$/;
const DRAFT_TTL = 10 * 60000;
const drafts = new Map();
const draftKey = (jid) => `${current().id}:${jid}`;

// Gratis: owner utama (di bot utama maupun sub bot) dan user premium aktif.
// Semua yang lain (termasuk owner sub bot) bayar QRIS.
async function whoIs(zack, sender) {
    const num = await resolveNumber(zack, sender);
    const mainOwners = (global.ownerNumbers || []).map((n) => String(n).replace(/[^0-9]/g, ''));
    const mainOwner = current().isMain ? await isOwner(zack, sender) : !!num && mainOwners.includes(num);
    const isPrem = !!num && premium.isPremium(num);
    return { free: mainOwner || isPrem, mainOwner };
}

// Pesan "belum siap". Rincian variabel .env hanya ditampilkan ke owner utama.
function notReadyText(r, mainOwner) {
    if (r.reason === 'panel_not_configured') {
        if (mainOwner && r.problems && r.problems.length) {
            return `❌ *Create panel belum siap.* Yang perlu dibenahi di .env:\n\n${r.problems.map((p) => `• ${p}`).join('\n')}\n\nSetelah diperbaiki, restart bot.`;
        }
        return 'Fitur create panel belum dikonfigurasi. Hubungi owner.';
    }
    return 'Pembayaran QRIS belum dikonfigurasi di server ini. Hubungi owner.';
}

const reply = (zack, jid, text) => zack.sendMessage(jid, { text }, { quoted: null });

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

async function sendRamList(zack, jid, prefix, draft, free) {
    const rows = panelOrder.ramOptions().map((o) => ({
        title: `${o.gb} GB RAM`,
        description: free ? 'Gratis' : panelOrder.rp(o.price),
        id: `${prefix}cpanel ram ${o.gb}`,
    }));
    const text =
        `*Buat Panel Hosting*\n\n` +
        `• Username : ${draft.username}\n` +
        `• Nomor    : ${draft.phone}\n\n` +
        (free
            ? `Akses owner/premium: panel *gratis* dan langsung dibuatkan tanpa pembayaran.\n\n`
            : `Harga ${panelOrder.rp(panelOrder.pricePerGb())} per GB RAM, bayar lewat QRIS. ` +
              `Panel langsung dibuatkan begitu pembayaran terkonfirmasi.\n\n`) +
        `Pilih ukuran RAM:`;
    try {
        await ui.sendList(zack, jid, {
            title: 'CREATE PANEL',
            text,
            footer: free ? 'Gratis, panel langsung dibuat' : 'Bayar QRIS, panel otomatis dibuat',
            buttonLabel: 'Pilih RAM',
            sections: [{ title: 'Ukuran RAM', rows }],
        });
    } catch (e) {
        console.log('cpanel ram list gagal, fallback teks:', e.message);
        const lines = panelOrder
            .ramOptions()
            .map((o) => `• ${prefix}cpanel ram ${o.gb}  → ${o.gb} GB (${free ? 'Gratis' : panelOrder.rp(o.price)})`);
        await reply(zack, jid, `*CREATE PANEL*\n${text}\n\n${lines.join('\n')}`);
    }
}

async function sendInvoice(zack, jid, prefix, order, reused) {
    const text =
        `🧾 *Tagihan Create Panel*${reused ? ' (tagihan yang masih aktif)' : ''}\n\n` +
        `• Username : ${order.username}\n` +
        `• RAM      : ${order.ram} GB\n` +
        `• Harga    : ${panelOrder.rp(order.amount)}\n` +
        `• Biaya layanan : ${panelOrder.rp(order.fee)}\n` +
        `• *Total bayar : ${panelOrder.rp(order.total)}*\n` +
        `• Bayar sebelum : ${panelOrder.fmtDate(order.expiresAt)}\n\n` +
        `Scan QRIS dengan e-wallet atau m-banking. Setelah dibayar, tekan Cek Pembayaran.`;
    const buttons = [
        { type: 'reply', label: 'Cek Pembayaran', id: `${prefix}cpanel cek` },
        { type: 'reply', label: 'Batalkan', id: `${prefix}cpanel batal` },
    ];
    if (order.payUrl) buttons.push({ type: 'url', label: 'Buka Halaman Bayar', url: order.payUrl });
    const qr = await loadQr(order.qrImage);
    try {
        await ui.sendButtons(zack, jid, { title: 'QRIS CREATE PANEL', text, footer: `ID ${order.id}`.slice(0, 60), imageUrl: qr, buttons });
    } catch (e) {
        console.log('tagihan panel (tombol) gagal, fallback:', e.message);
        const caption = `${text}\n\nCek: ${prefix}cpanel cek\nBatal: ${prefix}cpanel batal${order.payUrl ? `\nLink bayar: ${order.payUrl}` : ''}`;
        await zack.sendMessage(jid, qr && typeof qr !== 'string' ? { image: qr, caption } : { text: caption }, { quoted: null });
    }
}

async function sendCredentials(zack, jid, order, creds) {
    const text =
        `✅ *Panel Berhasil Dibuat!*\n\n` +
        `• Server   : ${creds.serverName}\n` +
        `• Login    : ${creds.panelUrl}\n` +
        `• Username : ${creds.username}\n` +
        `• Password : ${creds.password}\n` +
        `• Alamat   : ${creds.host}\n\n` +
        `Simpan baik-baik dan segera ganti password setelah login pertama.`;
    const buttons = [
        { type: 'url', label: 'Buka Panel', value: creds.panelUrl },
        { type: 'copy', label: 'Salin Username', value: creds.username },
        { type: 'copy', label: 'Salin Password', value: creds.password },
    ];
    try {
        await ui.sendButtons(zack, jid, { title: 'LOGIN PANEL', text, footer: `Server ${creds.serverName}`, buttons });
    } catch (e) {
        console.log('kredensial panel (tombol) gagal, fallback teks:', e.message);
        await reply(zack, jid, text);
    }
    if (order.free) return;
    try {
        const phone = getOwnerNumbers()[0];
        const image = renderPanelReceipt(order, { buyerName: order.buyerName, storeName: getVar('botname'), phone: phone ? `+${phone}` : undefined });
        await zack.sendMessage(jid, { image, caption: `🧾 Struk pembayaran ${order.id}` }, { quoted: null });
    } catch (e) {
        console.log('gagal membuat struk panel:', e.message);
    }
}

module.exports = {
    name: 'cpanel',
    category: 'owner',
    usage: 'cpanel username nomor',
    description: 'Buat panel hosting Pterodactyl (owner utama & premium gratis, lainnya bayar QRIS)',
    ownerOnly: false,
    premiumOnly: false,
    async execute({ zack, z, jid, isGroup, args, prefix }) {
        if (isGroup) {
            await reply(zack, jid, `Perintah *${prefix}cpanel* cuma bisa dipakai di chat pribadi ya 🙏 (ada data login di dalamnya)`);
            return;
        }

        const { free, mainOwner } = await whoIs(zack, z.sender);

        const first = (args[0] || '').toLowerCase();
        const sub = SUBS.has(first) ? first : '';

        if (sub === 'cek' || sub === 'batal') {
            if (sub === 'batal') {
                const o = await panelOrder.cancelPending(jid);
                return reply(zack, jid, o ? `Tagihan ${o.id} dibatalkan.` : 'Tidak ada tagihan yang menunggu pembayaran.');
            }
            const pending = panelOrder.lastFor(jid);
            if (!pending) return reply(zack, jid, 'Tidak ada tagihan yang menunggu pembayaran.');
            const result = await panelOrder.checkOrder(pending.id, { force: true });
            if (result.state === 'provisioned') {
                if (!result.already) await sendCredentials(zack, jid, result.order, result.credentials);
                else await reply(zack, jid, 'Panel untuk pesanan ini sudah pernah dibuat.');
                return;
            }
            if (result.provisionError) {
                return reply(zack, jid, `Pembayaran sudah diterima, tapi panel gagal dibuat otomatis (${result.provisionError}). Hubungi owner, lalu coba lagi dengan *${prefix}cpanel cek*.`);
            }
            const msg = {
                pending: 'Pembayaran belum terdeteksi. Kalau sudah membayar, tunggu beberapa detik lalu tekan Cek Pembayaran lagi.',
                expired: `Tagihan kedaluwarsa. Pesan lagi dengan *${prefix}cpanel*.`,
                canceled: 'Tagihan dibatalkan.',
                rejected: 'Pembayaran tidak cocok dengan pesanan, jadi tidak diproses. Hubungi owner.',
                error: 'Belum bisa mengecek ke penyedia pembayaran. Coba lagi sebentar.',
            }[result.state];
            return reply(zack, jid, msg || 'Status tidak diketahui.');
        }

        if (sub === 'ram') {
            const draft = drafts.get(draftKey(jid));
            if (!draft || Date.now() - draft.ts > DRAFT_TTL) {
                return reply(zack, jid, `Mulai lagi dengan *${prefix}cpanel <username> <nomor>*.`);
            }
            const gb = parseInt(args[1], 10);
            if (!Number.isInteger(gb) || gb < 1 || gb > 9) {
                return reply(zack, jid, 'Ukuran RAM tidak valid. Pilih 1 sampai 9 GB.');
            }
            if (free) {
                const res = await panelOrder.createFree({ jid, username: draft.username, phone: draft.phone, ram: gb, buyerName: z.pushName });
                if (!res.ok) {
                    const msg = {
                        ram: 'Ukuran RAM tidak valid.',
                        panel_not_configured: notReadyText({ reason: 'panel_not_configured', problems: panelOrder.readiness(true).problems }, mainOwner),
                        slow: `Tunggu ${res.waitSec} detik sebelum membuat panel lagi.`,
                    }[res.reason];
                    return reply(zack, jid, msg || 'Gagal membuat panel.');
                }
                drafts.delete(draftKey(jid));
                if (res.provisionError) {
                    return reply(zack, jid, `Panel gagal dibuat otomatis (${res.provisionError}). Cek konfigurasi panel, lalu coba lagi dengan *${prefix}cpanel cek*.`);
                }
                return sendCredentials(zack, jid, res.order, res.credentials);
            }
            const res = await panelOrder.createOrder({ jid, username: draft.username, phone: draft.phone, ram: gb, buyerName: z.pushName });
            if (!res.ok) {
                const msg = {
                    ram: 'Ukuran RAM tidak valid.',
                    not_configured: notReadyText({ reason: 'not_configured' }, mainOwner),
                    panel_not_configured: notReadyText({ reason: 'panel_not_configured', problems: panelOrder.readiness(false).problems }, mainOwner),
                    slow: `Tunggu ${res.waitSec} detik sebelum membuat tagihan lagi.`,
                    gateway: `Gagal membuat tagihan: ${res.message}`,
                }[res.reason];
                return reply(zack, jid, msg || 'Gagal membuat tagihan.');
            }
            drafts.delete(draftKey(jid));
            return sendInvoice(zack, jid, prefix, res.order, res.reused);
        }

        const username = String(args[0] || '').trim();
        const phone = String(args[1] || '').replace(/[^0-9]/g, '');
        if (!USERNAME_RE.test(username) || phone.length < 8) {
            return reply(
                zack,
                jid,
                `Format: *${prefix}cpanel <username> <nomor>*\n\n` +
                    `Contoh: *${prefix}cpanel budi88 628123456789*\n\n` +
                    `Username: huruf/angka/underscore, 3-20 karakter, diawali huruf.\nNomor: format internasional tanpa + atau spasi.`
            );
        }

        if (!free) {
            const pending = panelOrder.pendingFor(jid);
            if (pending) return sendInvoice(zack, jid, prefix, pending, true);
        }

        const ready = panelOrder.readiness(free);
        if (!ready.ok) return reply(zack, jid, notReadyText(ready, mainOwner));

        drafts.set(draftKey(jid), { username, phone, ts: Date.now() });
        return sendRamList(zack, jid, prefix, { username, phone }, free);
    },
};
