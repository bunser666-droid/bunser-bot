const express = require('express');
const app = express();
const PORT = process.env.PORT || 3000;

let latestQR = null;

app.get('/', (req, res) => res.send('Bunser is alive! Nenda /qr ku-scan QR'));
app.get('/qr', (req, res) => {
  if (!latestQR) {
    return res.send(`<html><body style="font-family:sans-serif;text-align:center;padding-top:80px"><h1>Subiri...</h1><p>QR inatengenezwa, refresh baada ya sekunde 10</p><script>setTimeout(()=>location.reload(), 5000);</script></body></html>`);
  }
  res.send(`
    <html><body style="font-family:sans-serif;text-align:center;padding-top:30px;background:#111;color:white">
    <h1>SCAN HII QR NA SIMU YA BUNSEN</h1>
    <img src="${latestQR}" style="width:320px;height:320px;background:white;padding:15px;border-radius:15px" />
    <p>WhatsApp > Linked Devices > Link a Device > Scan QR</p>
    <p>QR ikiexpire, ukurasa utajirefresh wenyewe</p>
    <script>setTimeout(()=>location.reload(), 15000);</script>
    </body></html>
  `);
});
app.listen(PORT, () => console.log('Server running on ' + PORT));

const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');
const axios = require('axios');
const pino = require('pino');
const QRCode = require('qrcode');

async function startBunser() {
  const { state, saveCreds } = await useMultiFileAuthState('auth_info_baileys');
  const sock = makeWASocket({
    auth: state,
    logger: pino({ level: 'silent' }),
    browser: ['Bunser Bot', 'Chrome', '1.0.0']
  });

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      latestQR = await QRCode.toDataURL(qr);
      console.log("✅ QR MPYA IMETENGENEZWA - Fungua /qr kuiscan");
    }

    if (connection === 'close') {
      const shouldReconnect = (lastDisconnect?.error)?.output?.statusCode !== DisconnectReason.loggedOut;
      if (shouldReconnect) startBunser();
    } else if (connection === 'open') {
      console.log('✅ Bunser is ONLINE!');
      latestQR = null;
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
      if (!lower.startsWith('bunser')) return;
      const question = text.slice(6).trim();
      if (!question) {
        await sock.sendMessage(from, { text: "Niko hapa! Niulize chochote, mfano: bunser, mji mkuu wa Australia ni upi?" });
        return;
      }
      if (lower.includes('uko') || lower.includes('habari') || lower.includes('mambo')) {
        await sock.sendMessage(from, { text: "Poa sana! Niko online, niulize chochote unachotaka kujua." });
        return;
      }
      try {
        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) {
          await sock.sendMessage(from, { text: "Samahani, ubongo wangu (Gemini Key) haujawachwa bado kwenye Render." });
          return;
        }
        const res = await axios.post(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`, {
          contents: [{ parts: [{ text: `Wewe ni Bunser, rafiki mcheshi na mwerevu wa kikundi cha WhatsApp cha Watanzania. Jibu kwa Kiswahili fasaha, kifupi na kirafiki. Swali: ${question}` }] }]
        });
        const answer = res.data.candidates?.[0]?.content?.parts?.[0]?.text || "Samahani, sikupata jibu. Jaribu tena.";
        await sock.sendMessage(from, { text: answer });
      } catch (err) {
        await sock.sendMessage(from, { text: "Samahani, ubongo umechoka kidogo. Jaribu tena." });
      }
    } catch (e) { console.log("Message error:", e.message); }
  });
}
startBunser();