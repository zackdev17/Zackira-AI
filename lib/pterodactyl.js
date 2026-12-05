/*
 * ZACKIRA AI - WhatsApp bot with AI, made by ZACK
 * (c) 2026 ZACK. Free and open source.
 *
 * Don't sell this script or re-upload it without my permission.
 * If you modify or share it, keep this header and credit me as the original author.
 * Please don't remove or change the watermark.
 */

const axios = require('axios');

class PteroError extends Error {
    constructor(message, detail) {
        super(message);
        this.name = 'PteroError';
        this.detail = detail;
    }
}

// Daftar hal yang belum benar di .env (kosong = siap dipakai).
// Nilai contoh dari .env.example dan Client API key dianggap belum benar.
function problems() {
    const out = [];
    const url = String(process.env.PANEL_URL || '').trim();
    const key = String(process.env.PANEL_API_KEY || '').trim();
    if (!url) out.push('PANEL_URL belum diisi');
    else if (!/^https?:\/\/[^\s/]+/i.test(url)) out.push('PANEL_URL harus diawali http:// atau https://');
    else if (/contoh|example\./i.test(url)) out.push('PANEL_URL masih berisi contoh dari .env.example');
    if (!key) out.push('PANEL_API_KEY belum diisi');
    else if (/^(ptl[ac]_)?x{6,}$/i.test(key)) out.push('PANEL_API_KEY masih berisi contoh dari .env.example');
    else if (/^ptlc_/i.test(key)) out.push('PANEL_API_KEY adalah Client API key (ptlc_), butuh Application API key (ptla_)');
    for (const name of ['PANEL_NEST_ID', 'PANEL_EGG_ID', 'PANEL_NODE_ID']) {
        if (!Number.isInteger(parseInt(process.env[name], 10))) out.push(`${name} belum diisi (harus angka)`);
    }
    return out;
}

function config() {
    if (problems().length) return null;
    const url = String(process.env.PANEL_URL || '').trim().replace(/\/+$/, '');
    const apiKey = String(process.env.PANEL_API_KEY || '').trim();
    const nestId = parseInt(process.env.PANEL_NEST_ID, 10);
    const eggId = parseInt(process.env.PANEL_EGG_ID, 10);
    const nodeId = parseInt(process.env.PANEL_NODE_ID, 10);
    return { url, apiKey, nestId, eggId, nodeId };
}

const ready = () => config() !== null;

async function call(method, path, data, timeout = 15000) {
    const cfg = config();
    if (!cfg) throw new PteroError('Fitur create panel belum dikonfigurasi.');
    let res;
    try {
        res = await axios({
            method,
            url: `${cfg.url}${path}`,
            data,
            timeout,
            validateStatus: () => true,
            headers: {
                Authorization: `Bearer ${cfg.apiKey}`,
                Accept: 'application/json',
                'Content-Type': 'application/json',
            },
        });
    } catch (e) {
        throw new PteroError('Tidak bisa menghubungi panel Pterodactyl.', e.message);
    }
    if (res.status === 401 || res.status === 403) {
        throw new PteroError(`Panel menolak API key (HTTP ${res.status}). Pastikan PANEL_API_KEY adalah Application API key (ptla_) dengan izin Users, Servers, Nodes, dan Nests.`, res.data);
    }
    if (res.status < 200 || res.status >= 300) {
        const detail = res.data?.errors?.[0]?.detail || (res.status === 404 ? 'alamat API tidak ditemukan (HTTP 404), cek PANEL_URL dan ID nest/egg/node' : `HTTP ${res.status}`);
        throw new PteroError(`Pterodactyl menjawab error: ${detail}`, res.data);
    }
    if (res.data === null || typeof res.data !== 'object') {
        throw new PteroError('Panel tidak membalas dengan data Pterodactyl (isinya bukan JSON). Periksa PANEL_URL: harus alamat panel yang benar, tanpa halaman login atau proteksi lain di depannya.', String(res.data).slice(0, 200));
    }
    return res.data;
}

// Pterodactyl membalas satu objek sebagai { object, attributes } (tanpa "data"),
// dan daftar sebagai { object: 'list', data: [...] }. call() sudah mengembalikan isi balasannya.
function attrsOf(r, what) {
    const a = (r && r.attributes) || (r && r.data && r.data.attributes);
    if (!a || typeof a !== 'object') throw new PteroError(`Balasan panel tidak sesuai (${what}). Cek PANEL_URL, API key, dan ID nest/egg/node.`);
    return a;
}

const listOf = (r) => (r && Array.isArray(r.data) ? r.data : []);

async function findUserByUsername(username) {
    const r = await call('GET', `/api/application/users?filter[username]=${encodeURIComponent(username)}`);
    const found = listOf(r).find((u) => u.attributes && String(u.attributes.username).toLowerCase() === username.toLowerCase());
    return found ? found.attributes : null;
}

async function createUser({ username, email, password, firstName, lastName }) {
    const r = await call('POST', '/api/application/users', {
        username,
        email,
        password,
        first_name: firstName,
        last_name: lastName,
    });
    return attrsOf(r, 'membuat akun pengguna');
}

async function setUserPassword(user, password) {
    const r = await call('PATCH', `/api/application/users/${user.id}`, {
        username: user.username,
        email: user.email,
        first_name: user.first_name,
        last_name: user.last_name,
        password,
    });
    return attrsOf(r, 'mengubah password');
}

async function eggInfo(nestId, eggId) {
    const r = await call('GET', `/api/application/nests/${nestId}/eggs/${eggId}?include=variables`);
    const attrs = attrsOf(r, 'membaca egg');
    if (!attrs.docker_image) throw new PteroError('Egg tidak lengkap. Cek PANEL_NEST_ID dan PANEL_EGG_ID.');
    const variables = (attrs.relationships?.variables?.data || []).map((v) => v.attributes);
    return { dockerImage: attrs.docker_image, startup: attrs.startup, variables };
}

function envDefaults(variables, overrides) {
    const env = {};
    for (const v of variables) env[v.env_variable] = v.default_value ?? '';
    return { ...env, ...overrides };
}

async function findAllocation(nodeId) {
    const r = await call('GET', `/api/application/nodes/${nodeId}/allocations?per_page=200`);
    const free = listOf(r).find((a) => a.attributes && a.attributes.assigned === false);
    if (!free) throw new PteroError('Tidak ada port kosong di node panel. Hubungi owner server.');
    return free.attributes;
}

async function createServer({ name, userId, ram, disk, cpu, allocationId, egg, databases, backups }) {
    const r = await call('POST', '/api/application/servers', {
        name,
        user: userId,
        egg: config().eggId,
        docker_image: egg.dockerImage,
        startup: egg.startup,
        environment: egg.environment,
        limits: { memory: ram * 1024, swap: 0, disk, io: 500, cpu },
        feature_limits: { databases: databases ?? 0, backups: backups ?? 0, allocations: 1 },
        allocation: { default: allocationId },
    });
    return attrsOf(r, 'membuat server');
}

module.exports = { ready, problems, config, findUserByUsername, createUser, setUserPassword, eggInfo, envDefaults, findAllocation, createServer, PteroError };
