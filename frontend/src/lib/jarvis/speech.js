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

// ✅ NUEVO: variante que resuelve la promesa cuando termina de hablar
export function speakAsync(text) {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve();
      return;
    }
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
    utterance.onend = () => resolve();
    utterance.onerror = () => resolve();
    window.speechSynthesis.speak(utterance);
  });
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

// ✅ Reconocimiento pasivo continuo (wake word)
export function setupPassiveRecognition({ onWake, onError, onStatusChange }) {
  const recognition = buildRecognition();
  if (!recognition) return null;

  recognition.continuous = true;
  recognition.interimResults = true;

  let stopped = false;
  let restartTimer = null;

  const triggerWake = () => {
    if (stopped) return;
    onStatusChange?.('wake_detected');
    try { recognition.stop(); } catch (e) {}
    onWake?.();
  };

  recognition.onresult = (event) => {
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const transcript = event.results[i][0].transcript.toLowerCase();
      if (/\bjarvis\b/.test(transcript)) {
        triggerWake();
        return;
      }
    }
  };

  recognition.onerror = (event) => {
    if (event.error === 'no-speech' || event.error === 'aborted') return;
    onError?.(event);
  };

  recognition.onend = () => {
    if (stopped) {
      onStatusChange?.('stopped');
      return;
    }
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

// ✅ NUEVO: detección de iOS
export function isIOS() {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua) 
    || (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
}