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
const shop = require('./shop.js');

const FALLBACK_LIFETIME = 30 * 60000;
const CREATE_GAP = 20000;
const CHECK_GAP = 3000;
const MAX_DELIVERY_TRIES = 5;
const RETRY_GAP = 60000;

let payClient = null;
const processing = new Set();
const delivering = new Set();
const lastCreate = new Map();
const lastCheck = new Map();

const pay = () => payClient || require('./syahpay.js');
const setPayClient = (c) => (payClient = c);

const all = () => store.shopOrders();
const setOrder = (order) => (store.putShopOrder(order), order);

function getOrder(id) {
    const o = all()[id];
    return o ? { ...o } : null;
}

const byNewest = (a, b) => b.createdAt - a.createdAt;
const mine = (jid) => Object.values(all()).filter((o) => o.jid === jid);

const pendingOrders = () => Object.values(all()).filter((o) => o.status === 'pending').map((o) => ({ ...o }));
const pendingFor = (jid) => mine(jid).filter((o) => o.status === 'pending').sort(byNewest)[0] || null;
const lastFor = (jid) => mine(jid).sort(byNewest)[0] || null;
const ordersFor = (jid, n = 5) => mine(jid).sort(byNewest).slice(0, n).map((o) => ({ ...o }));

const undelivered = () =>
    Object.values(all())
        .filter((o) => o.status === 'paid' && (o.deliveryTries || 0) < MAX_DELIVERY_TRIES && Date.now() - (o.lastTryAt || 0) >= RETRY_GAP)
        .map((o) => ({ ...o }));

function reserved(productId, exceptJid) {
    const now = Date.now();
    return Object.values(all()).filter((o) => o.status === 'pending' && o.productId === productId && o.jid !== exceptJid && o.expiresAt > now).length;
}

function available(product, jid) {
    if (product.stock === null) return null;
    return Math.max(0, product.stock - reserved(product.id, jid));
}

function checkSellable(product, jid) {
    const st = shop.status(product);
    if (!st.visible) return { ok: false, reason: 'unavailable', problems: st.problems };
    const left = available(product, jid);
    if (left !== null && left < 1) return { ok: false, reason: 'soldout' };
    return { ok: true };
}

function snapshot(product, extra) {
    return {
        productId: product.id,
        productName: product.name,
        category: product.category,
        amount: product.price,
        files: product.files,
        note: product.note,
        ...extra,
    };
}

function consumeStockOnce(order) {
    if (order.stockCounted) return order;
    try {
        shop.consumeStock(order.productId);
    } catch (e) {
        console.log('[TOKO] gagal mengurangi stok:', e.message);
    }
    return setOrder({ ...order, stockCounted: true });
}

async function createOrder({ jid, product, buyerName }) {
    if (!product || !(product.price > 0)) return { ok: false, reason: 'price' };
    const sell = checkSellable(product, jid);
    if (!sell.ok) return sell;
    const client = pay();
    if (!client.ready()) return { ok: false, reason: 'not_configured' };

    const now = Date.now();
    const old = pendingFor(jid);
    if (old && old.productId === product.id && old.amount === product.price && old.expiresAt > now + 30000) {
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
        inv = await client.createInvoice(product.price);
    } catch (e) {
        lastCreate.delete(jid);
        return { ok: false, reason: 'gateway', message: e.message };
    }
    const order = setOrder(
        snapshot(product, {
            id: inv.invoiceId,
            jid,
            buyerName: String(buyerName || '').slice(0, 40),
            fee: inv.fee,
            total: inv.total,
            qrImage: inv.qrImage,
            payUrl: inv.payUrl,
            status: 'pending',
            createdAt: now,
            expiresAt: inv.expiresAt || now + FALLBACK_LIFETIME,
        })
    );
    return { ok: true, order, reused: false };
}

