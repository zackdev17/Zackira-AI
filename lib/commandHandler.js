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

const { assertIntact } = require('./guard.js');
const fs = require('fs');
const path = require('path');
const { isOwner } = require('./owner.js');
const { getBotMode } = require('./settings.js');
const { current, getVar } = require('./botContext.js');
const tools = require('./groupTools.js');
const premium = require('./premium.js');

const PREFIX = global.prefix || '.';
const commandsDir = path.join(__dirname, '..', 'commands');

const customDir = path.join(commandsDir, 'custom');

const nameList = (cmd) => [cmd.name, ...(Array.isArray(cmd.aliases) ? cmd.aliases : [])].map((n) => String(n).toLowerCase());

function wrapCustom(cmd) {
    if (cmd.__wrapped || typeof cmd.execute !== 'function') return;
    const inner = cmd.execute;
    cmd.execute = async function (ctx) {
        try {
            return await inner.call(this, ctx);
        } catch (e) {
            return require('./addcaseHeal.js').onError(ctx, cmd, e);
        }
    };
    Object.defineProperty(cmd, '__wrapped', { value: true, enumerable: false, configurable: true });
}

function markCustom(cmd, key) {
    Object.defineProperty(cmd, '__custom', { value: key, enumerable: false, configurable: true });
    wrapCustom(cmd);
}

function loadCustomCommands(map) {
    if (!fs.existsSync(customDir)) return;
    for (const file of fs.readdirSync(customDir).filter((f) => f.endsWith('.js'))) {
        const key = file.slice(0, -3);
        try {
            const mod = require(path.join(customDir, file));
            for (const cmd of Array.isArray(mod) ? mod : [mod]) {
                if (!cmd || !cmd.name || typeof cmd.execute !== 'function') continue;
                const names = nameList(cmd);
                if (names.some((n) => map.has(n))) {
                    console.log(`[ADDCASE] ${file} dilewati: nama command sudah dipakai`);
                    continue;
                }
                markCustom(cmd, key);
                for (const n of names) map.set(n, cmd);
            }
        } catch (e) {
            console.log(`[ADDCASE] gagal memuat ${file}: ${e.message}`);
        }
    }
}

function loadCommands() {
    const commands = new Map();
    if (!fs.existsSync(commandsDir)) return commands;
    const files = fs.readdirSync(commandsDir).filter((f) => f.endsWith('.js'));
    for (const file of files) {
        const mod = require(path.join(commandsDir, file));
        for (const cmd of Array.isArray(mod) ? mod : [mod]) {
            if (!cmd || !cmd.name) continue;
            commands.set(cmd.name.toLowerCase(), cmd);
            for (const alias of Array.isArray(cmd.aliases) ? cmd.aliases : []) {
                const a = String(alias).toLowerCase();
                if (!commands.has(a)) commands.set(a, cmd);
            }
        }
    }
    loadCustomCommands(commands);
    return commands;
}

const commands = loadCommands();
require('./pluginLoader.js').start(commands);

function registerCustom(cmd, key) {
    markCustom(cmd, key);
    for (const n of nameList(cmd)) commands.set(n, cmd);
}

function unregisterCustom(key) {
    const removed = [];
    for (const [n, cmd] of [...commands]) {
        if (cmd.__custom === key) {
            commands.delete(n);
            removed.push(n);
        }
    }
    return removed;
}

function parseCommand(body) {
    const trimmed = (body || '').trim();
    const prefix = getVar('prefix');
    if (!trimmed.startsWith(prefix)) return null;
    const withoutPrefix = trimmed.slice(prefix.length);
    const [name, ...args] = withoutPrefix.split(/\s+/);
    const raw = withoutPrefix.replace(/^\S*[ \t]*/, '');
    return { name: (name || '').toLowerCase(), args, raw };
}

async function execCommand(zack, z, parsed, opts = {}) {
    const collect = !!opts.collect;
    const cmd = commands.get(parsed.name);
    if (!cmd) return { handled: false };
    if (cmd.mainOnly && !current().isMain) return { handled: false };

    const jid = z.key.remoteJid;
    const isGroup = jid.endsWith('@g.us');
    const say = (text) => zack.sendMessage(jid, { text }, { quoted: null });
    const deny = async (code, text) => {
        if (collect) return { handled: true, denied: code, message: text };
        await say(text);
        return { handled: true };
    };

    if (cmd.name !== 'modebot') {
        const botMode = getBotMode();
        if ((botMode === 'private' && isGroup) || (botMode === 'group' && !isGroup)) {
            return collect
                ? { handled: true, denied: 'mode', message: `Bot sedang diatur hanya aktif di ${botMode === 'private' ? 'chat pribadi' : 'grup'}.` }
                : { handled: true };
        }
    }

    if (cmd.ownerOnly) {
        const ownerOk = await isOwner(zack, z.sender);
        if (!ownerOk) return deny('owner', 'Perintah ini cuma bisa dipakai owner bot.');
    }

    const ownerNow = cmd.adminOnly ? await isOwner(zack, z.sender) : false;

    if ((cmd.groupOnly || cmd.adminOnly || cmd.botAdmin) && !isGroup) {
        return deny('group', 'Perintah ini hanya bisa dipakai di dalam grup.');
    }

    if (cmd.premiumOnly && !(await premium.hasAccess(zack, z.sender))) {
        return deny('premium', 'Perintah ini khusus pengguna *premium*. Hubungi owner untuk upgrade.');
    }

    let meta = null;
    if (isGroup && (cmd.adminOnly || cmd.botAdmin || cmd.needMeta)) {
        try {
            meta = await tools.getMeta(zack, jid);
        } catch {
            return deny('meta', 'Gagal membaca data grup, coba lagi sebentar.');
        }
        if (cmd.adminOnly && !ownerNow && !tools.isAdmin(meta, z.sender)) {
            return deny('admin', 'Perintah ini khusus admin grup.');
        }
        if (cmd.botAdmin && !tools.isBotAdmin(zack, meta)) {
            return deny('botadmin', 'Jadikan bot sebagai *admin grup* dulu supaya bisa menjalankan perintah ini.');
        }
    }

    try {
        await cmd.execute({ zack, z, jid, isGroup, meta, args: parsed.args, raw: parsed.raw, prefix: getVar('prefix'), command: parsed.name, commands });
    } catch (e) {
        console.log('Command error:', e.message);
        if (collect) return { handled: true, error: e.message || 'error saat menjalankan command' };
        await say('Terjadi error saat menjalankan command.');
    }
    return { handled: true };
}

async function handleCommand(zack, z, body) {
    assertIntact();
    const parsed = parseCommand(body);
    if (!parsed || !parsed.name) return false;
    return (await execCommand(zack, z, parsed)).handled;
}

module.exports = { handleCommand, execCommand, PREFIX, commands, registerCustom, unregisterCustom, customDir };