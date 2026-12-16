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
const crypto = require('crypto');

const root = path.join(__dirname, '..');
const secureDir = path.join(root, 'secure');
const dontDeletePath = path.join(root, 'DONT_DELETE.ts');
const guardSrcPath = path.join(secureDir, 'guard.src.js');
const dontDeleteSrcPath = path.join(secureDir, 'DONT_DELETE.src.ts');
const guardOutPath = path.join(root, 'lib', 'guard.js');

const PASSPHRASE = 'zackira-ai-guard-v1';
const PALETTE = [...'/"#$!~^&*()[]{}|;:,.<>?`@%+'];

function mulberry32(seed) {
    let s = seed >>> 0;
    return function () {
        s = (s + 0x6d2b79f5) | 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function b64urlEncode(buf) {
    return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function deriveKey() {
    return crypto.createHash('sha256').update(PASSPHRASE).digest();
}

function encrypt(plainText) {
    const key = deriveKey();
    const iv = crypto.createHash('sha256').update(key).update(plainText, 'utf8').digest().subarray(0, 16);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    const enc = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
    return Buffer.concat([iv, enc]);
}

function scramble(str, seed) {
    const rnd = mulberry32(seed);
    let out = '';
    let i = 0;
    while (i < str.length) {
        const take = 2 + Math.floor(rnd() * 4);
        out += str.slice(i, i + take);
        i += take;
        if (i < str.length) {
            const junkLen = 1 + Math.floor(rnd() * 3);
            for (let j = 0; j < junkLen; j++) out += PALETTE[Math.floor(rnd() * PALETTE.length)];
        }
    }
    return out;
}

function normalize(raw) {
    return raw.replace(/\r\n/g, '\n').trimEnd();
}

function protectDontDelete() {
    const plain = fs.readFileSync(dontDeleteSrcPath, 'utf8');
    const enc = encrypt(plain);
    const brutal = scramble(b64urlEncode(enc), 1337);
    const content = `// ZACKIRA AI - PROTECTED FILE, DO NOT EDIT OR DELETE\n${brutal}\n`;
    fs.writeFileSync(dontDeletePath, content);
    return crypto.createHash('sha256').update(normalize(content)).digest('hex');
}

function protectGuard(hash) {
    const template = fs.readFileSync(guardSrcPath, 'utf8');
    const withHash = template.replace('__GUARD_SHA256__', hash);
    const enc = encrypt(withHash);
    const brutal = scramble(b64urlEncode(enc), 7331);

    const stub = `/*
 * ZACKIRA AI - WhatsApp bot with AI, made by ZACK
 * (c) 2026 ZACK. Free and open source.
 *
 * Don't sell this script or re-upload it without my permission.
 * If you modify or share it, keep this header and credit me as the original author.
 * Please don't remove or change the watermark.
 *
 * This file is protected and loads itself from an encrypted payload.
 * Editing the payload below will make the bot refuse to start.
 */

'use strict';
const crypto = require('crypto');
const vm = require('vm');
const Module = require('module');

const PASSPHRASE = '${PASSPHRASE}';
const PAYLOAD = '${brutal}';

function descramble(str) {
    return str.replace(/[^A-Za-z0-9\\-_]/g, '');
}

function b64urlDecode(str) {
    str = str.replace(/-/g, '+').replace(/_/g, '/');
    while (str.length % 4) str += '=';
    return Buffer.from(str, 'base64');
}

function deriveKey() {
    return crypto.createHash('sha256').update(PASSPHRASE).digest();
}

function decrypt(buf) {
    const key = deriveKey();
    const iv = buf.subarray(0, 16);
    const data = buf.subarray(16);
    const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

let code;
try {
    code = decrypt(b64urlDecode(descramble(PAYLOAD)));
} catch (e) {
    console.error('\\nBOT DIHENTIKAN: file "lib/guard.js" rusak atau diubah.\\n');
    process.exit(1);
}

const mod = { exports: {} };
const wrapper = Module.wrap(code);
const script = new vm.Script(wrapper, { filename: __filename });
const fn = script.runInThisContext();
fn.call(mod.exports, mod.exports, require, mod, __filename, __dirname);

module.exports = mod.exports;
`;
    fs.writeFileSync(guardOutPath, stub);
}

function main() {
    if (!fs.existsSync(dontDeleteSrcPath) || !fs.existsSync(guardSrcPath)) {
        console.error('Master file di folder "secure/" tidak ditemukan. Lihat Readme bagian Keamanan.');
        process.exit(1);
    }
    const hash = protectDontDelete();
    protectGuard(hash);
    console.log('DONT_DELETE.ts dan lib/guard.js sudah dienkripsi ulang.');
    console.log(`Hash: ${hash}`);
}

main();
