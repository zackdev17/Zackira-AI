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

const path = require('path');
const shop = require('../lib/shop.js');
const shopOrder = require('../lib/shopOrder.js');
const upload = require('../lib/shopUpload.js');

const rp = shop.rp;
const say = (zack, jid, text) => zack.sendMessage(jid, { text }, { quoted: null });

const base = { category: 'owner', ownerOnly: true, mainOnly: true };

function locate(q) {
    const key = String(q || '').trim();
    if (!key) return null;
    const byId = shop.get(key);
    if (byId) return byId;
    const all = shop.list({ all: true });
    const lower = key.toLowerCase();
    const hits = all.filter((p) => p.name.toLowerCase().includes(lower));
    return hits.length === 1 ? hits[0] : null;
}

const notFound = (zack, jid, prefix, q) => say(zack, jid, `Produk "${q || ''}" tidak ditemukan. Lihat ID produk dengan *${prefix}listproduk*.`);

function stateLine(p) {
    const st = shop.status(p);
    if (st.buyable) return '✅ Tampil di katalog & siap dijual';
    if (st.soldOut && st.visible) return '📦 Stok habis';
    return `⚠️ Belum tampil di katalog: ${st.problems.join('; ')}`;
}

function priceCheck(price) {
    if (price === null) return 'Harga tidak valid. Contoh: 25000, 25k, 1,5jt, atau gratis.';
    if (price > 0 && price < shop.minPrice()) return `Harga minimum ${rp(shop.minPrice())} (atau 0 untuk gratis). Ubah batasnya lewat SHOP_MIN_PRICE.`;
    return null;
}

const addproduk = {
    ...base,
    name: 'addproduk',
    aliases: ['tambahproduk', 'upproduk'],
    usage: 'addproduk Nama | Harga | Kategori | Deskripsi',
    description: 'Tambah produk (kirim file bersama command, atau reply file)',
    async execute({ zack, z, jid, raw, prefix }) {
        const parts = String(raw || '').split('|');
        const name = shop.clean(parts[0], shop.LIMITS.nama);
        const priceRaw = (parts[1] || '').trim();
        if (!name || !priceRaw) {
            return say(
                zack,
                jid,
                `*Tambah produk*\n\nKirim file produk (zip, pdf, apk, dll) dengan caption, atau reply file yang sudah dikirim:\n\n*${prefix}addproduk Nama | Harga | Kategori | Deskripsi*\n\nContoh:\n${prefix}addproduk Script Bot WA | 25000 | Script | Bot WhatsApp siap pakai\n\nHarga boleh 25000, 25k, 1,5jt, atau gratis. Kategori dan deskripsi boleh dikosongkan.\nTanpa file, produk dibuat dulu dan filenya dikirim belakangan lewat *${prefix}setfile <id>*.`
            );
        }
        if (name.length < 2) return say(zack, jid, 'Nama produk minimal 2 karakter.');
        const price = shop.parsePrice(priceRaw);
        const bad = priceCheck(price);
        if (bad) return say(zack, jid, bad);

        let saved = null;
        const media = upload.findMedia(zack, z);
        if (media) {
            try {
                saved = await upload.saveMedia(media, { fallbackStem: shop.slug(name) });
            } catch (e) {
                return say(zack, jid, `❌ ${e.message}`);
            }
        }

        let product;
        try {
            product = shop.create({
                name,
                price,
                category: parts[2] || '',
                description: parts.slice(3).join('|'),
                files: saved ? [saved.name] : [],
            });
        } catch (e) {
            return say(zack, jid, `❌ Gagal menyimpan produk: ${e.message}`);
        }

        await say(
            zack,
            jid,
            `✅ *Produk ditambahkan*\n\n🆔 ID : ${product.id}\n🏷️ Nama : ${product.name}\n💰 Harga : ${rp(product.price)}\n📁 Kategori : ${product.category}\n` +
                `📎 File : ${saved ? `${saved.name} (${upload.mb(saved.size)})` : 'belum ada'}\n\n${stateLine(product)}\n\n` +
                `Atur lagi:\n• ${prefix}setharga ${product.id} <harga>\n• ${prefix}editproduk ${product.id} deskripsi <teks>\n• ${prefix}setgambar ${product.id} (kirim/reply gambar preview)\n• ${prefix}delproduk ${product.id}`
        );
    },
};

