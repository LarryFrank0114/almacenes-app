// frontend/src/lib/jarvis/speech.js
// Utilidades de voz para JARVIS

// ✅ Buscar voz masculina de forma agresiva (Windows, iOS, Android)
function getBestMaleVoice(voices) {
  const maleNames = ['jorge', 'raul', 'diego', 'carlos', 'pablo', 'enrique', 'juan', 'male'];
  
  // 1. Buscar nombres exactos de voces masculinas conocidas en español
  let maleVoice = voices.find(v => 
    v.lang.startsWith('es') && 
    maleNames.some(name => v.name.toLowerCase().includes(name))
  );
  
  // 2. Si no, cualquier voz que diga "Male" o "Hombre"
  if (!maleVoice) {
    maleVoice = voices.find(v => 
      v.name.toLowerCase().includes('male') || 
      v.name.toLowerCase().includes('hombre')
    );
  }

  // 3. Si no, cualquier voz en español
  if (!maleVoice) {
    maleVoice = voices.find(v => v.lang.startsWith('es'));
  }

  // 4. Fallback a inglés británico (JARVIS original)
  if (!maleVoice) {
    maleVoice = voices.find(v => v.lang === 'en-GB');
  }

  // 5. Último recurso: la primera voz que haya
  if (!maleVoice) maleVoice = voices[0];
  
  // ✅ Log para que verifiques en consola qué voz se eligió
  console.log('🗣️ Voz seleccionada:', maleVoice?.name, maleVoice?.lang); 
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

// frontend/src/lib/jarvis/speech.js (Solo la función speak)
export async function speak(text) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  
  // ✅ Cancelar cualquier voz que esté sonando en este momento
  try { window.speechSynthesis.cancel(); } catch (e) {}
  
  const voices = await getVoicesAsync();
  const utterance = new SpeechSynthesisUtterance(text);
  const selectedVoice = getBestMaleVoice(voices);
  
  if (selectedVoice) utterance.voice = selectedVoice;
  utterance.rate = 1.0;
  utterance.pitch = 0.85;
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

// ✅ Reconocimiento pasivo con liberación de hardware para Windows
export function setupPassiveRecognition({ onWake, onError, onStatusChange }) {
  const recognition = buildRecognition();
  if (!recognition) return null;

  recognition.continuous = true;
  recognition.interimResults = true;

  let stopped = false;
  let restartTimer = null;
  let isStarting = false;

  const triggerWake = async () => {
    if (stopped) return;
    onStatusChange?.('wake_detected');
    try { recognition.stop(); } catch (e) {}
    
    // ✅ TRUCO: Pedir el micrófono explícitamente y cerrarlo para liberar el hardware
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(track => track.stop());
    } catch (e) {
      console.warn('No se pudo liberar el micrófono', e);
    }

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
    if (event.error === 'aborted' || event.error === 'no-speech') {
      return;
    }
    onError?.(event);
  };

  recognition.onend = () => {
    isStarting = false;
    if (stopped) {
      onStatusChange?.('stopped');
      return;
    }
    // ✅ Esperar 500ms (medio segundo) para dar tiempo a Windows a liberar el micro
    restartTimer = setTimeout(() => {
      if (!stopped && !isStarting) {
        isStarting = true;
        try { recognition.start(); } catch (e) {}
      }
    }, 500);
  };

  return {
    start: () => {
      stopped = false;
      if (!isStarting) {
        isStarting = true;
        try { recognition.start(); } catch (e) {}
      }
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