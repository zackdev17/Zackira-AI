/*
 * ZACKIRA AI - WhatsApp bot with AI, made by ZACK
 * (c) 2026 ZACK. Free and open source.
 *
 * Don't sell this script or re-upload it without my permission.
 * If you modify or share it, keep this header and credit me as the original author.
 * Please don't remove or change the watermark.
 */

/*
 * Edit gambar dengan AI (img2img): kirim gambar + instruksi, dapat gambar baru.
 * Alurnya sama dengan skrip img2img.js: upload -> buat job -> polling -> unduh hasil.
 *
 * Catatan: ini memakai API web pihak ketiga yang tidak resmi (tanpa dokumentasi / jaminan),
 * jadi bisa berubah atau mati kapan saja. Alamatnya bisa diganti lewat env IMGEDIT_API,
 * IMGEDIT_ORIGIN, dan IMGEDIT_PRODUCT_ID tanpa mengubah kode.
 */

const pino = require('pino');
const { downloadMediaMessage, normalizeMessageContent } = require('@whiskeysockets/baileys');
const { fetchImage } = require('./linkSearch.js');

const silent = pino({ level: 'silent' });

const MAX_INPUT_BYTES = 8 * 1024 * 1024;
const POLL_INTERVAL_MS = 5000;
const POLL_TIMEOUT_MS = 180000;
const REQUEST_TIMEOUT_MS = 30000;
// Selain 'running' ada kemungkinan status antrean; hanya status gagal yang dianggap berhenti.
const FAILED_STATUS = /^(fail|failed|error|cancel|canceled|cancelled|timeout)$/i;

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/bmp': 'bmp', 'image/heic': 'heic', 'image/heif': 'heif' };

const cfg = () => ({
    api: process.env.IMGEDIT_API || 'https://api.longhair.ai',
    origin: process.env.IMGEDIT_ORIGIN || 'https://buzz-cut.ai',
    productId: process.env.IMGEDIT_PRODUCT_ID || '3',
});

const headers = () => {
    const c = cfg();
    return {
        accept: 'application/json',
        origin: c.origin,
        referer: `${c.origin}/`,
        'x-product-id': c.productId,
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',
    };
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function sniff(buf) {
    if (buf.length > 8 && buf[0] === 0xff && buf[1] === 0xd8) return 'image/jpeg';
    if (buf.length > 8 && buf.slice(1, 4).toString() === 'PNG') return 'image/png';
    if (buf.length > 12 && buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP') return 'image/webp';
    if (buf.length > 6 && buf.slice(0, 3).toString() === 'GIF') return 'image/gif';
    if (buf.length > 2 && buf.slice(0, 2).toString() === 'BM') return 'image/bmp';
    return null;
}

async function readBody(res) {
    const text = await res.text();
    try {
        return JSON.parse(text);
    } catch {
        return text;
    }
}

const short = (body) => String(typeof body === 'string' ? body : JSON.stringify(body)).slice(0, 160);

async function call(url, init, what) {
    let res;
    try {
        res = await fetch(url, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    } catch (e) {
        throw new Error(`${what}: server tidak bisa dihubungi (${e.name === 'TimeoutError' ? 'timeout' : e.message})`);
    }
    const body = await readBody(res);
    if (!res.ok || body?.code !== 200) throw new Error(`${what} gagal: HTTP ${res.status} ${short(body)}`);
    return body;
}

async function uploadImage(buf, mime) {
    const form = new FormData();
    form.append('image', new Blob([buf], { type: mime }), `image.${EXT[mime] || 'jpg'}`);
    const body = await call(`${cfg().api}/api/v2/image/upload`, { method: 'POST', headers: headers(), body: form }, 'upload');
    if (!body.data?.img_url) throw new Error('upload gagal: server tidak mengembalikan alamat gambar');
    return body.data.img_url;
}

async function createJob(imgUrl, prompt) {
    const body = await call(
        `${cfg().api}/api/v2/img-generate/create`,
        {
            method: 'POST',
            headers: { ...headers(), 'content-type': 'application/json' },
            body: JSON.stringify({ img_url: imgUrl, prompt, aspect_ratio: 'default' }),
        },
        'membuat job'
    );
    if (!body.data?.job_id) throw new Error('membuat job gagal: server tidak mengembalikan job_id');
    return body.data.job_id;
}

async function waitResult(jobId) {
    const deadline = Date.now() + POLL_TIMEOUT_MS;
    for (;;) {
        const body = await call(`${cfg().api}/api/v2/task/result?job_id=${encodeURIComponent(jobId)}`, { method: 'GET', headers: headers() }, 'cek hasil');
        const status = body.data?.status;
        if (status === 'success') {
            if (!body.data.task_result) throw new Error('hasil kosong dari server');
            return body.data.task_result;
        }
        if (FAILED_STATUS.test(String(status))) throw new Error(`proses edit gagal di server (status "${status}")`);
        if (Date.now() > deadline) throw new Error(`proses edit terlalu lama (> ${POLL_TIMEOUT_MS / 1000} detik)`);
        await sleep(POLL_INTERVAL_MS);
    }
}

/**
 * @param {Buffer} buffer gambar asli
 * @param {string} prompt instruksi edit (bahasa apa pun)
 * @returns {Promise<{buffer: Buffer, mime: string}>}
 */
async function editImage(buffer, prompt) {
    prompt = String(prompt || '').replace(/\s+/g, ' ').trim().slice(0, 500);
    if (prompt.length < 3) throw new Error('Instruksi edit kosong');
    if (!Buffer.isBuffer(buffer) || !buffer.length) throw new Error('Gambar kosong');
    if (buffer.length > MAX_INPUT_BYTES) throw new Error('Gambar terlalu besar (maks 8MB)');
    const mime = sniff(buffer);
    if (!mime) throw new Error('Format gambar tidak didukung (pakai JPG, PNG, atau WEBP)');

    const imgUrl = await uploadImage(buffer, mime);
    const jobId = await createJob(imgUrl, prompt);
    const resultUrl = await waitResult(jobId);
    // fetchImage sudah menolak alamat internal, membatasi ukuran, dan memastikan hasilnya gambar
    return fetchImage(resultUrl);
}

/**
 * Ambil gambar dari pesan: gambar yang dikirim bersama pesan, atau gambar yang di-reply.
 * Mengembalikan null kalau tidak ada gambar; melempar error kalau gagal diunduh.
 */
async function getMessageImage(zack, z) {
    const msg = normalizeMessageContent(z.message) || z.message || {};
    const own = msg.imageMessage;
    if (own) return downloadMediaMessage(z, 'buffer', {}, { logger: silent, reuploadRequest: zack.updateMediaMessage });

    const info = (msg.extendedTextMessage || msg.imageMessage || msg.videoMessage || msg.documentMessage || {}).contextInfo;
    const quoted = info?.quotedMessage ? normalizeMessageContent(info.quotedMessage) : null;
    const qImage = quoted?.imageMessage;
    if (qImage) {
        const quotedMsg = {
            key: { remoteJid: z.key.remoteJid, id: info.stanzaId, participant: info.participant, fromMe: false },
            message: { imageMessage: qImage },
        };
        return downloadMediaMessage(quotedMsg, 'buffer', {}, { logger: silent, reuploadRequest: zack.updateMediaMessage });
    }
    return null;
}

module.exports = { editImage, getMessageImage, sniff };
