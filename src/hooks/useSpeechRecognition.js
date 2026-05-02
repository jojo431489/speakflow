import { useEffect, useRef, useState, useCallback } from 'react';

/**
 * Web Speech API recognition hook.
 * Returns: { listening, interim, finalText, start, stop, supported, error }
 */
export function useSpeechRecognition(language = 'en-US') {
  const recognitionRef = useRef(null);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [finalText, setFinalText] = useState('');
  const [error, setError] = useState(null);

  const supported =
    typeof window !== 'undefined' &&
    (window.SpeechRecognition || window.webkitSpeechRecognition);

  useEffect(() => {
    if (!supported) return;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const r = new SR();
    r.continuous = true;
    r.interimResults = true;
    r.lang = language;

    r.onresult = (event) => {
      let interimText = '';
      let finalChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalChunk += transcript;
        else interimText += transcript;
      }
      if (finalChunk) {
        setFinalText((prev) => (prev ? prev + ' ' : '') + finalChunk.trim());
      }
      setInterim(interimText);
    };

    r.onerror = (e) => {
      setError(e.error || 'speech_error');
      setListening(false);
    };

    r.onend = () => {
      setListening(false);
      setInterim('');
    };

    recognitionRef.current = r;
    return () => {
      try { r.stop(); } catch { /* noop */ }
    };
  }, [language, supported]);

  const start = useCallback(() => {
    if (!recognitionRef.current) return;
    setError(null);
    setFinalText('');
    setInterim('');
    try {
      recognitionRef.current.start();
      setListening(true);
    } catch (e) {
      setError(e.message);
    }
  }, []);

  const stop = useCallback(() => {
    if (!recognitionRef.current) return;
    try { recognitionRef.current.stop(); } catch { /* noop */ }
    setListening(false);
  }, []);

  const reset = useCallback(() => {
    setFinalText('');
    setInterim('');
    setError(null);
  }, []);

  return { listening, interim, finalText, start, stop, reset, supported, error };
}
