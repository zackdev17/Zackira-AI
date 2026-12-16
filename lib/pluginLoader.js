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
const { pathToFileURL } = require('url');

const dir = path.join(__dirname, '..', 'plugins');
const RESERVED = new Set(['tools.js', 'zackAi.js']);
const FILE_RE = /\.(?:c|m)?js$/;
const NAME_RE = /^[a-z0-9_-]{1,32}$/;
const TOOL_RE = /^[a-zA-Z0-9_]{1,40}$/;
const ESM_RE = /^\s*(?:import\s[\s\S]*?\sfrom\s|import\s*['"]|export\s+(?:default|const|let|var|function|async|class|\{|\*))/m;
const POLL_MS = 3000;

const state = new Map();
const aiTools = new Map();
const tried = new Set();
let registry = null;
let timer = null;
let busy = false;

const log = (msg) => console.log(`[PLUGIN] ${msg}`);
const clip = (s, n = 200) => String(s || '').split('\n')[0].slice(0, n);

function entries() {
    if (!fs.existsSync(dir)) return [];
    const out = [];
    for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
        if (d.name.startsWith('_') || d.name.startsWith('.') || d.name === 'node_modules') continue;
        if (d.isFile() && FILE_RE.test(d.name) && !RESERVED.has(d.name)) {
            out.push({ key: d.name, file: path.join(dir, d.name) });
        } else if (d.isDirectory()) {
            const main = ['index.js', 'index.cjs', 'index.mjs'].find((f) => fs.existsSync(path.join(dir, d.name, f)));
            if (main) out.push({ key: d.name, file: path.join(dir, d.name, main) });
        }
    }
    return out;
}

function signature(file) {
    try {
        const st = fs.statSync(file);
        return `${st.mtimeMs}:${st.size}`;
    } catch {
        return null;
    }
}

function forget(file) {
    const prefix = path.dirname(file) + path.sep;
    for (const id of Object.keys(require.cache)) {
        if (id === file || (id.startsWith(prefix) && !id.includes(`${path.sep}node_modules${path.sep}`))) delete require.cache[id];
    }
}

async function loadModule(file) {
    const source = fs.readFileSync(file, 'utf8');
    if (file.endsWith('.mjs') || ESM_RE.test(source)) {
        return import(`${pathToFileURL(file).href}?v=${Date.now()}`);
    }
    forget(file);
    try {
        return require(file);
    } catch (e) {
        if (e && (e.code === 'ERR_REQUIRE_ESM' || e.code === 'ERR_REQUIRE_ASYNC_MODULE')) {
            return import(`${pathToFileURL(file).href}?v=${Date.now()}`);
        }
        throw e;
    }
}

function missingPackage(e) {
    const msg = String((e && e.message) || e);
    const m = msg.match(/Cannot find (?:module|package) '([^']+)'/);
    if (!m || m[1].startsWith('.') || m[1].startsWith('/') || path.isAbsolute(m[1])) return null;
    try {
        return require('./addcaseDeps.js').packageOf(m[1]);
    } catch {
        return m[1];
    }
}

async function loadWithInstall(file) {
    try {
        return await loadModule(file);
    } catch (e) {
        const pkg = missingPackage(e);
        if (!pkg || tried.has(pkg) || String(process.env.PLUGIN_AUTOINSTALL || '').toLowerCase() === 'off') throw e;
        tried.add(pkg);
        log(`${path.basename(file)} butuh paket "${pkg}", mencoba memasang...`);
        try {
            await require('./addcase.js').installPackages([pkg]);
        } catch (err) {
            throw new Error(`Paket "${pkg}" belum terpasang dan gagal dipasang otomatis (${clip(err.message)}). Jalankan: npm i ${pkg}`);
        }
        return loadModule(file);
    }
}

const interop = (mod) => (mod && mod.__esModule && 'default' in mod ? mod.default : mod);

