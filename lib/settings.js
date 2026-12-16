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

const settingsPath = () => path.join(current().dbDir, 'settings.json');

function ensureDir() {
    const dir = path.dirname(settingsPath());
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function loadSettings() {
    ensureDir();
    if (!fs.existsSync(settingsPath())) {
        return { chatMode: 'private', botMode: 'all', antiCall: false, autoRead: false };
    }
    try {
        const raw = fs.readFileSync(settingsPath(), 'utf8');
        const parsed = JSON.parse(raw);
        return { chatMode: 'private', botMode: 'all', ...parsed };
    } catch (e) {
        return { chatMode: 'private', botMode: 'all', antiCall: false, autoRead: false };
    }
}

function saveSettings(settings) {
    ensureDir();
    fs.writeFileSync(settingsPath(), JSON.stringify(settings, null, 2));
}

function getChatMode() {
    return loadSettings().chatMode || 'all';
}

function setChatMode(mode) {
    const settings = loadSettings();
    settings.chatMode = mode;
    saveSettings(settings);
    return settings.chatMode;
}

function getBotMode() {
    return loadSettings().botMode || 'all';
}

function setBotMode(mode) {
    const settings = loadSettings();
    settings.botMode = mode;
    saveSettings(settings);
    return settings.botMode;
}

function getFlag(name) {
    return loadSettings()[name] === true;
}

function setFlag(name, value) {
    const settings = loadSettings();
    settings[name] = !!value;
    saveSettings(settings);
    return settings[name];
}

function getList(name) {
    const v = loadSettings()[name];
    return Array.isArray(v) ? v : [];
}

function setList(name, list) {
    const settings = loadSettings();
    settings[name] = [...new Set(list)];
    saveSettings(settings);
    return settings[name];
}

module.exports = { getList, setList, getFlag, setFlag, getChatMode, setChatMode, getBotMode, setBotMode };