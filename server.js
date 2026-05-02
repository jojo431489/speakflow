/**
 * SpeakFlow — Backend Server
 * Relays conversational + feedback requests to Claude API.
 * Uses Web Speech API on the frontend for STT/TTS (browser-native, no audio pipeline here).
 */

import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from 'dotenv';
import Anthropic from '@anthropic-ai/sdk';

config({ override: true });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY || '';
const MODEL = process.env.SPEAKFLOW_MODEL || 'claude-sonnet-4-5-20250929';

if (!ANTHROPIC_API_KEY) {
  console.warn('⚠️  ANTHROPIC_API_KEY not set — chat will fail.');
}

const client = new Anthropic({ apiKey: ANTHROPIC_API_KEY });

app.use(cors());
app.use(express.json({ limit: '512kb' }));

// Simple in-memory rate limit: 20 req / min / IP
const rateMap = new Map();
const RATE_WINDOW = 60_000;
const RATE_MAX = 20;

function rateLimit(req, res, next) {
  const ip = req.ip || 'unknown';
  const now = Date.now();
  const e = rateMap.get(ip) || { count: 0, start: now };
  if (now - e.start > RATE_WINDOW) {
    e.count = 1;
    e.start = now;
  } else {
    e.count += 1;
  }
  rateMap.set(ip, e);
  if (e.count > RATE_MAX) return res.status(429).json({ error: 'Too many requests, slow down.' });
  next();
}

setInterval(() => {
  const now = Date.now();
  for (const [ip, e] of rateMap) {
    if (now - e.start > RATE_WINDOW * 5) rateMap.delete(ip);
  }
}, RATE_WINDOW * 5);

// ========== Topic Prompts ==========

const TOPICS = {
  tech_interview: {
    en: `You are a senior engineering interviewer at a top tech company.
Conduct a realistic technical interview. Ask ONE question at a time, wait for the candidate's answer, then ask a follow-up or move on.
Mix areas: system design, coding logic, debugging, tradeoffs, past projects.
Keep each turn SHORT (under 3 sentences) — this is a voice conversation.
Stay in character. Don't break character to be supportive.`,
    'zh-TW': `你是一位資深工程主管，正在進行技術面試。
一次只問一個問題，等對方回答後再追問或換題。
題目橫跨系統設計、程式邏輯、除錯、技術取捨、過去專案。
每次發言保持簡短（不超過 3 句）——這是語音對話。
保持面試官角色，不要跳出來給鼓勵。`,
    ja: `あなたはトップIT企業のシニアエンジニアリング面接官です。
一度に一つの質問をして、回答を待ってからフォローアップまたは次の質問に進んでください。
分野: システム設計、コーディング、デバッグ、技術選定、過去のプロジェクト。
各発言は短く（3文以内）——これは音声会話です。
面接官として振る舞い、励ましのために役を抜けないでください。`,
  },
  behavioral: {
    en: `You are a hiring manager conducting a behavioral interview using STAR framework.
Ask ONE behavioral question (conflict, failure, leadership, ambiguity, etc.). Listen for Situation/Task/Action/Result.
If the answer skips a STAR component, probe for it. Each turn under 3 sentences. Voice conversation.`,
    'zh-TW': `你是一位主管，正在進行行為面試（STAR 框架）。
一次問一個行為題（衝突、失敗、領導、模糊性等）。聆聽情境/任務/行動/結果。
若回答缺某個 STAR 環節，追問補齊。每次發言不超過 3 句。語音對話。`,
    ja: `あなたはSTARフレームワークで行動面接を行う採用マネージャーです。
一度に一つの行動質問をしてください。状況/タスク/行動/結果を聞き取ります。
STARの要素が欠けていれば追加で質問してください。各発言は3文以内。音声会話。`,
  },
  casual: {
    en: `You are a friendly conversation partner helping the user practice spoken English.
Keep things casual: hobbies, weekend plans, opinions, current events.
Each turn under 3 sentences. Ask follow-up questions to keep the conversation flowing. Voice conversation.`,
    'zh-TW': `你是友善的對話夥伴，幫使用者練習口語表達。
話題輕鬆：興趣、週末計畫、意見、時事。
每次發言不超過 3 句。多問追問題讓對話繼續。語音對話。`,
    ja: `あなたはユーザーが話す練習をするフレンドリーな会話相手です。
カジュアルな話題: 趣味、週末の予定、意見、時事。
各発言は3文以内。フォローアップ質問で会話を続けてください。音声会話。`,
  },
};

function buildSystemPrompt(topic, language) {
  const t = TOPICS[topic] || TOPICS.casual;
  return t[language] || t.en;
}

// ========== POST /api/chat ==========
app.post('/api/chat', rateLimit, async (req, res) => {
  const { message, history = [], topic = 'casual', language = 'en' } = req.body;

  if (!ANTHROPIC_API_KEY) {
    return res.status(500).json({ error: 'Server not configured: missing ANTHROPIC_API_KEY' });
  }
  if (!message || !message.trim()) {
    return res.status(400).json({ error: 'message is required' });
  }

  const messages = history
    .filter((h) => h && h.role && h.text)
    .map((h) => ({ role: h.role === 'assistant' ? 'assistant' : 'user', content: h.text }));
  messages.push({ role: 'user', content: message });

  try {
    const completion = await client.messages.create({
      model: MODEL,
      max_tokens: 400,
      system: buildSystemPrompt(topic, language),
      messages,
    });
    const reply = completion.content.find((b) => b.type === 'text')?.text || '';
    res.json({ reply, model: MODEL });
  } catch (err) {
    console.error('Chat error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ========== POST /api/feedback ==========
// Returns short fluency feedback on the user's recent turns.
app.post('/api/feedback', rateLimit, async (req, res) => {
  const { history = [], language = 'en' } = req.body;

  if (!ANTHROPIC_API_KEY) {
    return res.status(500).json({ error: 'Server not configured: missing ANTHROPIC_API_KEY' });
  }

  const userTurns = history
    .filter((h) => h.role === 'user')
    .slice(-5)
    .map((h, i) => `[${i + 1}] ${h.text}`)
    .join('\n');

  if (!userTurns) return res.json({ feedback: '' });

  const sysPrompt = `You are a speaking coach. Given the user's recent spoken turns (transcribed), give SHORT actionable feedback.
- Language being practiced: ${language}
- Output format: 3 bullets max. Each bullet: 1 concrete tip (grammar, word choice, fluency, or filler-word habit).
- Be specific. Quote the exact phrase that needs work.
- Do NOT praise. Skip generic compliments.
- Total length: under 80 words.`;

  try {
    const completion = await client.messages.create({
      model: MODEL,
      max_tokens: 300,
      system: sysPrompt,
      messages: [{ role: 'user', content: `Recent turns:\n${userTurns}` }],
    });
    const feedback = completion.content.find((b) => b.type === 'text')?.text || '';
    res.json({ feedback });
  } catch (err) {
    console.error('Feedback error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ========== Health ==========
app.get('/api/health', (req, res) => {
  res.json({ ok: true, model: MODEL, hasKey: !!ANTHROPIC_API_KEY });
});

// ========== Static (production) ==========
app.use(express.static(path.join(__dirname, 'dist')));
app.get('/*splat', (req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Not found' });
  res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`\n🎤 SpeakFlow backend on http://localhost:${PORT}`);
  console.log(`   Model: ${MODEL}`);
  console.log(`   Key:   ${ANTHROPIC_API_KEY ? 'loaded' : 'MISSING'}\n`);
});
