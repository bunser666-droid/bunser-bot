// ========== BUNSER - THE STRONGEST WHATSAPP BOT - FULL FIXED CODE ==========
// Jina: bunser (not case sensitive)
// Kazi: Mlinzi wa Group, Sheria, Welcome, Status, Auto-Reply Offline
import makeWASocket, { useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, makeCacheableSignalKeyStore } from '@whiskeysockets/baileys';
import pino from 'pino';
import qrcode from 'qrcode-terminal';
import fs from 'fs-extra';
import express from 'express';
import dotenv from 'dotenv';
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
app.get('/', (req, res) => res.send('BUNSER IS ALIVE - Niko apa admin wako'));
app.listen(PORT, () => console.log('BUNSER Server on port ' + PORT));

const OWNER = process.env.OWNER_NUMBER || '255778193879';
const WARN_FILE = './warns.json';
const RULES_FILE = './rules.json';

if (!fs.existsSync(WARN_FILE)) fs.writeJsonSync(WARN_FILE, {});
if (!fs.existsSync(RULES_FILE)) fs.writeJsonSync(RULES_FILE, {});
let warns = fs.readJsonSync(WARN_FILE);
let groupRules = fs.readJsonSync(RULES_FILE);

function saveWarns(){ fs.writeJsonSync(WARN_FILE, warns); }
function saveRules(){ fs.writeJsonSync(RULES_FILE, groupRules); }

const DEFAULT_RULES = [
  "1. Hakuna matusi / lugha chafu",
  "2. Hakuna link za porn / viungo vya kashfa",
  "3. Hakuna kutuma picha / video za ngono",
  "4. Hakuna spam / kutuma message nyingi mfululizo",
  "5. Hakuna kubishana na admin",
  "6. Heshimu kila member",
  "7. Hakuna siasa / dini za kuchochea",
  "8. Hakuna kutangaza bila ruhusa ya admin"
];

const BAD_WORDS = [
  'matusi','kuma','mboo','mkundu','nyoko','malaya','mbwa','fuck','shit','bitch','porn','xxx','sex','ngono','dick','pussy','mjinga sana','tombwa','kudinya'
];
const BAD_LINKS = ['pornhub','xvideos','xnxx','onlyfans','t.me/','wa.me/','bit.ly','telegram'];

function getGroupRules(groupId, groupDesc){
  if(groupDesc && groupDesc.length > 20){
    groupRules[groupId] = groupDesc;
    saveRules();
    return groupDesc;
  }
  if(groupRules[groupId]) return groupRules[groupId];
  return DEFAULT_RULES.join('\n');
}

function checkViolation(text){
  const lower = text.toLowerCase();
  for(let w of BAD_WORDS) if(lower.includes(w)) return `Umetumia neno baya: "${w}"`;
  for(let l of BAD_LINKS) if(lower.includes(l)) return `Umetuma link iliyokatazwa: "${l}"`;
  if(text.length > 2000) return "Umetuma message ndefu sana (spam)";
  if(/(.)\1{15,}/.test(text)) return "Spam - herufi zinazorudiwa";
  return null;
}

