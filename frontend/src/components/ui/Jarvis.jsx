'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/router';
import { FiMic, FiMicOff, FiX } from 'react-icons/fi';
import { speak, setupRecognition } from '../../lib/jarvis/speech';
import { parseCommand } from '../../lib/jarvis/intents';
import {
  actionStockProducto,
  actionTotalProductos,
  actionMovimientosHoy,
  actionStockBajo,
  actionMovimientosCategoria,
  actionNav,
  actionSaludo,
} from '../../lib/jarvis/actions';

export default function Jarvis() {
  const router = useRouter();
  const [isListening, setIsListening] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [messages, setMessages] = useState([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const recognitionRef = useRef(null);

  const addMessage = useCallback((sender, text) => {
    setMessages(prev => [...prev, { sender, text, id: Date.now() + Math.random() }]);
  }, []);

  useEffect(() => {
    recognitionRef.current = setupRecognition({
      onStart: () => {
        setIsListening(true);
        addMessage('Sistema', 'Escuchando...');
      },
      onResult: async (event) => {
        // ✅ NUEVO: probar todas las alternativas hasta encontrar una que matchee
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
      onEnd: () => setIsListening(false),
    });
  }, [addMessage]);

  const handleCommand = async (text, parsed = null) => {
    if (isProcessing) return;
    setIsProcessing(true);
    const { intent, entities } = parsed || parseCommand(text);
    let result = { text: '', route: '' };

    try {
      switch (intent) {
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
          result = {
            text: 'Lo siento, no he entendido el comando. Puede decirme: "stock de cemento", "cuántos productos hay", "movimientos de hoy", o "de la categoría diario dictame los cambios".',
          };
      }
    } catch (e) {
      console.error(e);
      result = { text: 'Lo siento, señor. Ocurrió un error al consultar los datos.' };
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
      try {
        recognitionRef.current.start();
      } catch (e) {
        console.error(e);
      }
    }
  };

  const stopListening = () => {
    if (recognitionRef.current && isListening) {
      recognitionRef.current.stop();
    }
  };

  // ✅ NUEVO: envío de comando por texto (útil de noche)
  const handleTextSubmit = (e) => {
    e.preventDefault();
    const input = e.target.elements.cmd;
    const val = input.value.trim();
    if (!val) return;
    addMessage('Tú', val);
    handleCommand(val);
    input.value = '';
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
        <div className="fixed bottom-24 right-6 z-50 w-80 md:w-96 glass rounded-2xl border border-neon-blue/30 shadow-2xl overflow-hidden flex flex-col max-h-[500px]">
          <div className="flex justify-between items-center p-4 border-b border-white/10 bg-black/40">
            <h3 className="text-white font-semibold flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-neon-green animate-pulse"></span>
              JARVIS
            </h3>
            <button onClick={() => setIsOpen(false)} className="text-gray-400 hover:text-white">
              <FiX className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 p-4 overflow-y-auto space-y-3">
            {messages.length === 0 && (
              <p className="text-gray-400 text-sm text-center">
                Presiona el micrófono y habla, o escribe un comando abajo...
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

          {/* ✅ NUEVO: input de texto manual */}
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

          <div className="p-4 border-t border-white/10 bg-black/40 flex justify-center">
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
            >
              {isListening ? <FiMicOff className="w-8 h-8" /> : <FiMic className="w-8 h-8" />}
            </button>
          </div>
        </div>
      )}
    </>
  );
}