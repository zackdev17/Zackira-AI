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

const THEMES = {
    dark: {
        name: 'Dark Blue', bg: '#090c13', panel: '#0d1119', line: '#1b2130', dim: '#4a5470', mute: '#8089a3', text: '#f1f3f8',
        accent: '#3b9dff', error: '#ff4d5e', warning: '#e5c07b', statusBg: '#1a5fc4', statusText: '#eaf4ff',
        syn: { keyword: '#c678dd', func: '#61afef', variable: '#e06c75', property: '#e5c07b', param: '#d19a66', string: '#98c379', operator: '#56b6c2', punct: '#abb2bf' },
        brackets: ['#e5c07b', '#c678dd', '#61afef'],
    },
    light: {
        name: 'Light', bg: '#ffffff', panel: '#f3f3f3', line: '#e2e2e2', dim: '#8a8a8a', mute: '#5f5f5f', text: '#1e1e1e',
        accent: '#0969da', error: '#e45649', warning: '#986801', statusBg: '#0969da', statusText: '#ffffff',
        syn: { keyword: '#a626a4', func: '#4078f2', variable: '#e45649', property: '#986801', param: '#c18401', string: '#50a14f', operator: '#0184bc', punct: '#383a42' },
        brackets: ['#c18401', '#a626a4', '#4078f2'],
    },
    dracula: {
        name: 'Dracula', bg: '#282a36', panel: '#21222c', line: '#44475a', dim: '#6272a4', mute: '#a9afc3', text: '#f8f8f2',
        accent: '#bd93f9', error: '#ff5555', warning: '#f1fa8c', statusBg: '#bd93f9', statusText: '#282a36',
        syn: { keyword: '#ff79c6', func: '#50fa7b', variable: '#ffb86c', property: '#8be9fd', param: '#ffb86c', string: '#f1fa8c', operator: '#ff79c6', punct: '#f8f8f2' },
        brackets: ['#f1fa8c', '#ff79c6', '#8be9fd'],
    },
    cobalt: {
        name: 'Cobalt', bg: '#193549', panel: '#122738', line: '#0d2538', dim: '#627e96', mute: '#8fb3d9', text: '#ffffff',
        accent: '#ffc600', error: '#ff628c', warning: '#ffc600', statusBg: '#ffc600', statusText: '#002240',
        syn: { keyword: '#ff9d00', func: '#ffc600', variable: '#ff628c', property: '#9effff', param: '#80fcff', string: '#3ad900', operator: '#ff9d00', punct: '#ffffff' },
        brackets: ['#ffc600', '#ff9d00', '#9effff'],
    },
    monokai: {
        name: 'Monokai', bg: '#272822', panel: '#1e1f1c', line: '#3e3d32', dim: '#75715e', mute: '#a6a6a2', text: '#f8f8f2',
        accent: '#a6e22e', error: '#f92672', warning: '#fd971f', statusBg: '#a6e22e', statusText: '#272822',
        syn: { keyword: '#f92672', func: '#a6e22e', variable: '#fd971f', property: '#66d9ef', param: '#ae81ff', string: '#e6db74', operator: '#f92672', punct: '#f8f8f2' },
        brackets: ['#e6db74', '#f92672', '#66d9ef'],
    },
    nord: {
        name: 'Nord', bg: '#2e3440', panel: '#3b4252', line: '#434c5e', dim: '#4c566a', mute: '#a3abbd', text: '#eceff4',
        accent: '#88c0d0', error: '#bf616a', warning: '#ebcb8b', statusBg: '#5e81ac', statusText: '#eceff4',
        syn: { keyword: '#81a1c1', func: '#88c0d0', variable: '#b48ead', property: '#ebcb8b', param: '#d08770', string: '#a3be8c', operator: '#81a1c1', punct: '#d8dee9' },
        brackets: ['#ebcb8b', '#b48ead', '#88c0d0'],
    },
    solarized: {
        name: 'Solarized Dark', bg: '#002b36', panel: '#073642', line: '#0a4552', dim: '#586e75', mute: '#839496', text: '#eee8d5',
        accent: '#268bd2', error: '#dc322f', warning: '#b58900', statusBg: '#268bd2', statusText: '#002b36',
        syn: { keyword: '#859900', func: '#268bd2', variable: '#cb4b16', property: '#b58900', param: '#6c71c4', string: '#2aa198', operator: '#d33682', punct: '#839496' },
        brackets: ['#b58900', '#d33682', '#268bd2'],
    },
    github: {
        name: 'GitHub Light', bg: '#ffffff', panel: '#f6f8fa', line: '#d0d7de', dim: '#6e7781', mute: '#57606a', text: '#1f2328',
        accent: '#0969da', error: '#cf222e', warning: '#9a6700', statusBg: '#0969da', statusText: '#ffffff',
        syn: { keyword: '#cf222e', func: '#8250df', variable: '#953800', property: '#0550ae', param: '#e16f24', string: '#0a3069', operator: '#cf222e', punct: '#1f2328' },
        brackets: ['#953800', '#8250df', '#0969da'],
    },
    onedark: {
        name: 'One Dark', bg: '#282c34', panel: '#21252b', line: '#3a3f4b', dim: '#5c6370', mute: '#9da5b4', text: '#e6e6e6',
        accent: '#61afef', error: '#e06c75', warning: '#e5c07b', statusBg: '#61afef', statusText: '#1b1f27',
        syn: { keyword: '#c678dd', func: '#61afef', variable: '#e06c75', property: '#e5c07b', param: '#d19a66', string: '#98c379', operator: '#56b6c2', punct: '#abb2bf' },
        brackets: ['#e5c07b', '#c678dd', '#61afef'],
    },
    tokyonight: {
        name: 'Tokyo Night', bg: '#1a1b26', panel: '#16161e', line: '#292e42', dim: '#565f89', mute: '#9aa5ce', text: '#c0caf5',
        accent: '#7aa2f7', error: '#f7768e', warning: '#e0af68', statusBg: '#7aa2f7', statusText: '#16161e',
        syn: { keyword: '#bb9af7', func: '#7aa2f7', variable: '#f7768e', property: '#73daca', param: '#e0af68', string: '#9ece6a', operator: '#89ddff', punct: '#a9b1d6' },
        brackets: ['#73daca', '#bb9af7', '#7aa2f7'],
    },
    catppuccin: {
        name: 'Catppuccin Mocha', bg: '#1e1e2e', panel: '#181825', line: '#313244', dim: '#6c7086', mute: '#a6adc8', text: '#cdd6f4',
        accent: '#cba6f7', error: '#f38ba8', warning: '#f9e2af', statusBg: '#cba6f7', statusText: '#11111b',
        syn: { keyword: '#cba6f7', func: '#89b4fa', variable: '#f38ba8', property: '#f9e2af', param: '#fab387', string: '#a6e3a1', operator: '#89dceb', punct: '#bac2de' },
        brackets: ['#f9e2af', '#cba6f7', '#89b4fa'],
    },
    latte: {
        name: 'Catppuccin Latte', bg: '#eff1f5', panel: '#e6e9ef', line: '#ccd0da', dim: '#8c8fa1', mute: '#6c6f85', text: '#4c4f69',
        accent: '#8839ef', error: '#d20f39', warning: '#df8e1d', statusBg: '#8839ef', statusText: '#ffffff',
        syn: { keyword: '#8839ef', func: '#1e66f5', variable: '#d20f39', property: '#df8e1d', param: '#fe640b', string: '#40a02b', operator: '#04a5e5', punct: '#5c5f77' },
        brackets: ['#df8e1d', '#8839ef', '#1e66f5'],
    },
    gruvbox: {
        name: 'Gruvbox', bg: '#282828', panel: '#1d2021', line: '#3c3836', dim: '#7c6f64', mute: '#a89984', text: '#ebdbb2',
        accent: '#fabd2f', error: '#fb4934', warning: '#fe8019', statusBg: '#d79921', statusText: '#1d2021',
        syn: { keyword: '#fb4934', func: '#b8bb26', variable: '#83a598', property: '#fabd2f', param: '#d3869b', string: '#b8bb26', operator: '#8ec07c', punct: '#ebdbb2' },
        brackets: ['#fabd2f', '#fb4934', '#b8bb26'],
    },
    rosepine: {
        name: 'Rose Pine', bg: '#191724', panel: '#1f1d2e', line: '#2a2837', dim: '#6e6a86', mute: '#908caa', text: '#e0def4',
        accent: '#ebbcba', error: '#eb6f92', warning: '#f6c177', statusBg: '#ebbcba', statusText: '#191724',
        syn: { keyword: '#31748f', func: '#ebbcba', variable: '#eb6f92', property: '#9ccfd8', param: '#c4a7e7', string: '#f6c177', operator: '#908caa', punct: '#e0def4' },
        brackets: ['#9ccfd8', '#31748f', '#ebbcba'],
    },
    synthwave: {
        name: 'Synthwave', bg: '#262335', panel: '#1e1a2e', line: '#3b3456', dim: '#7a6fa0', mute: '#b6b1cc', text: '#ffffff',
        accent: '#ff7edb', error: '#fe4450', warning: '#fede5d', statusBg: '#ff7edb', statusText: '#241b2f',
        syn: { keyword: '#fede5d', func: '#36f9f6', variable: '#ff7edb', property: '#72f1b8', param: '#f97e72', string: '#ff8b39', operator: '#fede5d', punct: '#ffffff' },
        brackets: ['#72f1b8', '#fede5d', '#36f9f6'],
    },
    matrix: {
        name: 'Matrix', bg: '#020a02', panel: '#061306', line: '#123012', dim: '#2f6b2f', mute: '#4fa34f', text: '#c8ffc8',
        accent: '#00ff41', error: '#ff5f5f', warning: '#d7ff5f', statusBg: '#00a82b', statusText: '#021002',
        syn: { keyword: '#00ff41', func: '#7dff9b', variable: '#39d353', property: '#b6ffb6', param: '#9be89b', string: '#d7ff5f', operator: '#00c853', punct: '#8fdc8f' },
        brackets: ['#b6ffb6', '#00ff41', '#7dff9b'],
    },
    ayu: {
        name: 'Ayu Mirage', bg: '#1f2430', panel: '#191e2a', line: '#33415e', dim: '#5c6773', mute: '#8a9199', text: '#cbccc6',
        accent: '#ffcc66', error: '#f28779', warning: '#ffd580', statusBg: '#ffcc66', statusText: '#1f2430',
        syn: { keyword: '#ffa759', func: '#ffd580', variable: '#f28779', property: '#73d0ff', param: '#d4bfff', string: '#bae67e', operator: '#f29e74', punct: '#cbccc6' },
        brackets: ['#73d0ff', '#ffa759', '#ffd580'],
    },
    everforest: {
        name: 'Everforest', bg: '#2d353b', panel: '#232a2e', line: '#3d484d', dim: '#7a8478', mute: '#9da9a0', text: '#d3c6aa',
        accent: '#a7c080', error: '#e67e80', warning: '#dbbc7f', statusBg: '#a7c080', statusText: '#2d353b',
        syn: { keyword: '#e67e80', func: '#a7c080', variable: '#7fbbb3', property: '#dbbc7f', param: '#d699b6', string: '#83c092', operator: '#e69875', punct: '#d3c6aa' },
        brackets: ['#dbbc7f', '#e67e80', '#a7c080'],
    },
    kanagawa: {
        name: 'Kanagawa', bg: '#1f1f28', panel: '#16161d', line: '#2a2a37', dim: '#54546d', mute: '#9a998f', text: '#dcd7ba',
        accent: '#7e9cd8', error: '#e82424', warning: '#ff9e3b', statusBg: '#7e9cd8', statusText: '#16161d',
        syn: { keyword: '#957fb8', func: '#7e9cd8', variable: '#e46876', property: '#e6c384', param: '#ffa066', string: '#98bb6c', operator: '#c0a36e', punct: '#9cabca' },
        brackets: ['#e6c384', '#957fb8', '#7e9cd8'],
    },
    solarizedlight: {
        name: 'Solarized Light', bg: '#fdf6e3', panel: '#eee8d5', line: '#ded8c5', dim: '#93a1a1', mute: '#657b83', text: '#073642',
        accent: '#268bd2', error: '#dc322f', warning: '#b58900', statusBg: '#268bd2', statusText: '#fdf6e3',
        syn: { keyword: '#859900', func: '#268bd2', variable: '#cb4b16', property: '#b58900', param: '#6c71c4', string: '#2aa198', operator: '#d33682', punct: '#586e75' },
        brackets: ['#b58900', '#859900', '#268bd2'],
    },
};

const ALIASES = {
    gelap: 'dark', terang: 'light', biru: 'dark', 'dark-blue': 'dark', 'one-dark': 'onedark', 'one dark': 'onedark', 'tokyo-night': 'tokyonight', 'tokyo night': 'tokyonight', tokyo: 'tokyonight',
    mocha: 'catppuccin', 'catppuccin-latte': 'latte', 'rose-pine': 'rosepine', 'rose pine': 'rosepine', mirage: 'ayu',
    'solarized-light': 'solarizedlight', 'solarized light': 'solarizedlight',
    'solarized-dark': 'solarized', terminal: 'dark', putih: 'light',
};

function findTheme(text) {
    const key = String(text || '').trim().toLowerCase();
    const id = ALIASES[key] || key;
    return Object.prototype.hasOwnProperty.call(THEMES, id) ? id : null;
}

function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
}

function shade(hex, factor) {
    const n = parseInt(hex.slice(1), 16);
    const ch = (v) => clamp8(Math.round(((n >> v) & 255) * factor));
    const clamp8 = (v) => Math.max(0, Math.min(255, v));
    return `${ch(16)},${ch(8)},${ch(0)}`;
}

module.exports = { THEMES, findTheme, hexToRgb, shade };
