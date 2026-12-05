/*
 * ZACKIRA AI - WhatsApp bot with AI, made by ZACK
 * (c) 2026 ZACK. Free and open source.
 *
 * Don't sell this script or re-upload it without my permission.
 * If you modify or share it, keep this header and credit me as the original author.
 * Please don't remove or change the watermark.
 */

const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const gitDir = path.join(root, '.git');
if (!fs.existsSync(gitDir)) {
    process.exit(0);
}

const hooksDir = path.join(gitDir, 'hooks');
fs.mkdirSync(hooksDir, { recursive: true });

const src = path.join(root, '.githooks', 'pre-commit');
const dest = path.join(hooksDir, 'pre-commit');
fs.copyFileSync(src, dest);
try {
    fs.chmodSync(dest, 0o755);
} catch {}

console.log('Git hook pre-commit terpasang: DONT_DELETE.ts dan lib/guard.js otomatis dienkripsi tiap commit.');
