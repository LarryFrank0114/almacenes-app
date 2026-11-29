// frontend/src/lib/jarvis/speech.js

// ✅ NUEVO: Buscar voz masculina (Jorge, Diego, Carlos)
function getBestMaleVoice(voices) {
  // 1. Buscar las voces de hombre que descargaste
  let maleVoice = voices.find(v => 
    v.lang.startsWith('es') && 
    (v.name.includes('Jorge') || v.name.includes('Diego') || v.name.includes('Carlos'))
  );
  
  // 2. Si no encuentra, buscar cualquier voz en español
  if (!maleVoice) maleVoice = voices.find(v => v.lang.startsWith('es'));
  
  // 3. Fallback: inglés británico (como el JARVIS original)
  if (!maleVoice) maleVoice = voices.find(v => v.lang === 'en-GB');
  
  // 4. Último recurso
  if (!maleVoice) maleVoice = voices[0];
  
  return maleVoice;
}

export function unlockSpeech() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    window.speechSynthesis.speak(u);
  } catch (e) {}
}

function getVoicesAsync() {
  return new Promise((resolve) => {
    let voices = window.speechSynthesis.getVoices();
    if (voices.length > 0) {
      resolve(voices);
      return;
    }
    let resolved = false;
    const timer = setTimeout(() => {
      if (!resolved) {
        resolved = true;
        resolve(window.speechSynthesis.getVoices());
      }
    }, 1000);

    window.speechSynthesis.onvoiceschanged = () => {
      if (!resolved) {
        resolved = true;
        clearTimeout(timer);
        resolve(window.speechSynthesis.getVoices());
      }
    };
  });
}

export async function speak(text) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try { window.speechSynthesis.cancel(); } catch (e) {}
  
  const voices = await getVoicesAsync();
  const utterance = new SpeechSynthesisUtterance(text);
  const selectedVoice = getBestMaleVoice(voices);
  
  if (selectedVoice) utterance.voice = selectedVoice;
  utterance.rate = 1.0;
  utterance.pitch = 0.85; // Un poco más grave para sonar como JARVIS
  utterance.volume = 1.0;
  
  window.speechSynthesis.speak(utterance);
}

export function speakAsync(text) {
  return new Promise(async (resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve();
      return;
    }
    try { window.speechSynthesis.cancel(); } catch (e) {}
    
    const voices = await getVoicesAsync();
    const utterance = new SpeechSynthesisUtterance(text);
    const selectedVoice = getBestMaleVoice(voices);
    
    if (selectedVoice) utterance.voice = selectedVoice;
    utterance.rate = 1.0;
    utterance.pitch = 0.85;
    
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
  if (!recognition) return null;
  recognition.onstart = onStart;
  recognition.onresult = onResult;
  recognition.onerror = onError;
  recognition.onend = onEnd;
  return recognition;
}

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

export function isIOS() {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua) 
    || (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
}