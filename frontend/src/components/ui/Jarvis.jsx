'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/router';
import { FiMic, FiMicOff, FiX, FiPower, FiInfo, FiTrash2 } from 'react-icons/fi';
import { speak, speakAsync, setupRecognition, setupPassiveRecognition, isIOS } from '../../lib/jarvis/speech';
import { parseCommand } from '../../lib/jarvis/intents';
import {
  actionStockProducto,
  actionTotalProductos,
  actionMovimientosRango,
  actionStockBajo,
  actionMovimientosCategoria,
  actionStockPorAlmacen,
  actionTopProductos,
  actionNav,
  actionSaludo,
  actionProactiveGreeting,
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
  const [transcript, setTranscript] = useState('');
  const [messages, setMessages] = useState([]);
  const [isProcessing, setIsProcessing] = useState(false);

  const [wakeEnabled, setWakeEnabled] = useState(false);
  const [wakeStatus, setWakeStatus] = useState('stopped');
  const [isIOSDevice, setIsIOSDevice] = useState(false);

  const recognitionRef = useRef(null);
  const passiveRef = useRef(null);
  const wakeEnabledRef = useRef(false);
  const greetedRef = useRef(false);

  const addMessage = useCallback((sender, text) => {
    setMessages(prev => [...prev, { sender, text, id: Date.now() + Math.random() }]);
  }, []);

  // ✅ Cargar historial al montar
  useEffect(() => {
    const saved = loadHistory();
    if (saved.length > 0) setMessages(saved);
    setIsIOSDevice(isIOS());
  }, []);

  // ✅ Guardar historial cada vez que cambia
  useEffect(() => {
    if (messages.length > 0) saveHistory(messages);
  }, [messages]);

  // ✅ Saludo proactivo al abrir (una sola vez por sesión)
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

  // ============ RECONOCIMIENTO ACTIVO ============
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
        if (event.error === 'aborted') {
          addMessage('Sistema', 'Micrófono interrumpido, intente de nuevo.');
        } else if (event.error === 'no-speech') {
          addMessage('Sistema', 'No se detectó voz.');
        } else {
          addMessage('Sistema', `Error: ${event.error}`);
        }
      },
      onEnd: () => {
        setIsListening(false);
        if (!isIOSDevice && wakeEnabledRef.current && passiveRef.current) {
          setTimeout(() => {
            try { passiveRef.current.start(); } catch (e) {}
          }, 600);
        }
      },
    });
  }, [addMessage, isIOSDevice]);

  // ============ WAKE WORD ============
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
            await speakAsync('Le escucho, señor.');
            setTimeout(() => {
              if (recognitionRef.current) {
                try { recognitionRef.current.start(); } catch (e) {}
              }
            }, isIOSDevice ? 2000 : 300);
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
  }, [wakeEnabled, isIOSDevice, addMessage]);

  // ============ HANDLER CENTRAL ============
  const handleCommand = async (text, parsed = null) => {
    if (isProcessing) return;
    setIsProcessing(true);
    const { intent, entities } = parsed || parseCommand(text);
    let result = { text: '', route: '' };

    try {
      switch (intent) {
        case 'MOV_SALIDA': {
          if (!isAdmin()) {
            result = { text: 'Lo siento, señor. Solo los administradores pueden registrar movimientos.' };
            break;
          }
          const prep = await prepareMovSalida(entities);
          if (prep.type === 'pending') setPendingAction(prep.pendingAction);
          result = { text: prep.text };
          break;
        }
        case 'MOV_ENTRADA': {
          if (!isAdmin()) {
            result = { text: 'Lo siento, señor. Solo los administradores pueden registrar movimientos.' };
            break;
          }
          const prep = await prepareMovEntrada(entities);
          if (prep.type === 'pending') setPendingAction(prep.pendingAction);
          result = { text: prep.text };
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
        case 'STOCK_PRODUCTO':
          result = await actionStockProducto(entities);
          break;
        case 'TOTAL_PRODUCTOS':
          result = await actionTotalProductos();
          break;
        case 'MOVIMIENTOS_RANGO':
          result = await actionMovimientosRango(entities);
          break;
        case 'STOCK_BAJO':
          result = await actionStockBajo();
          break;
        case 'MOVIMIENTOS_CATEGORIA':
          result = await actionMovimientosCategoria(entities);
          break;
        case 'STOCK_POR_ALMACEN':
          result = await actionStockPorAlmacen(entities);
          break;
        case 'TOP_PRODUCTOS':
          result = await actionTopProductos(entities);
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
    if (isIOSDevice) {
      addMessage('Sistema', 'La escucha pasiva no está disponible en iOS. Use el botón del micrófono.');
      return;
    }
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

  const handleClearHistory = () => {
    clearHistory();
    setMessages([]);
    greetedRef.current = false;
  };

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
        <div className="fixed bottom-24 right-6 z-50 w-80 md:w-96 glass rounded-2xl border border-neon-blue/30 shadow-2xl overflow-hidden flex flex-col max-h-[560px]">
          {/* Header */}
          <div className="flex justify-between items-center p-4 border-b border-white/10 bg-black/40">
            <h3 className="text-white font-semibold flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-neon-green animate-pulse"></span>
              JARVIS
              {wakeEnabled && !isIOSDevice && (
                <span className="text-xs text-neon-blue ml-2">
                  {wakeStatus === 'listening' ? '🎙️ Pasivo activo' : wakeStatus === 'wake_detected' ? '⚡ Activado' : ''}
                </span>
              )}
            </h3>
            <div className="flex items-center gap-2">
              <button
                onClick={handleClearHistory}
                className="text-gray-500 hover:text-red-400 transition-colors"
                title="Limpiar historial"
              >
                <FiTrash2 className="w-4 h-4" />
              </button>
              <button onClick={() => setIsOpen(false)} className="text-gray-400 hover:text-white">
                <FiX className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Mensajes */}
          <div className="flex-1 p-4 overflow-y-auto space-y-3">
            {messages.length === 0 && (
              <p className="text-gray-400 text-sm text-center">
                {isIOSDevice
                  ? 'Presiona el micrófono o escribe un comando.'
                  : 'Presiona el micrófono, escribe un comando, o activa la escucha pasiva con "Jarvis".'}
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

          {/* ✅ Chips de comandos rápidos */}
          <div className="px-4 pb-2 flex flex-wrap gap-1.5">
            {QUICK_CHIPS.map(chip => (
              <button
                key={chip.label}
                onClick={() => {
                  addMessage('Tú', chip.cmd);
                  handleCommand(chip.cmd);
                }}
                disabled={isProcessing}
                className="text-xs px-2.5 py-1 rounded-full bg-neon-blue/10 text-neon-blue border border-neon-blue/30 hover:bg-neon-blue/20 transition-colors disabled:opacity-50"
              >
                {chip.label}
              </button>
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

            {!isIOSDevice ? (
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
            ) : (
              <div
                className="p-3 rounded-full bg-white/5 text-gray-500 cursor-help"
                title="La escucha pasiva no está disponible en iOS. Use el botón del micrófono."
              >
                <FiInfo className="w-6 h-6" />
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}