function candidates(raw) {
    const mod = interop(raw);
    const list = [];
    const push = (v) => {
        if (v == null) return;
        if (Array.isArray(v)) return v.forEach(push);
        if (!list.includes(v)) list.push(v);
    };
    push(mod);
    if (mod && (typeof mod === 'object' || typeof mod === 'function')) {
        push(mod.handler);
        if (mod.default !== mod) push(mod.default);
    }
    return list;
}

function namesOf(value) {
    const out = [];
    const add = (v) => {
        if (typeof v === 'string') {
            const n = v.toLowerCase().trim().replace(/^[.!/#]+/, '');
            if (n) out.push(n);
        } else if (v instanceof RegExp) {
            const m = v.source.match(/^\^?\(?(?:\?:)?([\w|-]+)\)?\$?$/);
            if (m) m[1].split('|').forEach(add);
        } else if (Array.isArray(v)) {
            v.forEach(add);
        }
    };
    add(value);
    return [...new Set(out)].filter((n) => NAME_RE.test(n));
}

const FN_KEYS = ['run', 'handler', 'exec', 'code', 'callback', 'start', 'invoke', 'call', 'fn', 'func', 'main', 'execute'];
const NAME_KEYS = ['command', 'cmd', 'commands', 'cmds', 'names', 'name'];

function pickFn(obj) {
    for (const k of FN_KEYS) if (typeof obj[k] === 'function') return obj[k];
    return null;
}

function pickNames(obj) {
    for (const k of NAME_KEYS) {
        const n = namesOf(obj[k]);
        if (n.length) return n;
    }
    return [];
}

function categoryOf(obj, flags) {
    const { CATEGORIES } = require('./categories.js');
    const wanted = String(obj.category || [].concat(obj.tags || [])[0] || '').toLowerCase();
    if (CATEGORIES.some((c) => c.id === wanted)) return wanted;
    if (flags.owner) return 'owner';
    if (flags.group) return 'grup';
    return 'umum';
}

function describe(obj, names) {
    const d = obj.description ?? obj.desc ?? obj.info;
    if (typeof d === 'string' && d.trim()) return d.trim().slice(0, 120);
    const help = namesOf(obj.help);
    return help.length ? `Plugin ${help[0]}` : `Plugin ${names[0]}`;
}

function toolOf(obj) {
    if (!obj || typeof obj !== 'object') return null;
    const run = typeof obj.run === 'function' ? obj.run : typeof obj.execute === 'function' ? obj.execute : null;
    if (!run || typeof obj.name !== 'string' || typeof obj.description !== 'string') return null;
    if (!obj.parameters && !obj.__isTool) return null;
    return {
        name: obj.name,
        description: obj.description,
        parameters: obj.parameters && obj.parameters.type ? obj.parameters : { type: 'object', properties: {} },
        match: obj.match,
        run,
    };
}

function toCommand(c) {
    const compat = () => require('./addcaseCompat.js');

    if (typeof c === 'function') {
        const names = pickNames({ command: c.command ?? c.cmd, name: c.commandName });
        if (!names.length) return null;
        c.command = names;
        return compat().fromHandler(c);
    }
    if (!c || typeof c !== 'object') return null;

    if (toolOf(c) && !namesOf(c.command ?? c.cmd).length) return null;

    const native = typeof c.name === 'string' && typeof c.execute === 'function' && !c.command && !c.cmd;
    if (native) {
        const names = namesOf([c.name, ...(Array.isArray(c.aliases) ? c.aliases : [])]);
        if (!names.length) throw new Error(`nama command "${c.name}" tidak valid (pakai huruf kecil, angka, _ atau -)`);
        return { ...c, name: names[0], aliases: names.slice(1) };
    }

    const fn = pickFn(c);
    const names = pickNames(c);
    if (!fn || !names.length) return null;

    const flags = {
        owner: !!(c.owner || c.rowner || c.mods || c.ownerOnly),
        group: !!(c.group || c.groupOnly || c.admin || c.adminOnly || c.botAdmin),
    };
    const handler = function (m, env) {
        return fn.call(this, m, env);
    };
    Object.assign(handler, { command: names, owner: flags.owner, group: !!(c.group || c.groupOnly), admin: !!(c.admin || c.adminOnly), botAdmin: !!c.botAdmin, premium: !!(c.premium || c.premiumOnly), private: !!c.private });
    const cmd = compat().fromHandler(handler);
    cmd.category = categoryOf(c, flags);
    cmd.description = describe(c, names);
    const help = namesOf(c.help);
    if (help.length) cmd.usage = help[0];
    return cmd;
}

function toTools(raw) {
    const mod = interop(raw);
    const found = [];
    if (mod && typeof mod === 'object') {
        for (const k of ['tool', 'aiTool', 'tools', 'aiTools']) {
            for (const t of [].concat(mod[k] || [])) {
                const tool = toolOf({ ...t, __isTool: true });
                if (tool) found.push(tool);
            }
        }
    }
    for (const c of candidates(raw)) {
        if (c && typeof c === 'object' && c.parameters) {
            const tool = toolOf(c);
            if (tool && !found.some((t) => t.name === tool.name)) found.push(tool);
        }
    }
    return found;
}

async function onError(ctx, cmd, err) {
    console.log(`[PLUGIN] error di .${cmd.name} (${cmd.__plugin}): ${String(err && err.stack ? err.stack : err).split('\n').slice(0, 3).join(' | ')}`);
    const { zack, z, jid } = ctx;
    let owner = false;
    try {
        owner = await require('./owner.js').isOwner(zack, z.sender);
    } catch {}
    const pkg = missingPackage(err);
    const text = owner
        ? `❌ Error di plugin *.${cmd.name}* (${cmd.__plugin})\n\n${clip(err && err.message ? err.message : err, 300)}${pkg ? `\n\nPaket "${pkg}" belum terpasang. Jalankan: npm i ${pkg}` : ''}`
        : 'Terjadi error saat menjalankan command.';
    await zack.sendMessage(jid, { text }, { quoted: null }).catch(() => {});
}

function protect(cmd, key) {
    const inner = cmd.execute;
    Object.defineProperty(cmd, '__plugin', { value: key, enumerable: false, configurable: true });
    cmd.execute = async function (ctx) {
        try {
            return await inner.call(this, ctx);
        } catch (e) {
            return onError(ctx, cmd, e);
        }
    };
}

function register(cmd, key) {
    const names = [cmd.name, ...(cmd.aliases || [])];
    if (registry.has(cmd.name) && registry.get(cmd.name).__plugin !== key) {
        throw new Error(`nama command "${cmd.name}" sudah dipakai`);
    }
    protect(cmd, key);
    const used = [];
    for (const n of names) {
        const owner = registry.get(n);
        if (owner && owner.__plugin !== key) continue;
        registry.set(n, cmd);
        used.push(n);
    }
    return used;
}

function coreToolNames() {
    try {
        return new Set(require('../plugins/tools.js').TOOLS.map((t) => t.function.name));
    } catch {
        return new Set();
    }
}

function registerTool(tool, key) {
    if (!TOOL_RE.test(tool.name)) throw new Error(`nama tool "${tool.name}" tidak valid`);
    const taken = aiTools.get(tool.name);
    if ((taken && taken.key !== key) || coreToolNames().has(tool.name)) throw new Error(`nama tool "${tool.name}" sudah dipakai`);
    aiTools.set(tool.name, {
        key,
        def: { type: 'function', function: { name: tool.name, description: tool.description.slice(0, 900), parameters: tool.parameters } },
        match: tool.match,
        run: tool.run,
    });
    return tool.name;
}

function unload(key) {
    const prev = state.get(key);
    if (!prev) return;
    for (const [n, cmd] of [...registry]) if (cmd.__plugin === key) registry.delete(n);
    for (const [n, t] of [...aiTools]) if (t.key === key) aiTools.delete(n);
    state.delete(key);
}

async function load({ key, file }) {
    const sig = signature(file);
    unload(key);
    const info = { sig, file, commands: [], tools: [], error: null };
    state.set(key, info);
    try {
        const raw = await loadWithInstall(file);
        const problems = [];
        for (const c of candidates(raw)) {
            try {
                const cmd = toCommand(c);
                if (cmd) info.commands.push(...register(cmd, key).slice(0, 1));
            } catch (e) {
                problems.push(clip(e.message));
            }
        }
        for (const t of toTools(raw)) {
            try {
                info.tools.push(registerTool(t, key));
            } catch (e) {
                problems.push(clip(e.message));
            }
        }
        if (!info.commands.length && !info.tools.length) {
            info.error = problems[0] || 'tidak ada command atau tool yang bisa dikenali di file ini';
            return log(`${key} dilewati: ${info.error}`);
        }
        if (problems.length) info.error = problems.join('; ');
        const parts = [...info.commands.map((n) => `.${n}`), ...info.tools.map((n) => `tool ${n}`)];
        log(`${key} dimuat (${parts.join(', ')})${problems.length ? `, sebagian dilewati: ${info.error}` : ''}`);
    } catch (e) {
        info.error = clip(e && e.message ? e.message : e, 300);
        log(`${key} gagal dimuat: ${info.error}`);
    }
}

async function scan() {
    if (busy || !registry) return;
    busy = true;
    try {
        const now = entries();
        const keys = new Set(now.map((e) => e.key));
        for (const key of [...state.keys()]) {
            if (!keys.has(key)) {
                unload(key);
                log(`${key} dihapus dan dicopot dari bot`);
            }
        }
        for (const e of now) {
            const prev = state.get(e.key);
            if (!prev || prev.sig !== signature(e.file)) await load(e);
        }
    } catch (e) {
        log(`gagal memindai folder plugins: ${clip(e.message)}`);
    } finally {
        busy = false;
    }
}

function start(commandMap) {
    registry = commandMap;
    scan();
    if (!timer) {
        timer = setInterval(scan, POLL_MS);
        if (timer.unref) timer.unref();
    }
}

function toolDefinitions() {
    return [...aiTools.values()].map((t) => t.def);
}

function matches(tool, text) {
    const m = tool.match;
    if (!m) return true;
    if (m instanceof RegExp) return m.test(text);
    return [].concat(m).some((w) => String(text).toLowerCase().includes(String(w).toLowerCase()));
}

function toolNamesFor(text) {
    return [...aiTools.entries()].filter(([, t]) => matches(t, String(text || ''))).map(([n]) => n);
}

function hasTool(name) {
    return aiTools.has(name);
}

async function runTool(name, args, ctx) {
    const t = aiTools.get(name);
    if (!t) return JSON.stringify({ ok: false, error: `tool ${name} tidak ada` });
    try {
        const result = await t.run(args || {}, ctx);
        return JSON.stringify({ ok: true, result: result === undefined ? 'selesai' : result });
    } catch (e) {
        console.log(`[PLUGIN] tool ${name} error: ${clip(e && e.message ? e.message : e)}`);
        return JSON.stringify({ ok: false, error: clip(e && e.message ? e.message : e), hint: 'Jangan ulangi tool ini. Sampaikan singkat ke user.' });
    }
}

function status() {
    return [...state.entries()].map(([key, v]) => ({ key, commands: v.commands, tools: v.tools, error: v.error }));
}

async function reload() {
    for (const key of [...state.keys()]) unload(key);
    await scan();
    return status();
}

module.exports = { start, scan, reload, status, toolDefinitions, toolNamesFor, hasTool, runTool, dir };
