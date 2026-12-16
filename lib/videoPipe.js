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

'use strict';

const { spawn, fork } = require('child_process');

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

async function pipeToFfmpeg(frame, job, W, H) {
    const fps = clamp(Number(job.fps || process.env.LRCODE_FPS) || 30, 10, 60);
    const ff = spawn(process.env.FFMPEG_PATH || 'ffmpeg', [
        '-hide_banner', '-loglevel', 'error', '-y',
        '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', String(fps), '-i', 'pipe:0',
        '-ss', String(job.audioStart), '-t', String(job.duration), '-i', job.audio,
        '-map', '0:v', '-map', '1:a',
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '25', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '128k',
        '-af', `afade=t=in:d=0.3,afade=t=out:st=${Math.max(0, job.duration - 0.8)}:d=0.8`,
        '-t', String(job.duration), '-movflags', '+faststart', job.out,
    ], { stdio: ['pipe', 'ignore', 'pipe'] });

    let stderr = '';
    ff.stderr.on('data', (d) => (stderr = (stderr + d).slice(-2000)));
    let dead = false;
    const done = new Promise((resolve, reject) => {
        ff.on('error', (e) => {
            dead = true;
            reject(new Error(e.code === 'ENOENT' ? 'ffmpeg belum terpasang di server ini.' : e.message));
        });
        ff.on('close', (code) => {
            dead = true;
            code === 0 ? resolve() : reject(new Error('ffmpeg gagal: ' + stderr.trim()));
        });
    });
    done.catch(() => {});
    ff.stdin.on('error', () => {});

    const total = Math.round(job.duration * fps);
    for (let i = 0; i < total && !dead; i++) {
        const buf = frame(i / fps).data();
        if (!ff.stdin.write(Buffer.from(buf))) {
            await Promise.race([new Promise((res) => ff.stdin.once('drain', res)), done]);
        } else if (i % 8 === 0) {
            await new Promise(setImmediate);
        }
    }
    ff.stdin.end();
    await done;
}

function forkRender(script, flag, job, timeoutMs = 20 * 60 * 1000) {
    return new Promise((resolve, reject) => {
        const child = fork(script, [flag], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
        let result = null;
        const timer = setTimeout(() => {
            result = { error: 'Render terlalu lama, coba durasi yang lebih pendek.' };
            child.kill('SIGKILL');
        }, timeoutMs);
        child.on('message', (m) => (result = m));
        child.on('error', reject);
        child.on('exit', () => {
            clearTimeout(timer);
            if (result?.ok) return resolve(job.out);
            reject(new Error(result?.error || 'Proses render berhenti (kemungkinan memori server habis).'));
        });
        child.send(job);
    });
}

function runWorker(flag, encode) {
    if (!process.argv.includes(flag)) return;
    process.once('message', async (job) => {
        let msg = { ok: true };
        try {
            await encode(job);
        } catch (e) {
            msg = { error: e.message };
        }
        process.send(msg, () => process.exit(0));
    });
}

module.exports = { pipeToFfmpeg, forkRender, runWorker };
