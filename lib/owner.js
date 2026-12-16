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

const { current, getVar } = require('./botContext.js');

function getOwnerNumbers() {
    const ctx = current();
    const base = [...(ctx.isMain ? global.ownerNumbers || [] : [ctx.number]), ...getVar('owner', ctx).split(',')];
    return base
        .map((n) => String(n).replace(/[^0-9]/g, ''))
        .filter(Boolean);
}

async function resolveNumber(zack, jid) {
    if (!jid) return '';
    let numberJid = jid;
    if (jid.endsWith('@lid')) {
        try {
            const pn = await zack.signalRepository.lidMapping.getPNForLID(jid);
            if (pn) numberJid = pn;
        } catch (e) {
            numberJid = jid;
        }
    }
    if (numberJid.endsWith('@lid')) return '';
    return numberJid.split('@')[0].split(':')[0].replace(/[^0-9]/g, '');
}

async function isOwner(zack, jid) {
    const number = await resolveNumber(zack, jid);
    return !!number && getOwnerNumbers().includes(number);
}

module.exports = { isOwner, getOwnerNumbers, resolveNumber };