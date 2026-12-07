const express = require('express');
const app = express();
const PORT = process.env.PORT || 3000;
app.get('/', (req, res) => res.send('Bunser is alive!'));
app.listen(PORT, () => console.log('Server running on ' + PORT));

const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');
const axios = require('axios');
const pino = require('pino');

async function startBunser() {
  const { state, saveCreds } = await useMultiFileAuthState('auth_info_baileys');
  
  const sock = makeWASocket({
    auth: state,
    logger: pino({ level: 'silent' }),
    browser: ['Bunser Bot', 'Chrome', '1.0.0']
  });

  sock.ev.on('creds.update', saveCreds);

  // PAIRING CODE - kwa namba 0778193879
  if (!state.creds.registered) {
    setTimeout(async () => {
      try {
        const code = await sock.requestPairingCode("255778193879");
        console.log("=== BUNSEN PAIRING CODE: " + code + " ===");
      } catch (e) {
        console.log("Pairing failed: " + e.message);
      }
    }, 3000);
  }

  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect } = update;
    if (connection === 'close') {
      const shouldReconnect = (lastDisconnect?.error)?.output?.statusCode !== DisconnectReason.loggedOut;
      console.log('Connection closed, reconnecting:', shouldReconnect);
      if (shouldReconnect) startBunser();
    } else if (connection === 'open') {
      console.log('✅ Bunser is ONLINE!');
    }
  });

  sock.ev.on('messages.upsert', async ({ messages }) => {
    try {
      const msg = messages[0];
      if (!msg.message || msg.key.fromMe) return;
      
      const from = msg.key.remoteJid;
      const text = msg.message.conversation || msg.message.extendedTextMessage?.text || "";
      if (!text) return;

      const lower = text.toLowerCase().trim();

      // Bot inaitwa tu inapoanza na "bunser"
      if (!lower.startsWith('bunser')) return;

      const question = text.slice(6).trim();
      if (!question) {
        await sock.sendMessage(from, { text: "Niko hapa! Niulize chochote, mfano: bunser, mji mkuu wa Australia ni upi?" });
        return;
      }

      // Amri rahisi za haraka
      if (lower.includes('uko') || lower.includes('habari') || lower.includes('mambo')) {
        await sock.sendMessage(from, { text: "Poa sana! Niko online, niulize chochote unachotaka kujua." });
        return;
      }

      // AI - Gemini
      try {
        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) {
          await sock.sendMessage(from, { text: "Samahani, ubongo wangu (Gemini Key) haujawachwa bado kwenye Render." });
          return;
        }

        const res = await axios.post(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`,
          {
            contents: [{ parts: [{ text: `Wewe ni Bunser, rafiki mcheshi na mwerevu wa kikundi cha WhatsApp cha Watanzania. Jibu kwa Kiswahili fasaha, kifupi na kirafiki. Swali: ${question}` }] }]
          }
        );

        const answer = res.data.candidates?.[0]?.content?.parts?.[0]?.text || "Samahani, sikupata jibu. Jaribu tena.";
        await sock.sendMessage(from, { text: answer });

      } catch (err) {
        console.log("Gemini error:", err.response?.data || err.message);
        await sock.sendMessage(from, { text: "Samahani, ubongo umechoka kidogo. Jaribu tena baada ya sekunde chache." });
      }

    } catch (e) {
      console.log("Message error:", e.message);
    }
  });
}

startBunser();