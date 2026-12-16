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
const { spawn } = require('child_process');

function decodePCM(file, start, duration) {
    const sr = 11025;
    return new Promise((resolve, reject) => {
        const ff = spawn(process.env.FFMPEG_PATH || 'ffmpeg', [
            '-hide_banner', '-loglevel', 'error', '-ss', String(Math.max(0, start)), '-t', String(duration), '-i', file,
            '-ac', '1', '-ar', String(sr), '-f', 'f32le', 'pipe:1',
        ]);
        const chunks = [];
        let stderr = '';
        ff.stdout.on('data', (d) => chunks.push(d));
        ff.stderr.on('data', (d) => (stderr += d));
        ff.on('error', reject);
        ff.on('close', (code) => (code === 0 ? resolve({ sr, buf: Buffer.concat(chunks) }) : reject(new Error(stderr.trim() || 'ffmpeg gagal'))));
    });
}

async function estimateTempo(file, start, duration) {
    const { sr, buf } = await decodePCM(file, start, Math.min(duration, 45));
    const n = Math.floor(buf.length / 4);
    const samples = new Float32Array(buf.buffer, buf.byteOffset, n);
    const hop = Math.round(sr * 0.0116);
    const frames = Math.floor(samples.length / hop);
    if (frames < 50) return { bpm: 100, beatOffset: 0 };

    const env = new Float64Array(frames);
    for (let i = 0; i < frames; i++) {
        let sum = 0;
        const base = i * hop;
        for (let j = 0; j < hop; j++) {
            const v = samples[base + j] || 0;
            sum += v * v;
        }
        env[i] = Math.sqrt(sum / hop);
    }
    const onset = new Float64Array(frames);
    for (let i = 1; i < frames; i++) onset[i] = Math.max(0, env[i] - env[i - 1]);
    const mean = onset.reduce((a, b) => a + b, 0) / frames;
    for (let i = 0; i < frames; i++) onset[i] -= mean;

    const fps = sr / hop;
    const lagLo = Math.round((fps * 60) / 200);
    const lagHi = Math.round((fps * 60) / 60);
    const scoreAt = (lag) => {
        let score = 0;
        for (let i = 0; i + lag < frames; i++) score += onset[i] * onset[i + lag];
        return score;
    };
    let bestLag = lagLo;
    let bestScore = -Infinity;
    for (let lag = lagLo; lag <= lagHi; lag++) {
        const score = scoreAt(lag);
        if (score > bestScore) {
            bestScore = score;
            bestLag = lag;
        }
    }
    while (bestLag / 2 >= lagLo && scoreAt(Math.round(bestLag / 2)) >= bestScore * 0.6) {
        bestLag = Math.round(bestLag / 2);
        bestScore = scoreAt(bestLag);
    }
    const bpm = Math.round(((60 * fps) / bestLag) * 10) / 10;

    const period = bestLag;
    let bestPhase = 0;
    let bestVal = -Infinity;
    for (let p = 0; p < period && p < frames; p++) {
        let v = 0;
        for (let i = p; i < frames; i += period) v += Math.max(0, onset[i]);
        if (v > bestVal) {
            bestVal = v;
            bestPhase = p;
        }
    }
    const beatDur = 60 / bpm;
    const beatOffset = (bestPhase / fps) % beatDur;
    return { bpm, beatOffset };
}

module.exports = { estimateTempo };
