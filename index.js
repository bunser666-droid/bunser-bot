const express = require('express');
const app = express();
const PORT = process.env.PORT || 3000;

let latestQR = null;
let lastStatus = "Inaanza...";

app.get('/', (req, res) => res.send('Bunser is alive! Nenda /qr'));
app.get('/qr', (req, res) => {
  if (!latestQR) {
    return res.send(`<html><body style="font-family:sans-serif;text-align:center;padding-top:80px"><h1>Subiri...</h1><p>Status: ${lastStatus}</p><p>QR inatengenezwa...</p><script>setTimeout(()=>location.reload(), 5000);</script></body></html>`);
  }
  res.send(`
    <html><body style="font-family:sans-serif;text-align:center;padding-top:30px;background:#111;color:white">
    <h1>SCAN HII QR NA SIMU YA BUNSEN</h1>
    <img src="${latestQR}" style="width:320px;height:320px;background:white;padding:15px;border-radius:15px" />
    <p>WhatsApp > Linked Devices > Link a Device</p>
    <script>setTimeout(()=>location.reload(), 15000);</script>
    </body></html>
  `);
});
app.listen(PORT, () => console.log('Server running on ' + PORT));

const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');
const axios = require('axios');
const pino = require('pino');
const QRCode = require('qrcode');
const fs = require('fs');

// FUTA SESSION YA ZAMANI ILI KUTOA QR MPYA KILA MARA UKIANZISHA
if (fs.existsSync('auth_info_v3')) {
  console.log("Ninafuta session ya zamani...");
  fs.rmSync('auth_info_v3', { recursive: true, force: true });
  console.log("Session ya zamani imefutwa!");
}

async function startBunser() {
  console.log("=== BUNSEN ANAANZA ===");
  const { state, saveCreds } = await useMultiFileAuthState('auth_info_v3');
  console.log("Auth loaded. Registered? " + state.creds.registered);
  
  const sock = makeWASocket({
    auth: state,
    logger: pino({ level: 'silent' }),
    browser: ['Bunser Bot', 'Chrome', '1.0.0']
  });

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', async (update) => {
    console.log("UPDATE:", JSON.stringify(update, null, 2));
    const { connection, lastDisconnect, qr } = update;
    lastStatus = "Update: " + (connection || "qr inakuja") + " " + new Date().toLocaleTimeString();

    if (qr) {
      console.log("✅ QR IMEPOKELEWA! Inatengeneza picha...");
      latestQR = await QRCode.toDataURL(qr);
      console.log("✅ QR MPYA IMETENGENEZWA - Fungua /qr");
      lastStatus = "QR iko tayari! Fungua /qr";
    }

    if (connection === 'close') {
      console.log("Connection CLOSED:", lastDisconnect?.error?.message);
      const shouldReconnect = (lastDisconnect?.error)?.output?.statusCode !== DisconnectReason.loggedOut;
      if (shouldReconnect) {
        console.log("Ninajaribu tena...");
        setTimeout(() => startBunser(), 3000);
      }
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
        await sock.sendMessage(from, { text: "Niko hapa! Niulize chochote" });
        return;
      }
      try {
        const apiKey = process.env.GEMINI_API_KEY;
        const res = await axios.post(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`, {
          contents: [{ parts: [{ text: `Wewe ni Bunser, rafiki mcheshi wa Watanzania. Jibu kwa Kiswahili fasaha, kifupi. Swali: ${question}` }] }]
        });
        const answer = res.data.candidates?.[0]?.content?.parts?.[0]?.text || "Samahani, sikupata jibu.";
        await sock.sendMessage(from, { text: answer });
      } catch (err) {
        await sock.sendMessage(from, { text: "Samahani, ubongo umechoka. Jaribu tena." });
      }
    } catch (e) { console.log("Message error:", e.message); }
  });
}
startBunser();