'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/router';
import { FiMic, FiMicOff, FiX, FiPower, FiInfo, FiTrash2 } from 'react-icons/fi';
import { speak, speakAsync, unlockSpeech, setupPassiveRecognition, isIOS } from '../../lib/jarvis/speech';
import { 
  procesarComandoIA, 
  transcribirConWhisper, // ✅ Importamos Whisper
  actionStockProducto, 
  actionTotalProductos, 
  actionMovimientosRango, 
  actionStockBajo, 
  actionMovimientosCategoria, 
  actionStockPorAlmacen, 
  actionTopProductos, 
  actionPrecioProducto,
  actionUltimoMovimiento,
  actionQuienSoy,
  actionCategoriaProductos,
  actionNav, 
  actionSaludo, 
  actionProactiveGreeting, 
  prepareMovSalida, 
  prepareMovEntrada, 
  executeMovimiento, 
  cancelMovimiento 
} from '../../lib/jarvis/actions';
import { setPendingAction, getPendingAction, clearPendingAction, hasPendingAction } from '../../lib/jarvis/executor';
import { loadHistory, saveHistory, clearHistory } from '../../lib/jarvis/history';
import { useAuth } from '../../hooks/useAuth';
import { responses } from '../../lib/jarvis/responses';

const QUICK_CHIPS = [
  { label: '🔍 Stock bajo', cmd: 'léeme los productos con stock bajo' },
  { label: '📊 Movs. hoy', cmd: 'qué movimientos hubo hoy' },
  { label: '📅 Movs. semana', cmd: 'qué movimientos hubo esta semana' },
  { label: '🏆 Top 5 stock', cmd: 'léeme los 5 productos con más stock' },
  { label: '📦 Total', cmd: 'cuántos productos hay en total' },
];

export default function Jarvis() {
  const router = useRouter();
  const { isAdmin, user } = useAuth();

  const [isListening, setIsListening] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [isProcessing, setIsProcessing] = useState(false);

  const [wakeEnabled, setWakeEnabled] = useState(false);
  const [wakeStatus, setWakeStatus] = useState('stopped');
  const [isIOSDevice, setIsIOSDevice] = useState(false);

  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const passiveRef = useRef(null);
  const wakeEnabledRef = useRef(false);
  const greetedRef = useRef(false);

  const addMessage = useCallback((sender, text) => {
    setMessages(prev => [...prev, { sender, text, id: Date.now() + Math.random() }]);
  }, []);

  useEffect(() => {
    const saved = loadHistory();
    if (saved.length > 0) setMessages(saved);
    setIsIOSDevice(isIOS());
  }, []);

  useEffect(() => {
    if (router.isReady && router.query.jarvis === 'true') {
      setIsOpen(true);
    }
  }, [router.isReady, router.query.jarvis]);

  useEffect(() => {
    if (messages.length > 0) saveHistory(messages);
  }, [messages]);

  useEffect(() => {
    if (isOpen && !greetedRef.current && messages.length === 0) {
      greetedRef.current = true;
      (async () => {
        const res = await actionProactiveGreeting();
        addMessage('Jarvis', res.text);
        speak(res.text);
      })();
    }
  }, [isOpen, messages.length, addMessage]);

  // ✅ NUEVO: Función para grabar audio y enviar a Whisper
  const startRecording = async () => {
    try {
      unlockSpeech();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorderRef.current = new MediaRecorder(stream);
      audioChunksRef.current = [];

      mediaRecorderRef.current.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorderRef.current.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        addMessage('Sistema', 'Procesando audio...');
        setIsProcessing(true);

        const textoTranscrito = await transcribirConWhisper(audioBlob);
        
        if (textoTranscrito) {
          addMessage('Tú', textoTranscrito);
          await handleCommand(textoTranscrito);
        } else {
          addMessage('Sistema', 'No se pudo entender el audio.');
        }
        
        setIsProcessing(false);
        // Detener los tracks del micrófono para liberar el hardware
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorderRef.current.start();
      setIsListening(true);
      addMessage('Sistema', 'Grabando...');
    } catch (err) {
      console.error('Error al acceder al micrófono:', err);
      addMessage('Sistema', 'Error al acceder al micrófono.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
      setIsListening(false);
    }
  };

  // (El resto de useEffect para el modo pasivo se mantiene igual)
  useEffect(() => {
    wakeEnabledRef.current = wakeEnabled;
    if (isIOSDevice && wakeEnabled) {
      setWakeEnabled(false);
      return;
    }
    if (wakeEnabled) {
      if (!passiveRef.current) {
        passiveRef.current = setupPassiveRecognition({
          onWake: async () => {
            addMessage('Sistema', 'Wake word detectada. Escuchando comando...');
            if (passiveRef.current) passiveRef.current.stop();
            await speakAsync('Le escucho, señor.');
            // ✅ En lugar de abrir el reconocimiento nativo, empezamos a grabar
            setTimeout(() => startRecording(), 1000); 
          },
          onError: (event) => console.error('Error wake:', event.error),
          onStatusChange: (status) => setWakeStatus(status),
        });
      }
      try { passiveRef.current?.start(); } catch (e) {}
    } else {
      try { passiveRef.current?.stop(); } catch (e) {}
      setWakeStatus('stopped');
    }
  }, [wakeEnabled, isIOSDevice, addMessage]);

  const handleCommand = async (text, parsed = null) => {
    if (isProcessing) return;
    // ... (El resto de handleCommand se mantiene igual que antes)
    // ... (Copia la lógica de handleCommand que ya tenías)
  };

  const toggleWake = () => {
    // ... (Igual que antes)
  };

  const handleClearHistory = () => {
    // ... (Igual que antes)
  };

  return (
    <>
      {/* ... (El JSX del botón flotante y el panel se mantiene igual, solo cambia el botón del micro) */}
      
      {/* En la sección de controles, cambia el onClick del botón del micro: */}
      <div className="p-4 border-t border-white/10 bg-black/40 flex justify-center items-center gap-3">
        <button
          onClick={isListening ? stopRecording : startRecording}
          disabled={isProcessing}
          className={`p-4 rounded-full transition-all ${
            isListening ? 'bg-red-500/20 text-red-400 animate-pulse'
            : isProcessing ? 'bg-gray-700/50 text-gray-500 cursor-wait'
            : 'bg-neon-blue/20 text-neon-blue hover:bg-neon-blue/30'
          }`}
          title="Hablar"
        >
          {isListening ? <FiMicOff className="w-8 h-8" /> : <FiMic className="w-8 h-8" />}
        </button>
        {/* ... (El botón de wake word se mantiene) */}
      </div>
    </>
  );
}