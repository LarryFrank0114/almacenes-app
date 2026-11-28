// frontend/src/lib/jarvis/speech.js
// Utilidades de voz para JARVIS (speak + setup de reconocimiento)

export function speak(text) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  // Cancelar cualquier utterance previa para evitar solapamientos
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

export function setupRecognition({ onStart, onResult, onError, onEnd }) {
  if (typeof window === 'undefined') return null;
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    console.warn('El navegador no soporta reconocimiento de voz.');
    return null;
  }
  const recognition = new SpeechRecognition();
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.lang = 'es-PE';
  recognition.maxAlternatives = 5; // ✅ NUEVO: 5 alternativas para tolerar voz baja

  // ✅ NUEVO: intentar subir sensibilidad (no estandarizado, pero ayuda en Chrome)
  try {
    recognition.audioCapture = true;
    recognition.volume = 2.0;
  } catch (e) {}

  recognition.onstart = onStart;
  recognition.onresult = onResult;
  recognition.onerror = onError;
  recognition.onend = onEnd;
  return recognition;
}