const setfile = {
    ...base,
    name: 'setfile',
    usage: 'setfile <id> [tambah]',
    description: 'Ganti (atau tambah) file produk dari file yang dikirim/di-reply',
    async execute({ zack, z, jid, args, prefix }) {
        const p = locate(args[0]);
        if (!args[0]) return say(zack, jid, `Format: kirim file dengan caption *${prefix}setfile <id>* (atau reply file).\nTambah file ke produk yang sudah punya: *${prefix}setfile <id> tambah*`);
        if (!p) return notFound(zack, jid, prefix, args[0]);
        const media = upload.findMedia(zack, z);
        if (!media) return say(zack, jid, 'Kirim file bersama command ini, atau reply ke file yang sudah dikirim.');

        let saved;
        try {
            saved = await upload.saveMedia(media, { fallbackStem: p.id });
        } catch (e) {
            return say(zack, jid, `❌ ${e.message}`);
        }
        const add = (args[1] || '').toLowerCase() === 'tambah';
        const next = shop.update(p.id, { file: add ? [...p.files, saved.name] : [saved.name] });
        await say(zack, jid, `✅ File *${next.name}* ${add ? 'ditambah' : 'diganti'}: ${saved.name} (${upload.mb(saved.size)})\nTotal file: ${next.files.length}\n\n${stateLine(next)}`);
    },
};

const setgambar = {
    ...base,
    name: 'setgambar',
    aliases: ['setpreview'],
    usage: 'setgambar <id> [hapus]',
    description: 'Atur gambar preview produk dari gambar yang dikirim/di-reply',
    async execute({ zack, z, jid, args, prefix }) {
        const p = locate(args[0]);
        if (!args[0]) return say(zack, jid, `Format: kirim gambar dengan caption *${prefix}setgambar <id>* (atau reply gambar).\nHapus preview: *${prefix}setgambar <id> hapus*`);
        if (!p) return notFound(zack, jid, prefix, args[0]);
        if ((args[1] || '').toLowerCase() === 'hapus') {
            shop.update(p.id, { gambar: '' });
            return say(zack, jid, `✅ Preview *${p.name}* dihapus.`);
        }
        const media = upload.findMedia(zack, z);
        if (!media || !upload.isImage(media)) return say(zack, jid, 'Kirim atau reply sebuah *gambar* bersama command ini.');
        let saved;
        try {
            const ext = path.extname(upload.safeName(media.fileName, media, 'x'));
            saved = await upload.saveMedia(media, { preferredName: `${p.id}-preview${ext}` });
        } catch (e) {
            return say(zack, jid, `❌ ${e.message}`);
        }
        shop.update(p.id, { gambar: saved.name });
        await say(zack, jid, `✅ Preview *${p.name}* diatur: ${saved.name}`);
    },
};

const FIELD = {
    nama: 'nama', name: 'nama',
    harga: 'harga', price: 'harga',
    kategori: 'kategori', category: 'kategori',
    deskripsi: 'deskripsi', desc: 'deskripsi', description: 'deskripsi',
    stok: 'stok', stock: 'stok',
    aktif: 'aktif', active: 'aktif', status: 'aktif',
    tag: 'tag', tags: 'tag',
    catatan: 'catatan', note: 'catatan',
    gambar: 'gambar', image: 'gambar',
    file: 'file',
};

const isClear = (v) => /^(-|kosong|hapus|none)$/i.test(String(v).trim());

