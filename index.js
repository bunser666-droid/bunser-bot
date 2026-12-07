const express = require('express');
const app = express();
const PORT = process.env.PORT || 3000;
app.get('/', (req, res) => res.send('Bunser is alive!'));
app.listen(PORT, () => console.log('Server running on ' + PORT));
const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');
const pino = require('pino');
const axios = require('axios');

const GEMINI_KEY = process.env.GEMINI_API_KEY;
let warnings = {};

async function askAI(question) {
    try {
        const res = await axios.post(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_KEY}`, {
            contents: [{ parts: [{ text: `Wewe ni Bunser, mlinzi na msaidizi wa group la Deep Thinking la WhatsApp. Jibu kwa Kiswahili rahisi, kifupi, chenye akili na heshima. Kama swali ni la Deep Thinking, jibu kwa kina kidogo. Swali: ${question}` }] }]
        });
        return res.data.candidates[0].content.parts[0].text;
    } catch (e) {
        return "Samahani boss, ubongo wangu wa AI umechoka kidogo. Nijaribu tena baadae.";
    }
}

async function startBot() {
    const { state, saveCreds } = await useMultiFileAuthState('auth_info');
    const sock = makeWASocket({ auth: state, logger: pino({ level: 'silent' }), printQRInTerminal: true });
    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', (u) => {
        const { connection, lastDisconnect } = u;
        if (connection === 'close') {
            const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
            if (shouldReconnect) startBot();
        } else if (connection === 'open') console.log('BUNSER AI IS ONLINE');
    });

    sock.ev.on('messages.upsert', async ({ messages }) => {
        const msg = messages[0];
        if (!msg.message || msg.key.fromMe) return;
        const from = msg.key.remoteJid;
        const text = msg.message.conversation || msg.message.extendedTextMessage?.text || "";
        if (!text) return;
        const lower = text.toLowerCase();

        // --- AI PART: Akituwa bunser + swali ---
        if (lower.startsWith('bunser')) {
            if (lower.includes('sheria')) {
                await sock.sendMessage(from, { text: "📜 *SHERIA ZA DEEP THINKING*\n\n1. Heshimu kila mtu\n2. Hakuna kutuma link bila ruhusa\n3. Hakuna matusi\n4. Hakuna siasa kali\n5. Jenga hoja, sio kelele" });
                return;
            }
            if (lower.includes('mambo') || lower.includes('habari')) {
                await sock.sendMessage(from, { text: "Niko poa boss! Niko hapa kulinda na kujibu maswali. Niulize chochote ukianza na 'bunser'" });
                return;
            }
            // Kama sio sheria wala mambo, muulize AI
            const question = text.replace(/bunser/i, '').trim();
            if (question.length > 2) {
                await sock.sendMessage(from, { text: "🤔 Ngoja kidogo, namuuliza ubongo wangu..." });
                const answer = await askAI(question);
                await sock.sendMessage(from, { text: answer });
                return;
            }
        }
    });

    // Karibisha mgeni
    sock.ev.on('group-participants.update', async (update) => {
        if (update.action === 'add') {
            for (let p of update.participants) {
                await sock.sendMessage(update.id, { text: `Karibu sana @${p.split('@')[0]} kwenye DEEP THINKING! 🔥\nSoma sheria kwa kuandika *bunser sheria*` , mentions: [p] });
            }
        }
    });
}
startBot();