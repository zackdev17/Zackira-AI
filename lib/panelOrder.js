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

const crypto = require('crypto');
const store = require('./rentalStore.js');

const FALLBACK_LIFETIME = 30 * 60000;
const CREATE_GAP = 20000;
const CHECK_GAP = 3000;

let payClient = null;
let ptero = null;
const processing = new Set();
const lastCreate = new Map();
const lastCheck = new Map();

const pay = () => payClient || require('./syahpay.js');
const panel = () => ptero || require('./pterodactyl.js');
const setPayClient = (c) => (payClient = c);
const setPteroClient = (c) => (ptero = c);

const pricePerGb = () => Math.max(1, parseInt(process.env.PANEL_PRICE_PER_GB, 10) || 2000);
const priceOf = (gb) => gb * pricePerGb();
const rp = (n) => `Rp ${Number(n || 0).toLocaleString('id-ID')}`;

function ramOptions() {
    return Array.from({ length: 9 }, (_, i) => i + 1).map((gb) => ({ gb, price: priceOf(gb) }));
}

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

function randomPassword() {
    return crypto.randomBytes(8).toString('base64').replace(/[^a-zA-Z0-9]/g, '').slice(0, 10) + 'Aa1!';
}

function getOrder(id) {
    const o = store.panels()[id];
    return o ? { ...o } : null;
}

function pendingOrders() {
    return Object.values(store.panels())
        .filter((o) => o.status === 'pending')
        .map((o) => ({ ...o }));
}

function pendingFor(jid) {
    return pendingOrders()
        .filter((o) => o.jid === jid)
        .sort((a, b) => b.createdAt - a.createdAt)[0] || null;
}

function lastFor(jid) {
    return (
        Object.values(store.panels())
            .filter((o) => o.jid === jid)
            .sort((a, b) => b.createdAt - a.createdAt)[0] || null
    );
}

function setOrder(order) {
    store.putPanel(order);
    return order;
}

async function createOrder({ jid, username, phone, ram, buyerName }) {
    if (!(ram >= 1 && ram <= 9)) return { ok: false, reason: 'ram' };
    const client = pay();
    if (!client.ready()) return { ok: false, reason: 'not_configured' };
    if (!panel().ready()) return { ok: false, reason: 'panel_not_configured' };

    const now = Date.now();
    const old = pendingFor(jid);
    if (old && old.ram === ram && old.username === username && old.expiresAt > now + 30000) {
        return { ok: true, order: old, reused: true };
    }

    const gap = CREATE_GAP - (now - (lastCreate.get(jid) || 0));
    if (gap > 0) return { ok: false, reason: 'slow', waitSec: Math.ceil(gap / 1000) };
    lastCreate.set(jid, now);

    if (old) {
        await client.cancelInvoice(old.id).catch(() => false);
        setOrder({ ...old, status: 'canceled' });
    }

    let inv;
    try {
        inv = await client.createInvoice(priceOf(ram));
    } catch (e) {
        lastCreate.delete(jid);
        return { ok: false, reason: 'gateway', message: e.message };
    }
    const order = setOrder({
        id: inv.invoiceId,
        jid,
        username,
        phone,
        buyerName: String(buyerName || '').slice(0, 40),
        ram,
        amount: priceOf(ram),
        fee: inv.fee,
        total: inv.total,
        qrImage: inv.qrImage,
        payUrl: inv.payUrl,
        status: 'pending',
        createdAt: now,
        expiresAt: inv.expiresAt || now + FALLBACK_LIFETIME,
    });
    return { ok: true, order, reused: false };
}

async function createFree({ jid, username, phone, ram, buyerName }) {
    if (!(ram >= 1 && ram <= 9)) return { ok: false, reason: 'ram' };
    if (!panel().ready()) return { ok: false, reason: 'panel_not_configured' };

    const now = Date.now();
    const gap = CREATE_GAP - (now - (lastCreate.get(jid) || 0));
    if (gap > 0) return { ok: false, reason: 'slow', waitSec: Math.ceil(gap / 1000) };
    lastCreate.set(jid, now);

    const paid = setOrder({
        id: `FREE-${crypto.randomBytes(5).toString('hex').toUpperCase()}`,
        jid,
        username,
        phone,
        buyerName: String(buyerName || '').slice(0, 40),
        ram,
        amount: 0,
        fee: 0,
        total: 0,
        free: true,
        status: 'paid',
        createdAt: now,
        paidAt: now,
        expiresAt: now,
    });
    const res = await provision(paid);
    if (!res.ok) {
        lastCreate.delete(jid);
        return { ok: true, order: paid, provisionError: res.message };
    }
    const done = setOrder({ ...paid, status: 'provisioned', credentials: res.credentials, provisionedAt: Date.now() });
    return { ok: true, order: done, credentials: res.credentials };
}

function amountsMatch(order, st) {
    if (st.invoiceId && st.invoiceId !== order.id) return false;
    if (st.amount !== undefined && st.amount !== order.amount && st.amount !== order.total) return false;
    if (st.total !== undefined && st.total !== order.total && st.total !== order.amount) return false;
    return true;
}

