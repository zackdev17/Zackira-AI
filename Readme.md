<!--
  ZACKIRA AI - WhatsApp bot with AI, made by ZACK
  (c) 2026 ZACK. Free and open source.

  Don't sell this script or re-upload it without my permission.
  If you modify or share it, keep this header and credit me as the original author.
  Please don't remove or change the watermark.
-->

<div align="center">

[![ZACKIRA AI](./image/menu.jpeg)](https://zackiraproject.vercel.app)

<p align="center">
  <img src="https://readme-typing-svg.demolab.com?font=Fira+Code&weight=600&size=22&pause=1000&color=25D366&center=true&vCenter=true&width=600&lines=Welcome+to+ZACKIRA+AI;Your+Private+Smart+WhatsApp+Companion;50%2B+Commands+%7C+Powered+by+Groq+AI" alt="Animated introduction" />
</p>

[![Powered by Groq AI](https://img.shields.io/badge/Powered%20by-Groq%20AI-F55036)](https://groq.com)
[![Baileys](https://img.shields.io/badge/Baileys-7.1.0-25D366)](https://github.com/WhiskeySockets/Baileys)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A5%2022.13-339933?logo=node.js&logoColor=white)](https://nodejs.org)
[![License](https://img.shields.io/badge/license-NCL-blue)](./LICENSE)

</div>

---

> [!IMPORTANT]
> **ZACKIRA AI** is an AI-powered, multi-purpose WhatsApp bot built with Node.js and Baileys. It is designed to help automate WhatsApp activities, including customer interactions and group management.
>
> The project provides **50+ built-in commands** across its available tools and utilities. Use `.menu` in WhatsApp to view the commands available in your installation.

## Requirements

- Node.js 22.13 or later
- A WhatsApp number dedicated to the bot
- A Groq API key ([get one for free](https://console.groq.com))
- `ffmpeg`

## Installation

```bash
git clone https://github.com/zackdev17/Zackira-AI.git
cd Zackira-AI
npm install
cp .env.example .env
```

Add your credentials to `.env`:

```env
GROQ_API_KEY=gsk_xxxxxxxx
OWNER_NUMBERS=628111111111
PAIRING_NUMBER=628222222222
```

> [!TIP]
> Use the international phone number format without `+` or spaces (for example, `628xxx`). You can specify multiple owner numbers in `OWNER_NUMBERS`, separated by commas.

Start the bot:

```bash
npm start
```

Wait for the 8-character pairing code in the terminal. On the bot's WhatsApp account, open **Linked Devices**, select **Link with phone number**, and enter the code.

To keep the bot running in the background, you can use PM2:

```bash
npm install -g pm2
pm2 start index.js --name zackira-ai
```

## Configuration

| Variable | Description |
| --- | --- |
| `GROQ_API_KEY` | **Required.** Groq API key for AI features |
| `OWNER_NUMBERS` | **Required.** Main owner phone number(s) |
| `PAIRING_NUMBER` | Bot's WhatsApp number. If empty, the terminal will ask for it |
| `BOT_PREFIX` | Command prefix. Defaults to `.` |
| `MONGODB_URI` | Optional MongoDB connection string for session storage on hosts without persistent disks |
| `YTDLP_COOKIES` | Optional path to `cookies.txt` if media downloads require authentication |
| `MAX_MEDIA_MINUTES`, `MAX_MEDIA_MB` | Maximum media duration and file size |
| `CF_ACCOUNT_ID`, `CF_API_TOKEN` | Cloudflare credentials used for realistic image generation |
| `SYAHPAY_API_KEY` | SyahPay API key for QRIS payments in the store and related services |
| `AI_COMMANDS` | Set to `off` to disable AI command handling |

Additional settings for specific modules are documented in `.env.example` and can be adjusted as needed.

## Overview

ZACKIRA AI includes a range of integrated WhatsApp tools, AI-assisted interactions, group utilities, media handling, and optional store and plugin capabilities. The exact commands available can be viewed by sending:

```text
.menu
```

Regular text messages can also be handled by the AI. Depending on the request and the sender's permissions, the AI may use supported bot features without requiring the user to remember each command.

> [!NOTE]
> Some capabilities require additional configuration, such as API credentials, `ffmpeg`, a working media source, or persistent storage. Not every optional module will work until its requirements are configured.

## Hosting

The bot can run on a VPS or other Node.js hosting environments. It can also be run through Termux or a Pterodactyl panel, provided the required dependencies and Node.js version are available.

For hosting platforms without persistent storage, configure MongoDB using `MONGODB_URI` where supported.

> [!WARNING]
> Files uploaded through WhatsApp, including store product files and local data, may be lost when a host restarts if its filesystem is temporary. Keep important data in persistent storage or include it in your deployment process.

For Render, use:

- **Build command:** `npm install`
- **Start command:** `npm start`

The pairing code can be found in the service logs.

## Plugins and customization

ZACKIRA AI supports plugins placed in the `plugins/` directory. Plugin files can be loaded without restarting the bot, and plugins can optionally expose tools for AI interactions.

> [!CAUTION]
> Plugins run with full access to the bot. Only use plugin code from sources you trust. Review the code before adding it to your installation.

Core files such as `tools.js` and `zackAi.js` are protected from modification or deletion through the chat-based plugin management commands.

## Safety and permissions

AI-assisted commands use the same permission checks as commands sent manually. Owner, group-admin, bot-admin, premium, and bot-mode restrictions are checked against the original sender.

Sensitive actions, such as kicking members, broadcasting messages, banning users, or changing store products, require confirmation before execution. The AI cannot approve these actions by itself.

Some commands that modify or execute code are intentionally excluded from AI command handling.

## Troubleshooting

| Problem | Suggested fix |
| --- | --- |
| `Cannot find module` | Run `npm install` again |
| Pairing fails | Check the phone number format and make sure the bot's phone is online |
| Connection closes with code `405` | Update Baileys with `npm install @whiskeysockets/baileys@latest`, then restart |
| Bot logs out unexpectedly | Remove the `session/` folder and pair the account again |
| AI does not respond | Check `GROQ_API_KEY`, `.autoai`, and `.mode` |
| Media downloads fail | Configure `YTDLP_COOKIES` if required and check the media limits |
| Video rendering fails | Check that `ffmpeg` is installed and that enough RAM is available |

---

> [!IMPORTANT]
> This project is free and open source. Do not sell or re-upload this script without the author's permission. If you modify or share it, keep the original header and credit **ZACK** as the original author. Do not remove or alter the watermark.