function parseField(field, text) {
    const t = String(text).trim();
    if (!t) return { error: 'Nilainya kosong.' };
    switch (field) {
        case 'nama':
            return t.length >= 2 ? { value: shop.clean(t, shop.LIMITS.nama) } : { error: 'Nama minimal 2 karakter.' };
        case 'harga': {
            const price = shop.parsePrice(t);
            const bad = priceCheck(price);
            return bad ? { error: bad } : { value: price };
        }
        case 'kategori':
            return { value: shop.clean(t, shop.LIMITS.kategori) || shop.DEFAULT_CATEGORY };
        case 'deskripsi':
        case 'catatan':
            return { value: isClear(t) ? '' : t };
        case 'stok': {
            const v = shop.parseStock(t);
            return Number.isNaN(v) ? { error: 'Stok harus angka bulat, atau - untuk tak terbatas.' } : { value: v };
        }
        case 'aktif': {
            const v = shop.parseBool(t, null);
            return v === null ? { error: 'Nilai aktif: on atau off.' } : { value: v };
        }
        case 'tag':
            return { value: isClear(t) ? [] : shop.parseList(t, shop.LIMITS.tag, shop.LIMITS.tagLen) };
        case 'gambar': {
            if (isClear(t)) return { value: '' };
            if (/^https:\/\//i.test(t)) return { value: t };
            const f = shop.fileState(t);
            return f.ok ? { value: t } : { error: `Gambar harus link https atau nama file di folder fileproduk/ (${f.reason}).` };
        }
        case 'file': {
            if (isClear(t)) return { value: [] };
            const names = t.split(',').map((x) => x.trim()).filter(Boolean);
            const bad = names.map(shop.fileState).find((f) => !f.ok);
            return bad ? { error: `File "${bad.name}": ${bad.reason}.` } : { value: names };
        }
        default:
            return { error: 'Field tidak dikenal.' };
    }
}

function show(field, v) {
    if (field === 'harga') return rp(v);
    if (field === 'aktif') return v ? 'aktif' : 'nonaktif';
    if (field === 'stok') return v === null ? 'tak terbatas' : String(v);
    if (Array.isArray(v)) return v.length ? v.join(', ') : '(kosong)';
    return v === '' || v === undefined ? '(kosong)' : String(v).slice(0, 80);
}

const KEY = { nama: 'name', harga: 'price', kategori: 'category', deskripsi: 'description', stok: 'stock', aktif: 'active', tag: 'tags', catatan: 'note', gambar: 'image', file: 'files' };

async function applyEdit(zack, jid, prefix, q, fieldRaw, text) {
    const p = locate(q);
    if (!p) return notFound(zack, jid, prefix, q);
    const field = FIELD[String(fieldRaw || '').toLowerCase()];
    if (!field) return say(zack, jid, `Field "${fieldRaw}" tidak dikenal. Pilihan: nama, harga, kategori, deskripsi, stok, aktif, tag, catatan, gambar, file.`);
    const parsed = parseField(field, text);
    if (parsed.error) return say(zack, jid, `❌ ${parsed.error}`);
    let next;
    try {
        next = shop.update(p.id, { [field]: parsed.value });
    } catch (e) {
        return say(zack, jid, `❌ ${e.message}`);
    }
    await say(zack, jid, `✅ *${next.name}*\n${field}: ${show(field, p[KEY[field]])} → ${show(field, next[KEY[field]])}\n\n${stateLine(next)}`);
}

const setharga = {
    ...base,
    name: 'setharga',
    aliases: ['editharga'],
    usage: 'setharga <id> <harga>',
    description: 'Ubah harga produk',
    async execute({ zack, jid, args, prefix }) {
        if (args.length < 2) return say(zack, jid, `Format: *${prefix}setharga <id> <harga>*\nContoh: *${prefix}setharga script-bot 30000* (boleh 30k, 1,5jt, gratis)`);
        return applyEdit(zack, jid, prefix, args[0], 'harga', args.slice(1).join(' '));
    },
};

const editproduk = {
    ...base,
    name: 'editproduk',
    aliases: ['setproduk'],
    usage: 'editproduk <id> <field> <nilai>',
    description: 'Ubah detail produk (nama, kategori, deskripsi, stok, aktif, tag, catatan, ...)',
    async execute({ zack, jid, args, raw, prefix }) {
        if (args.length < 3) {
            return say(
                zack,
                jid,
                `*Edit produk*\n\n*${prefix}editproduk <id> <field> <nilai>*\n\nField:\n• nama, harga, kategori\n• deskripsi (- untuk kosongkan)\n• stok (angka, atau - tak terbatas)\n• aktif (on/off)\n• tag (pisah koma)\n• catatan (pesan tambahan saat produk dikirim)\n• gambar (link https atau nama file di fileproduk/)\n• file (nama file di fileproduk/, pisah koma)\n\nContoh:\n${prefix}editproduk script-bot stok 10\n${prefix}editproduk script-bot aktif off`
            );
        }
        const value = String(raw || '').replace(/^\s*\S+\s+\S+\s*/, '');
        return applyEdit(zack, jid, prefix, args[0], args[1], value);
    },
};

const delproduk = {
    ...base,
    name: 'delproduk',
    aliases: ['hapusproduk'],
    usage: 'delproduk <id>',
    description: 'Hapus produk dari katalog (file di folder fileproduk/ tidak dihapus)',
    async execute({ zack, jid, args, prefix }) {
        if (!args[0]) return say(zack, jid, `Format: *${prefix}delproduk <id>*`);
        const p = locate(args[0]);
        if (!p) return notFound(zack, jid, prefix, args[0]);
        const open = shopOrder.pendingOrders().filter((o) => o.productId === p.id).length;
        shop.remove(p.id);
        await say(
            zack,
            jid,
            `🗑️ Produk *${p.name}* dihapus dari katalog.\nFile di folder fileproduk/ tetap ada. Salinan JSON-nya ada di dataproduk/.trash kalau mau dipulihkan.${open ? `\n\n⚠️ Ada ${open} tagihan aktif untuk produk ini. Kalau dibayar, produk tetap dikirim dari data pesanan.` : ''}`
        );
    },
};

function chunk(lines, max = 3500) {
    const out = [];
    let cur = '';
    for (const l of lines) {
        if (cur && cur.length + l.length + 1 > max) {
            out.push(cur);
            cur = '';
        }
        cur += `${cur ? '\n' : ''}${l}`;
    }
    if (cur) out.push(cur);
    return out;
}

const listproduk = {
    ...base,
    name: 'listproduk',
    aliases: ['produkadmin'],
    usage: 'listproduk',
    description: 'Daftar semua produk beserta statusnya (termasuk yang belum tampil)',
    async execute({ zack, jid, prefix }) {
        const all = shop.list({ all: true });
        const problems = shop.problems();
        if (!all.length && !problems.length) {
            return say(zack, jid, `Belum ada produk. Tambah dengan *${prefix}addproduk* (kirim file + caption), atau taruh file JSON di folder dataproduk/.`);
        }
        const lines = [`📦 *Produk (${all.length})*  — folder: ${shop.jsonDir()}`, ''];
        for (const p of all) {
            const st = shop.status(p);
            const icon = st.buyable ? '✅' : st.soldOut && st.visible ? '📦' : '⚠️';
            lines.push(`${icon} *${p.name}*`);
            lines.push(`   ID: ${p.id} • ${rp(p.price)} • ${p.category} • stok ${p.stock === null ? '∞' : p.stock}`);
            if (!st.buyable && st.problems.length) lines.push(`   ${st.problems.join('; ')}`);
        }
        if (problems.length) {
            lines.push('', '❗ *File JSON bermasalah:*');
            for (const pr of problems) lines.push(`• ${pr.file}: ${pr.error}`);
        }
        for (const part of chunk(lines)) await say(zack, jid, part);
    },
};

const penjualan = {
    ...base,
    name: 'penjualan',
    aliases: ['sales', 'laporantoko'],
    usage: 'penjualan',
    description: 'Ringkasan penjualan toko',
    async execute({ zack, jid }) {
        const s = shopOrder.stats();
        const top = s.top.length ? s.top.map((t, i) => `${i + 1}. ${t.name} — ${t.count}x (${rp(t.revenue)})`).join('\n') : '-';
        await say(
            zack,
            jid,
            `📊 *Penjualan Toko*\n\n• Terjual : ${s.sold} pesanan\n• Pendapatan : ${rp(s.revenue)}\n• 24 jam : ${rp(s.revenue24h)}\n• 7 hari : ${rp(s.revenue7d)}\n• Menunggu bayar : ${s.pending}\n• Dibayar, belum terkirim : ${s.waitingDelivery}\n\n*Terlaris*\n${top}\n\n_Pendapatan = harga produk, tanpa biaya layanan gateway._`
        );
    },
};

module.exports = [addproduk, setfile, setgambar, setharga, editproduk, delproduk, listproduk, penjualan];