async function provision(order) {
    const p = panel();
    try {
        const password = randomPassword();
        const email = `${order.username}@pelanggan.local`;
        let user = await p.findUserByUsername(order.username);
        if (user) user = await p.setUserPassword(user, password);
        else user = await p.createUser({ username: order.username, email, password, firstName: order.username, lastName: 'Pelanggan' });

        const cfg = p.config();
        const egg = await p.eggInfo(cfg.nestId, cfg.eggId);
        egg.environment = p.envDefaults(egg.variables, {});
        const alloc = await p.findAllocation(cfg.nodeId);
        const diskMb = parseInt(process.env.PANEL_DISK_MB, 10) || 0;
        const cpuPercent = parseInt(process.env.PANEL_CPU_PERCENT, 10) || 0;
        const server = await p.createServer({
            name: `${order.username}-${order.ram}gb`,
            userId: user.id,
            ram: order.ram,
            disk: diskMb,
            cpu: cpuPercent,
            allocationId: alloc.id,
            egg,
        });
        return {
            ok: true,
            credentials: {
                panelUrl: p.config().url,
                username: user.username,
                password,
                serverName: server.name,
                host: `${alloc.ip}:${alloc.port}`,
            },
        };
    } catch (e) {
        if (e && e.name === 'PteroError') return { ok: false, message: e.message };
        console.log('[PANEL] provisioning gagal tak terduga:', e && e.stack ? e.stack : e);
        return { ok: false, message: 'terjadi kesalahan tak terduga, lihat log server' };
    }
}

function readiness(free) {
    const p = panel();
    if (!p.ready()) return { ok: false, reason: 'panel_not_configured', problems: typeof p.problems === 'function' ? p.problems() : [] };
    if (!free && !pay().ready()) return { ok: false, reason: 'not_configured', problems: [] };
    return { ok: true };
}

async function checkOrder(id, { force = false } = {}) {
    const order = getOrder(id);
    if (!order) return { state: 'error', order: null };
    if (order.status === 'provisioned') return { state: 'provisioned', order, already: true };
    if (order.status === 'paid') {
        const res = await provision(order);
        if (res.ok) {
            const done = setOrder({ ...order, status: 'provisioned', credentials: res.credentials, provisionedAt: Date.now() });
            return { state: 'provisioned', order: done, credentials: res.credentials };
        }
        return { state: 'paid', order, provisionError: res.message };
    }
    if (order.status !== 'pending') return { state: order.status, order };
    if (processing.has(id)) return { state: 'pending', order };

    const now = Date.now();
    if (!force && now - (lastCheck.get(id) || 0) < CHECK_GAP) return { state: 'pending', order };
    lastCheck.set(id, now);

    processing.add(id);
    try {
        const client = pay();
        let st;
        try {
            st = await client.getInvoiceStatus(id);
        } catch (e) {
            if (Date.now() > order.expiresAt + 5 * 60000) {
                setOrder({ ...order, status: 'expired' });
                return { state: 'expired', order: { ...order, status: 'expired' } };
            }
            return { state: 'error', order, message: e.message };
        }

        const fresh = getOrder(id);
        if (!fresh || fresh.status !== 'pending') return { state: fresh ? fresh.status : 'error', order: fresh };

        if (st.status === 'paid') {
            if (!amountsMatch(fresh, st)) {
                setOrder({ ...fresh, status: 'rejected' });
                return { state: 'rejected', order: { ...fresh, status: 'rejected' } };
            }
            const paid = setOrder({ ...fresh, status: 'paid', paidAt: Date.now() });
            const res = await provision(paid);
            if (res.ok) {
                const done = setOrder({ ...paid, status: 'provisioned', credentials: res.credentials, provisionedAt: Date.now() });
                return { state: 'provisioned', order: done, credentials: res.credentials };
            }
            return { state: 'paid', order: paid, provisionError: res.message };
        }
        if (st.status === 'canceled' || st.status === 'expired') {
            setOrder({ ...fresh, status: st.status });
            return { state: st.status, order: { ...fresh, status: st.status } };
        }
        if (Date.now() > fresh.expiresAt) {
            setOrder({ ...fresh, status: 'expired' });
            await client.cancelInvoice(id).catch(() => false);
            return { state: 'expired', order: { ...fresh, status: 'expired' } };
        }
        return { state: 'pending', order: fresh };
    } finally {
        processing.delete(id);
    }
}

async function cancelPending(jid) {
    const order = pendingFor(jid);
    if (!order) return null;
    await pay().cancelInvoice(order.id).catch(() => false);
    const latest = getOrder(order.id);
    if (latest && latest.status === 'pending') setOrder({ ...latest, status: 'canceled' });
    return order;
}

function resetThrottle() {
    lastCreate.clear();
    lastCheck.clear();
}

module.exports = {
    ramOptions,
    priceOf,
    pricePerGb,
    rp,
    fmtDate,
    getOrder,
    pendingFor,
    lastFor,
    createOrder,
    createFree,
    readiness,
    checkOrder,
    cancelPending,
    setPayClient,
    setPteroClient,
    resetThrottle,
};