async function startBunser(){
  const { state, saveCreds } = await useMultiFileAuthState('auth_bunser');
  const { version } = await fetchLatestBaileysVersion();
  const sock = makeWASocket({
    version,
    logger: pino({ level: 'silent' }),
    printQRInTerminal: true,
    connectTimeoutMs: 60000,
    keepAliveIntervalMs: 10000,
    retryRequestDelayMs: 2000,
    maxMsgRetryCount: 5,
    syncFullHistory: false,
    markOnlineOnConnect: false,
    generateHighQualityLinkPreview: false,
    auth: { creds: state.creds, keys: makeCacheableSignalKeyStore(state.keys, pino({level:'silent'})) },
    browser: ['BUNSER', 'Chrome', '1.0']
  });

  // ===== PAIRING CODE - KAMA UNATAKA PAIRING BADALA YA QR, ONDOA // HAPA CHINI =====
  // Ikiwa unataka QR, acha kama ilivyo - usiondoe //
  // if(!sock.authState.creds.registered){
  //   const phone = process.env.PAIRING_NUMBER || '255778193879';
  //   setTimeout(async () => {
  //     try{
  //       let code = await sock.requestPairingCode(phone);
  //       console.log('\n====================================');
  //       console.log('BUNSER PAIRING CODE YAKO: ' + code);
  //       console.log('Nenda WhatsApp > Linked Devices > Link with phone number');
  //       console.log('Weka code hii: ' + code);
  //       console.log('====================================\n');
  //     }catch(e){ console.log('Pairing error:', e.message); }
  //   }, 3000);
  // }

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect, qr } = update;
    if(qr) qrcode.generate(qr, { small: true });
    if(connection === 'close'){
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      console.log('BUNSER disconnected, code:', statusCode);
      // Jaribu tena baada ya sekunde 5 - hata kama ni 401 / 408 / 515
      setTimeout(() => {
        console.log('BUNSER anajaribu ku-connect tena...');
        startBunser();
      }, 5000);
    } else if(connection === 'open'){
      console.log('✅ BUNSER AMEINGIA! Niko apa admin wako');
    }
  });

  // ===== 1. KARIBISHA NEW MEMBERS + PONGEZA ALIYEONGEZA =====
  sock.ev.on('group-participants.update', async (update) => {
    try{
      const { id, participants, action, author } = update;
      const metadata = await sock.groupMetadata(id);
      const groupName = metadata.subject;
      const groupDesc = metadata.desc || '';
      const rules = getGroupRules(id, groupDesc);

      for(let user of participants){
        const userNum = user.split('@')[0];
        const adderNum = author ? author.split('@')[0] : 'Admin';
        if(action === 'add'){
          const welcomeMsg = `🎉 KARIBU SANA @${userNum} KATIKA *${groupName}* 🎉\n\nMimi ni *BUNSER* - Admin wako, mlinzi wa group hii.\n\n👏 Hongera sana @${adderNum} kwa kumuongeza rafiki yetu mpya! Asante kwa kukuza familia yetu. ❤️\n\n📜 *SHERIA ZA GROUP HII:*\n${rules}\n\n⚠️ Kumbuka: Ukivunja sheria mara 3 utapata onyo, mara ya 4 *BUNSER* atakutoa nje moja kwa moja. Hakuna huruma.\n\nNiko apa admin wako, ukiniita *bunser* nitajibu!`;
          await sock.sendMessage(id, { text: welcomeMsg, mentions: [user, author || user] });
        }
        if(action === 'remove'){
          await sock.sendMessage(id, { text: `👋 @${userNum} ameondoka / ameondolewa kwenye *${groupName}*. BUNSER anasimamia sheria.` , mentions: [user] });
        }
      }
    }catch(e){ console.log('Welcome error:', e.message); }
  });

  // ===== 2. VIEW STATUS + SOMA MESSAGE + SIMAMIA SHERIA =====
  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if(type !== 'notify') return;
    for(let msg of messages){
      try{
        if(!msg.message) continue;
        const from = msg.key.remoteJid;
        const isGroup = from.endsWith('@g.us');
        const sender = msg.key.participant || from;
        const senderNum = sender.split('@')[0];
        const isOwner = senderNum === OWNER || from.includes(OWNER);
        const text = msg.message.conversation || msg.message.extendedTextMessage?.text || msg.message.imageMessage?.caption || msg.message.videoMessage?.caption || '';

        // --- VIEW STATUS AUTOMATICALLY ---
        if(from === 'status@broadcast'){
          await sock.readMessages([msg.key]);
          console.log('👁️ BUNSER ameview Status ya: ' + senderNum);
          if(text.toLowerCase().includes('bunser') || text.toLowerCase().includes('0778193879') || text.toLowerCase().includes('admin')){
            await sock.sendMessage(sender, { text: 'Nimeiona status yako, asante! Niko apa admin wako - BUNSER ❤️' });
          }
          continue;
        }

        // --- BUNSER AKIITWA KWA JINA LAKE - ONLY "bunser" ---
        const lowerText = text.toLowerCase();
        if(lowerText.includes('bunser')){
          const reply = `Niko apa admin wako! 👑\n\nMimi ni *BUNSER*, mlinzi mkuu wa group hii.\nUnanitaka nini @${senderNum}?\n\nAndika:\n- *bunser sheria* - kuona sheria\n- *bunser nisaidie* - msaada\n- *bunser onyo langu* - kuona onyo lako`;
          await sock.sendMessage(from, { text: reply, mentions: [sender] }, { quoted: msg });
          if(lowerText.includes('sheria')){
            const meta = isGroup ? await sock.groupMetadata(from) : null;
            const rules = isGroup ? getGroupRules(from, meta?.desc) : DEFAULT_RULES.join('\n');
            await sock.sendMessage(from, { text: `📜 *SHERIA ZA GROUP:*\n${rules}` });
          }
          if(lowerText.includes('onyo')){
            const key = from + '_' + sender;
            const count = warns[key] || 0;
            await sock.sendMessage(from, { text: `⚠️ @${senderNum} una onyo *${count}/3*. Ukifika 4, BUNSER atakutoa.` , mentions: [sender] });
          }
          continue;
        }

        // --- DM: KAMA UKO OFFLINE, BUNSER AJIBU KWA NIABA YAKO ---
        if(!isGroup && !isOwner && !msg.key.fromMe){
          const autoReply = `Salam! 👋 Mimi ni *BUNSER*, msaidizi wa Admin.\n\nAdmin wangu (0778193879) hayupo online sasa hivi, lakini nimepokea message yako:\n> "${text.slice(0,100)}"\n\nTafadhali subiri kidogo, atajibu akirudi. Kama ni dharura andika *DHARURA* nitamjulisha haraka.\n\n- BUNSER, Niko apa admin wako`;
          await sock.sendMessage(from, { text: autoReply });
          await sock.sendMessage(OWNER + '@s.whatsapp.net', { text: `📩 *MESSAGE MPYA KWAKO*\nKutoka: @${senderNum}\nMessage: ${text}\n\nNimemjibu tayari nimemwambia usubiri.` , mentions: [sender] });
          continue;
        }

        // --- GROUP: SIMAMIA SHERIA - ONYO 3, KICK MARA YA 4 ---
        if(isGroup && !isOwner){
          const metadata = await sock.groupMetadata(from);
          const violation = checkViolation(text);
          
          if(violation){
            const key = from + '_' + sender;
            warns[key] = (warns[key] || 0) + 1;
            saveWarns();
            const count = warns[key];

            if(count < 4){
              await sock.sendMessage(from, {
                text: `⚠️ *ONYO ${count}/3 - BUNSER*\n\n@${senderNum}, umevunja sheria:\n> ${violation}\n\n📜 Sheria: ${getGroupRules(from, metadata.desc).slice(0,300)}\n\nUkivunja tena mara ${4-count} utatolewa nje na BUNSER. Tafadhali heshimu sheria.\n\nMimi ni mkuu kuliko bot yoyote hapa, hakuna bot atakayekuzuia.`,
                mentions: [sender]
              }, { quoted: msg });
              try{ await sock.sendMessage(from, { delete: msg.key }); }catch(e){}
            } else {
              await sock.sendMessage(from, {
                text: `🚫 *BUNSER AMEMTOA @${senderNum}*\n\nSababu: Kuvunja sheria mara 4 (Onyo 3 zimeisha).\nKosa la mwisho: ${violation}\n\nGroup lazima ilindwe. Hakuna anayeweza kuzuia BUNSER.\nKama unataka kurudi, mwombe Admin 0778193879.`,
                mentions: [sender]
              });
              try{
                await sock.groupParticipantsUpdate(from, [sender], 'remove');
                console.log(`BUNSER amemtoa ${senderNum} kutoka ${from}`);
              }catch(e){
                await sock.sendMessage(from, { text: `⚠️ @${senderNum} anatakiwa kutolewa lakini BUNSER si Admin wa group hii. Admin, tafadhali mfanye BUNSER kuwa Admin ili aweze kutoa wahalifu.` , mentions: [sender] });
                console.log('BUNSER si admin, hawezi kutoa:', e.message);
              }
              warns[key] = 0;
              saveWarns();
            }
          }
        }

      }catch(e){ console.log('Message error:', e.message); }
    }
  });
}

startBunser();