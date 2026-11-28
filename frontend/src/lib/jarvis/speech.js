// frontend/src/lib/jarvis/speech.js
// Utilidades de voz para JARVIS

export function speak(text) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try { window.speechSynthesis.cancel(); } catch (e) {}
  const utterance = new SpeechSynthesisUtterance(text);
  const voices = window.speechSynthesis.getVoices();
  let selectedVoice = voices.find(v => v.lang === 'es-ES' && v.name.includes('Google'));
  if (!selectedVoice) selectedVoice = voices.find(v => v.lang === 'es-ES');
  if (!selectedVoice) selectedVoice = voices.find(v => v.lang === 'en-GB');
  if (!selectedVoice) selectedVoice = voices[0];
  if (selectedVoice) utterance.voice = selectedVoice;
  utterance.rate = 1.0;
  utterance.pitch = 0.9;
  window.speechSynthesis.speak(utterance);
}

function buildRecognition() {
  if (typeof window === 'undefined') return null;
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) return null;
  const recognition = new SpeechRecognition();
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.lang = 'es-PE';
  recognition.maxAlternatives = 5;
  try {
    recognition.audioCapture = true;
    recognition.volume = 2.0;
  } catch (e) {}
  return recognition;
}

export function setupRecognition({ onStart, onResult, onError, onEnd }) {
  const recognition = buildRecognition();
  if (!recognition) {
    console.warn('El navegador no soporta reconocimiento de voz.');
    return null;
  }
  recognition.onstart = onStart;
  recognition.onresult = onResult;
  recognition.onerror = onError;
  recognition.onend = onEnd;
  return recognition;
}

// ✅ NUEVO: reconocimiento pasivo continuo para wake word "Jarvis"
// Detecta la palabra "Jarvis" y llama a onWake para activar el modo activo.
export function setupPassiveRecognition({ onWake, onError, onStatusChange }) {
  const recognition = buildRecognition();
  if (!recognition) return null;

  recognition.continuous = true;
  recognition.interimResults = true; // necesitamos interim para detectar rápido

  let stopped = false;
  let restartTimer = null;

  const triggerWake = () => {
    if (stopped) return;
    onStatusChange?.('wake_detected');
    // Pausa el pasivo mientras el activo escucha
    try { recognition.stop(); } catch (e) {}
    onWake?.();
  };

  recognition.onresult = (event) => {
    // Revisar todos los resultados (finales e interim)
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const transcript = event.results[i][0].transcript.toLowerCase();
      if (/\bjarvis\b/.test(transcript)) {
        triggerWake();
        return;
      }
    }
  };

  recognition.onerror = (event) => {
    // 'no-speech' y 'aborted' son normales en continuo
    if (event.error === 'no-speech' || event.error === 'aborted') return;
    onError?.(event);
  };

  recognition.onend = () => {
    if (stopped) {
      onStatusChange?.('stopped');
      return;
    }
    // Chrome corta el continuo cada ~60s. Reiniciar automáticamente.
    restartTimer = setTimeout(() => {
      if (!stopped) {
        try { recognition.start(); } catch (e) {}
      }
    }, 400);
  };

  return {
    start: () => {
      stopped = false;
      try { recognition.start(); } catch (e) {}
      onStatusChange?.('listening');
    },
    stop: () => {
      stopped = true;
      if (restartTimer) clearTimeout(restartTimer);
      try { recognition.stop(); } catch (e) {}
      onStatusChange?.('stopped');
    },
  };
}