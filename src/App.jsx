import { useEffect, useRef, useState } from 'react';
import { useSpeechRecognition } from './hooks/useSpeechRecognition';
import { useSpeechSynthesis } from './hooks/useSpeechSynthesis';
import { sendChat, getFeedback, checkHealth } from './api';
import './App.css';

const TOPICS = [
  { id: 'tech_interview', label: 'Technical Interview' },
  { id: 'behavioral', label: 'Behavioral (STAR)' },
  { id: 'casual', label: 'Casual Chat' },
];

const LANGUAGES = [
  { id: 'en', label: 'English', sttCode: 'en-US' },
  { id: 'zh-TW', label: '繁體中文', sttCode: 'zh-TW' },
  { id: 'ja', label: '日本語', sttCode: 'ja-JP' },
];

export default function App() {
  const [topic, setTopic] = useState('tech_interview');
  const [language, setLanguage] = useState('en');
  const [history, setHistory] = useState([]);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [serverStatus, setServerStatus] = useState(null);
  const transcriptEndRef = useRef(null);

  const langCfg = LANGUAGES.find((l) => l.id === language) || LANGUAGES[0];
  const stt = useSpeechRecognition(langCfg.sttCode);
  const tts = useSpeechSynthesis();

  useEffect(() => {
    checkHealth().then(setServerStatus);
  }, []);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [history, feedback]);

  async function handleSubmit() {
    const message = stt.finalText.trim();
    if (!message || busy) return;

    const newUserTurn = { role: 'user', text: message };
    const updatedHistory = [...history, newUserTurn];
    setHistory(updatedHistory);
    stt.reset();
    setBusy(true);

    try {
      const { reply } = await sendChat({
        message,
        history,
        topic,
        language,
      });
      const assistantTurn = { role: 'assistant', text: reply };
      setHistory([...updatedHistory, assistantTurn]);
      tts.speak(reply, langCfg.sttCode);
    } catch (e) {
      setHistory([...updatedHistory, { role: 'assistant', text: `[error] ${e.message}` }]);
    } finally {
      setBusy(false);
    }
  }

  async function handleFeedback() {
    if (busy) return;
    setBusy(true);
    try {
      const { feedback: fb } = await getFeedback({ history, language });
      setFeedback(fb);
    } catch (e) {
      setFeedback(`[error] ${e.message}`);
    } finally {
      setBusy(false);
    }
  }

  function handleReset() {
    stt.stop();
    tts.cancel();
    setHistory([]);
    setFeedback('');
  }

  function toggleMic() {
    if (stt.listening) stt.stop();
    else {
      tts.cancel();
      stt.start();
    }
  }

  if (!stt.supported) {
    return (
      <div className="app">
        <div className="warning">
          <h2>Browser not supported</h2>
          <p>SpeakFlow needs the Web Speech API. Please use Chrome, Edge, or Safari.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="app">
      <header>
        <h1>🎤 SpeakFlow</h1>
        <p className="tagline">Voice-driven speaking practice with real-time AI feedback.</p>
      </header>

      <section className="controls">
        <label>
          Topic
          <select value={topic} onChange={(e) => setTopic(e.target.value)} disabled={busy}>
            {TOPICS.map((t) => (
              <option key={t.id} value={t.id}>{t.label}</option>
            ))}
          </select>
        </label>
        <label>
          Language
          <select value={language} onChange={(e) => setLanguage(e.target.value)} disabled={busy}>
            {LANGUAGES.map((l) => (
              <option key={l.id} value={l.id}>{l.label}</option>
            ))}
          </select>
        </label>
      </section>

      <section className="conversation">
        {history.length === 0 && (
          <div className="hint">Press the mic, speak your turn, then submit. The AI replies in voice.</div>
        )}
        {history.map((h, i) => (
          <div key={i} className={`turn turn-${h.role}`}>
            <div className="role">{h.role === 'user' ? 'You' : 'AI'}</div>
            <div className="text">{h.text}</div>
          </div>
        ))}
        {feedback && (
          <div className="turn turn-feedback">
            <div className="role">Coach Feedback</div>
            <div className="text">{feedback}</div>
          </div>
        )}
        <div ref={transcriptEndRef} />
      </section>

      <section className="live">
        <div className="live-text">
          {stt.finalText && <span className="final">{stt.finalText}</span>}
          {stt.interim && <span className="interim"> {stt.interim}</span>}
          {!stt.finalText && !stt.interim && (
            <span className="placeholder">Tap the mic and start speaking…</span>
          )}
        </div>
      </section>

      <section className="actions">
        <button
          className={`mic ${stt.listening ? 'listening' : ''}`}
          onClick={toggleMic}
          disabled={busy}
          aria-label="Toggle microphone"
        >
          {stt.listening ? '⏹ Stop' : '🎤 Mic'}
        </button>
        <button onClick={handleSubmit} disabled={busy || !stt.finalText.trim()}>
          {busy ? 'Thinking…' : 'Send →'}
        </button>
        <button onClick={handleFeedback} disabled={busy || history.filter((h) => h.role === 'user').length < 2}>
          Coach Me
        </button>
        <button onClick={handleReset} disabled={busy} className="ghost">
          Reset
        </button>
      </section>

      <footer>
        <span className={serverStatus?.ok ? 'ok' : 'bad'}>
          {serverStatus?.ok ? `● ${serverStatus.model}` : '● offline'}
        </span>
        {stt.error && <span className="err">{stt.error}</span>}
        {tts.speaking && <span className="speaking">🔊 speaking…</span>}
      </footer>
    </div>
  );
}
