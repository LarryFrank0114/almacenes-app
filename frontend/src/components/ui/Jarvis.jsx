'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/router';
import { FiMic, FiMicOff, FiX, FiPower } from 'react-icons/fi';
import { speak, setupRecognition, setupPassiveRecognition } from '../../lib/jarvis/speech';
import { parseCommand } from '../../lib/jarvis/intents';
import {
  actionStockProducto,
  actionTotalProductos,
  actionMovimientosHoy,
  actionStockBajo,
  actionMovimientosCategoria,
  actionNav,
  actionSaludo,
  prepareMovSalida,
  prepareMovEntrada,
  executeMovimiento,
  cancelMovimiento,
} from '../../lib/jarvis/actions';
import {
  setPendingAction,
  getPendingAction,
  clearPendingAction,
  hasPendingAction,
} from '../../lib/jarvis/executor';
import { useAuth } from '../../hooks/useAuth';
import { responses } from '../../lib/jarvis/responses';

export default function Jarvis() {
  const router = useRouter();
  const { isAdmin, user } = useAuth();

  const [isListening, setIsListening] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [messages, setMessages] = useState([]);
  const [isProcessing, setIsProcessing] = useState(false);

  // ✅ Wake word
  const [wakeEnabled, setWakeEnabled] = useState(false);
  const [wakeStatus, setWakeStatus] = useState('stopped'); // stopped | listening | wake_detected

  const recognitionRef = useRef(null);
  const passiveRef = useRef(null);
  const wakeEnabledRef = useRef(false);

  const addMessage = useCallback((sender, text) => {
    setMessages(prev => [...prev, { sender, text, id: Date.now() + Math.random() }]);
  }, []);

  // ============ RECONOCIMIENTO ACTIVO (botón micrófono) ============
  useEffect(() => {
    recognitionRef.current = setupRecognition({
      onStart: () => {
        setIsListening(true);
        addMessage('Sistema', 'Escuchando...');
      },
      onResult: async (event) => {
        const alternatives = Array.from(event.results[0]).map(r => r.transcript);
        const text = alternatives[0];
        setTranscript(text);
        addMessage('Tú', text);

        let parsed = null;
        for (const alt of alternatives) {
          const p = parseCommand(alt);
          if (p.intent !== 'UNKNOWN') {
            parsed = { ...p, originalText: alt };
            break;
          }
        }
        if (!parsed) parsed = { intent: 'UNKNOWN', entities: {} };

        await handleCommand(text, parsed);
      },
      onError: (event) => {
        console.error('Error de reconocimiento:', event.error);
        setIsListening(false);
        addMessage('Sistema', `Error: ${event.error}`);
      },
      onEnd: () => {
        setIsListening(false);
        // Si wake está activo, reanudar el pasivo tras el activo
        if (wakeEnabledRef.current && passiveRef.current) {
          setTimeout(() => {
            try { passiveRef.current.start(); } catch (e) {}
          }, 600);
        }
      },
    });
  }, [addMessage]);

  // ============ WAKE WORD (escucha pasiva) ============
  useEffect(() => {
    wakeEnabledRef.current = wakeEnabled;
    if (wakeEnabled) {
      if (!passiveRef.current) {
        passiveRef.current = setupPassiveRecognition({
          onWake: () => {
            // Detener pasivo y activar micrófono activo
            addMessage('Sistema', 'Wake word detectada. Escuchando comando...');
            speak('Le escucho, señor.');
            setTimeout(() => {
              if (recognitionRef.current) {
                try { recognitionRef.current.start(); } catch (e) {}
              }
            }, 500);
          },
          onError: (event) => {
            console.error('Error wake:', event.error);
          },
          onStatusChange: (status) => setWakeStatus(status),
        });
      }
      try { passiveRef.current?.start(); } catch (e) {}
    } else {
      try { passiveRef.current?.stop(); } catch (e) {}
      setWakeStatus('stopped');
    }
  }, [wakeEnabled, addMessage]);

  // ============ HANDLER CENTRAL DE COMANDOS ============
  const handleCommand = async (text, parsed = null) => {
    if (isProcessing) return;
    setIsProcessing(true);
    const { intent, entities } = parsed || parseCommand(text);
    let result = { text: '', route: '' };

    try {
      switch (intent) {
        // === EJECUTOR ===
        case 'MOV_SALIDA': {
          if (!isAdmin()) {
            result = { text: 'Lo siento, señor. Solo los administradores pueden registrar movimientos.' };
            break;
          }
          const prep = await prepareMovSalida(entities);
          if (prep.type === 'pending') {
            setPendingAction(prep.pendingAction);
            result = { text: prep.text };
          } else {
            result = { text: prep.text };
          }
          break;
        }
        case 'MOV_ENTRADA': {
          if (!isAdmin()) {
            result = { text: 'Lo siento, señor. Solo los administradores pueden registrar movimientos.' };
            break;
          }
          const prep = await prepareMovEntrada(entities);
          if (prep.type === 'pending') {
            setPendingAction(prep.pendingAction);
            result = { text: prep.text };
          } else {
            result = { text: prep.text };
          }
          break;
        }
        case 'CONFIRMAR': {
          if (!hasPendingAction()) {
            result = { text: responses.sinPendiente() };
            break;
          }
          const pa = getPendingAction();
          result = await executeMovimiento(pa, user?.email);
          clearPendingAction();
          break;
        }
        case 'CANCELAR': {
          if (!hasPendingAction()) {
            result = { text: responses.sinPendiente() };
            break;
          }
          clearPendingAction();
          result = cancelMovimiento();
          break;
        }

        // === CONSULTAS ===
        case 'STOCK_PRODUCTO':
          result = await actionStockProducto(entities);
          break;
        case 'TOTAL_PRODUCTOS':
          result = await actionTotalProductos();
          break;
        case 'MOVIMIENTOS_HOY':
          result = await actionMovimientosHoy();
          break;
        case 'STOCK_BAJO':
          result = await actionStockBajo();
          break;
        case 'MOVIMIENTOS_CATEGORIA':
          result = await actionMovimientosCategoria(entities);
          break;
        case 'NAV':
          result = actionNav(entities);
          break;
        case 'SALUDO':
          result = actionSaludo();
          break;
        default:
          result = { text: responses.unknown() };
      }
    } catch (e) {
      console.error(e);
      result = { text: responses.error() };
    }

    addMessage('Jarvis', result.text);
    speak(result.text);

    if (result.route) {
      setTimeout(() => router.push(result.route), 1500);
    }

    setIsProcessing(false);
  };

  const startListening = () => {
    if (recognitionRef.current && !isListening) {
      setTranscript('');
      try { recognitionRef.current.start(); } catch (e) { console.error(e); }
    }
  };

  const stopListening = () => {
    if (recognitionRef.current && isListening) {
      recognitionRef.current.stop();
    }
  };

  const handleTextSubmit = (e) => {
    e.preventDefault();
    const input = e.target.elements.cmd;
    const val = input.value.trim();
    if (!val) return;
    addMessage('Tú', val);
    handleCommand(val);
    input.value = '';
  };

  const toggleWake = () => {
    const next = !wakeEnabled;
    setWakeEnabled(next);
    if (next) {
      speak(responses.wakeActivado());
      addMessage('Sistema', responses.wakeActivado());
    } else {
      speak(responses.wakeDesactivado());
      addMessage('Sistema', responses.wakeDesactivado());
    }
  };

  // ============ UI ============
  return (
    <>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="fixed bottom-6 right-6 z-50 p-4 rounded-full bg-gradient-to-r from-neon-blue to-neon-pink text-white shadow-lg hover:scale-110 transition-transform"
        title="Abrir Asistente de Voz"
      >
        <FiMic className="w-6 h-6" />
      </button>

      {isOpen && (
        <div className="fixed bottom-24 right-6 z-50 w-80 md:w-96 glass rounded-2xl border border-neon-blue/30 shadow-2xl overflow-hidden flex flex-col max-h-[520px]">
          {/* Header */}
          <div className="flex justify-between items-center p-4 border-b border-white/10 bg-black/40">
            <h3 className="text-white font-semibold flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-neon-green animate-pulse"></span>
              JARVIS
              {wakeEnabled && (
                <span className="text-xs text-neon-blue ml-2">
                  {wakeStatus === 'listening' ? '🎙️ Pasivo activo' : wakeStatus === 'wake_detected' ? '⚡ Activado' : ''}
                </span>
              )}
            </h3>
            <button onClick={() => setIsOpen(false)} className="text-gray-400 hover:text-white">
              <FiX className="w-5 h-5" />
            </button>
          </div>

          {/* Mensajes */}
          <div className="flex-1 p-4 overflow-y-auto space-y-3">
            {messages.length === 0 && (
              <p className="text-gray-400 text-sm text-center">
                Presiona el micrófono, escribe un comando, o activa la escucha pasiva con "Jarvis".
              </p>
            )}
            {messages.map((msg) => (
              <div key={msg.id} className={`flex ${msg.sender === 'Tú' ? 'justify-end' : 'justify-start'}`}>
                <div className={`p-2 rounded-lg text-sm max-w-[80%] ${
                  msg.sender === 'Tú'
                    ? 'bg-neon-blue/20 text-white'
                    : 'bg-white/10 text-gray-300'
                }`}>
                  <p className="text-xs text-gray-500 mb-1">{msg.sender}</p>
                  {msg.text}
                </div>
              </div>
            ))}
          </div>

          {/* Input texto */}
          <div className="px-4 pb-2">
            <form onSubmit={handleTextSubmit} className="flex gap-2">
              <input
                name="cmd"
                type="text"
                placeholder="Escribe un comando..."
                className="input-glass flex-1 text-sm"
                autoComplete="off"
              />
              <button type="submit" className="px-3 py-2 rounded-xl bg-neon-blue/20 text-neon-blue text-sm hover:bg-neon-blue/30 transition-colors">
                Enviar
              </button>
            </form>
          </div>

          {/* Controles */}
          <div className="p-4 border-t border-white/10 bg-black/40 flex justify-center items-center gap-3">
            <button
              onClick={isListening ? stopListening : startListening}
              disabled={isProcessing}
              className={`p-4 rounded-full transition-all ${
                isListening
                  ? 'bg-red-500/20 text-red-400 animate-pulse'
                  : isProcessing
                    ? 'bg-gray-700/50 text-gray-500 cursor-wait'
                    : 'bg-neon-blue/20 text-neon-blue hover:bg-neon-blue/30'
              }`}
              title="Hablar"
            >
              {isListening ? <FiMicOff className="w-8 h-8" /> : <FiMic className="w-8 h-8" />}
            </button>

            {/* ✅ Toggle Wake Word */}
            <button
              onClick={toggleWake}
              className={`p-3 rounded-full transition-all ${
                wakeEnabled
                  ? 'bg-neon-green/20 text-neon-green'
                  : 'bg-white/5 text-gray-400 hover:text-white'
              }`}
              title={wakeEnabled ? 'Desactivar escucha pasiva' : 'Activar escucha pasiva (di "Jarvis")'}
            >
              <FiPower className="w-6 h-6" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}