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
const { current } = require('./botContext.js');

const DEFAULTS = { antilink: 'off', antiswgroup: 'off', antipromosi: 'off', welcome: false, goodbye: false, autogc: null };
const MODES = { antilink: ['off', 'on', 'all', 'kick'], antiswgroup: ['off', 'on', 'kick'], antipromosi: ['off', 'on', 'kick'] };

const caches = new Map();
const fileOf = () => path.join(current().dbDir, 'groups.json');

function load() {
    const file = fileOf();
    if (caches.has(file)) return caches.get(file);
    let data;
    try {
        data = JSON.parse(fs.readFileSync(file, 'utf8')) || {};
    } catch {
        data = {};
    }
    caches.set(file, data);
    return data;
}

function save() {
    const file = fileOf();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(load(), null, 2));
    fs.renameSync(tmp, file);
}

const get = (jid) => ({ ...DEFAULTS, ...(load()[jid] || {}) });

function set(jid, patch) {
    const all = load();
    all[jid] = { ...(all[jid] || {}), ...patch };
    save();
    return get(jid);
}

const all = () => Object.entries(load()).map(([jid, v]) => [jid, { ...DEFAULTS, ...v }]);

const anyGuard = (s) => s.antilink !== 'off' || s.antiswgroup !== 'off' || s.antipromosi !== 'off';

module.exports = { DEFAULTS, MODES, get, set, all, anyGuard };