async function createFree({ jid, product, buyerName }) {
    if (!product || product.price !== 0) return { ok: false, reason: 'price' };
    const sell = checkSellable(product, jid);
    if (!sell.ok) return sell;

    const now = Date.now();
    const gap = CREATE_GAP - (now - (lastCreate.get(jid) || 0));
    if (gap > 0) return { ok: false, reason: 'slow', waitSec: Math.ceil(gap / 1000) };
    lastCreate.set(jid, now);

    let order = setOrder(
        snapshot(product, {
            id: `FREE-${crypto.randomBytes(5).toString('hex').toUpperCase()}`,
            jid,
            buyerName: String(buyerName || '').slice(0, 40),
            fee: 0,
            total: 0,
            free: true,
            status: 'paid',
            createdAt: now,
            paidAt: now,
            expiresAt: now,
        })
    );
    order = consumeStockOnce(order);
    return { ok: true, order };
}

function amountsMatch(order, st) {
    if (st.invoiceId && st.invoiceId !== order.id) return false;
    if (st.amount !== undefined && st.amount !== order.amount && st.amount !== order.total) return false;
    if (st.total !== undefined && st.total !== order.total && st.total !== order.amount) return false;
    return true;
}

async function checkOrder(id, { force = false } = {}) {
    const order = getOrder(id);
    if (!order) return { state: 'error', order: null };
    if (order.status === 'delivered') return { state: 'delivered', order, already: true };
    if (order.status === 'paid') return { state: 'paid', order, fresh: false };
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
            const paid = consumeStockOnce(setOrder({ ...fresh, status: 'paid', paidAt: Date.now() }));
            return { state: 'paid', order: paid, fresh: true };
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

const claim = (id) => (delivering.has(id) ? false : (delivering.add(id), true));
const release = (id) => delivering.delete(id);

function patchOrder(id, patch) {
    const cur = getOrder(id);
    return cur ? setOrder({ ...cur, ...patch }) : null;
}

function markDelivered(id) {
    const cur = getOrder(id);
    if (!cur) return null;
    const { qrImage, payUrl, deliveryError, ...rest } = cur;
    return setOrder({ ...rest, status: 'delivered', deliveredAt: Date.now() });
}

async function cancelPending(jid) {
    const order = pendingFor(jid);
    if (!order) return null;
    await pay().cancelInvoice(order.id).catch(() => false);
    const latest = getOrder(order.id);
    if (latest && latest.status === 'pending') setOrder({ ...latest, status: 'canceled' });
    return order;
}

function stats() {
    const orders = Object.values(all());
    const sold = orders.filter((o) => o.status === 'paid' || o.status === 'delivered');
    const day = 86400000;
    const now = Date.now();
    const sum = (list) => list.filter((o) => !o.free).reduce((n, o) => n + (o.amount || 0), 0);
    const per = new Map();
    for (const o of sold) {
        const cur = per.get(o.productId) || { id: o.productId, name: o.productName, count: 0, revenue: 0 };
        cur.count += 1;
        cur.revenue += o.free ? 0 : o.amount || 0;
        per.set(o.productId, cur);
    }
    return {
        orders: orders.length,
        sold: sold.length,
        pending: orders.filter((o) => o.status === 'pending').length,
        waitingDelivery: orders.filter((o) => o.status === 'paid').length,
        revenue: sum(sold),
        revenue24h: sum(sold.filter((o) => now - (o.paidAt || 0) < day)),
        revenue7d: sum(sold.filter((o) => now - (o.paidAt || 0) < 7 * day)),
        top: [...per.values()].sort((a, b) => b.count - a.count || b.revenue - a.revenue).slice(0, 5),
    };
}

function resetThrottle() {
    lastCreate.clear();
    lastCheck.clear();
}

module.exports = {
    MAX_DELIVERY_TRIES,
    getOrder,
    pendingOrders,
    pendingFor,
    lastFor,
    ordersFor,
    undelivered,
    reserved,
    available,
    checkSellable,
    createOrder,
    createFree,
    checkOrder,
    claim,
    release,
    patchOrder,
    markDelivered,
    cancelPending,
    stats,
    setPayClient,
    resetThrottle,
};
