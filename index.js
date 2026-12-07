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

// ===== NAMBARI - NO MISTAKE =====
const BOT_NUMBER = '255778193879'; // 0778193879
const ADMIN_NUMBER = '255778193879'; // 0778193879 - Wewe Admin

// Antilink - inawashwa na Admin kwa command
let antilinkGroups = new Set();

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

  // ===== WELCOME / GOODBYE - AUTOMATIC, HAIHITAJI KUITWA BUNSER =====
  sock.ev.on('group-participants.update', async ({ id, participants, action }) => {
    try {
      for (let p of participants) {
        const name = p.split('@')[0];
        if (action === 'add') {
          await sock.sendMessage(id, { text: `👋 Karibu @${name} kwenye group! \nMimi ni Bunser 🤖. Niite *Bunser* nikusaidie chochote.\n\nKaribu sana!`, mentions: [p] });
        }
        if (action === 'remove') {
          await sock.sendMessage(id, { text: `👋 @${name} ameondoka group. Kwa heri!`, mentions: [p] });
        }
      }
    } catch (e) { console.log("Welcome error:", e.message); }
  });

  sock.ev.on('messages.upsert', async ({ messages }) => {
    try {
      const msg = messages[0];
      if (!msg.message) return;

      const from = msg.key.remoteJid;
      const isGroup = from.endsWith('@g.us');
      const senderJid = msg.key.participant || msg.key.remoteJid || "";
      const senderNum = senderJid.split('@')[0];
      const isAdmin = senderJid.includes(ADMIN_NUMBER) || senderJid.includes(BOT_NUMBER);

      const text = msg.message.conversation || msg.message.extendedTextMessage?.text || "";
      if (!text) return;
      const lower = text.toLowerCase().trim();

      // ===== ANTILINK - AUTOMATIC, HAIHITAJI KUITWA BUNSER =====
      // Kama group lina antilink ON na mtu katuma link, fute na muonye
      if (isGroup && antilinkGroups.has(from) && !isAdmin) {
        if (lower.includes('https://') || lower.includes('http://') || lower.includes('wa.me/') || lower.includes('chat.whatsapp.com/')) {
          try {
            await sock.sendMessage(from, { delete: msg.key });
            await sock.sendMessage(from, { text: `🚫 @${senderNum} Link hairuhusiwi hapa! Ujumbe umefutwa.`, mentions: [senderJid] });
          } catch (e) { console.log("Antilink error:", e.message); }
          return;
        }
      }

      // ===== SHERIA KUU: AI ANAJIBU ONLY AKIITWA BUNSER (NOT CASE SENSITIVE) =====
      // Kama ujumbe hauna BUNSER, NYAMAZA - isipokuwa antilink na welcome tayari zimeshafanya kazi juu
      if (!lower.includes('bunser')) return;

      // 1. AKIITWA PEKEE
      if (lower === 'bunser') {
        await sock.sendMessage(from, { text: "✅ Niko hapa! Niko LIVE sasa hivi. Niambie nini nikufanyie?" });
        return;
      }

      // ===== 2. ADMIN COMMANDS ZOTE - LAZIMA UMWITE BUNSER + WEWE UWE ADMIN =====
      if (isAdmin) {
        if (lower === 'bunser status') {
          await sock.sendMessage(from, { text: "✅ Bunser Status:\nBot: 0778193879\nStatus: ONLINE & LIVE\nAdmin: Wewe (0778193879)\nAI: Gemini 1.5 Flash\nAntilink Groups: " + antilinkGroups.size });
          return;
        }
        if (lower === 'bunser ping') {
          await sock.sendMessage(from, { text: "🏓 Pong! Niko LIVE Admin!" });
          return;
        }

        // KICK - Bunser kick @mtu
        if (lower.startsWith('bunser kick')) {
          const mentioned = msg.message.extendedTextMessage?.contextInfo?.mentionedJid || [];
          if (mentioned.length === 0) { await sock.sendMessage(from, { text: "Taja mtu wa kumtoa. Mfano: Bunser kick @jina" }); return; }
          for (let target of mentioned) {
            if (target.includes(ADMIN_NUMBER)) { await sock.sendMessage(from, { text: "Siwezi kumtoa Admin!" }); continue; }
            await sock.groupParticipantsUpdate(from, [target], 'remove');
          }
          await sock.sendMessage(from, { text: "✅ Nimeshamtoa!" });
          return;
        }

        // ADD - Bunser add 2557xxxxxxx
        if (lower.startsWith('bunser add')) {
          const num = text.replace(/[^0-9]/g, '').replace(/^bunser/i, '').trim();
          // Toa namba ya kwanza yenye urefu
          const match = text.match(/(\d{9,13})/);
          if (!match) { await sock.sendMessage(from, { text: "Andika namba. Mfano: Bunser add 2557xxxxxxx" }); return; }
          let addNum = match[1];
          if (addNum.startsWith('0')) addNum = '255' + addNum.slice(1);
          await sock.groupParticipantsUpdate(from, [addNum + '@s.whatsapp.net'], 'add');
          await sock.sendMessage(from, { text: `✅ Nimesham-add ${addNum}` });
          return;
        }

        // PROMOTE - Bunser promote @mtu
        if (lower.startsWith('bunser promote')) {
          const mentioned = msg.message.extendedTextMessage?.contextInfo?.mentionedJid || [];
          if (mentioned.length === 0) { await sock.sendMessage(from, { text: "Taja mtu. Mfano: Bunser promote @jina" }); return; }
          await sock.groupParticipantsUpdate(from, mentioned, 'promote');
          await sock.sendMessage(from, { text: "✅ Nimeshamfanya Admin wa group!" });
          return;
        }

        // DEMOTE - Bunser demote @mtu
        if (lower.startsWith('bunser demote')) {
          const mentioned = msg.message.extendedTextMessage?.contextInfo?.mentionedJid || [];
          if (mentioned.length === 0) { await sock.sendMessage(from, { text: "Taja mtu. Mfano: Bunser demote @jina" }); return; }
          await sock.groupParticipantsUpdate(from, mentioned, 'demote');
          await sock.sendMessage(from, { text: "✅ Nimemtoa Uadmin!" });
          return;
        }

        // ANTILINK ON/OFF
        if (lower === 'bunser antilink on') {
          antilinkGroups.add(from);
          await sock.sendMessage(from, { text: "🚫 Antilink IMEWASHWA kwenye group hili! Mtu akituma link, ujumbe wake utafutwa." });
          return;
        }
        if (lower === 'bunser antilink off') {
          antilinkGroups.delete(from);
          await sock.sendMessage(from, { text: "✅ Antilink IMEZIMWA." });
          return;
        }

        // GROUP OPEN / CLOSE
        if (lower === 'bunser close') {
          await sock.groupSettingUpdate(from, 'announcement');
          await sock.sendMessage(from, { text: "🔒 Group LIMEFUNGWA. Ni Admin tu wanaweza kutuma." });
          return;
        }
        if (lower === 'bunser open') {
          await sock.groupSettingUpdate(from, 'not_announcement');
          await sock.sendMessage(from, { text: "🔓 Group LIMEFUNGULIWA. Kila mtu anaweza kutuma." });
          return;
        }

        // TAG ALL - Bunser tagall
        if (lower === 'bunser tagall' || lower === 'bunser tag all') {
          const metadata = await sock.groupMetadata(from);
          const members = metadata.participants.map(p => p.id);
          await sock.sendMessage(from, { text: "📢 *TAG ALL*\n\n" + members.map(m => `@${m.split('@')[0]}`).join(' '), mentions: members });
          return;
        }

        // DELETE - Jibu ujumbe na Bunser delete
        if (lower === 'bunser delete' || lower === 'bunser del') {
          const quoted = msg.message.extendedTextMessage?.contextInfo?.stanzaId;
          const quotedParticipant = msg.message.extendedTextMessage?.contextInfo?.participant;
          if (!quoted) { await sock.sendMessage(from, { text: "Jibu ujumbe unaotaka kuufuta na uandike: Bunser delete" }); return; }
          await sock.sendMessage(from, { delete: { remoteJid: from, fromMe: false, id: quoted, participant: quotedParticipant } });
          return;
        }
      }

      // 3. AI - KAMA UMEITWA BUNSER NA SWALI
      let question = text.replace(/^bunser/i, '').trim();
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