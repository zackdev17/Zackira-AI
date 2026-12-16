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
