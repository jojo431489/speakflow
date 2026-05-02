async function postJson(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

export function sendChat({ message, history, topic, language }) {
  return postJson('/api/chat', { message, history, topic, language });
}

export function getFeedback({ history, language }) {
  return postJson('/api/feedback', { history, language });
}

export function checkHealth() {
  return fetch('/api/health').then((r) => r.json()).catch(() => ({ ok: false }));
}
