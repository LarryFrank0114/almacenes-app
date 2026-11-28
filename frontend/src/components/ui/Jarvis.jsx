'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/router';
import { FiMic, FiMicOff, FiX } from 'react-icons/fi';
import toast from 'react-hot-toast';

export default function Jarvis() {
  const router = useRouter();
  const [isListening, setIsListening] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [messages, setMessages] = useState([]);
  const recognitionRef = useRef(null);

  // Inicializar el reconocimiento de voz
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (SpeechRecognition) {
        recognitionRef.current = new SpeechRecognition();
        recognitionRef.current.continuous = false;
        recognitionRef.current.interimResults = false;
        recognitionRef.current.lang = 'es-PE'; // Español de Perú (puedes cambiarlo a 'en-GB' para inglés británico)

        recognitionRef.current.onstart = () => {
          setIsListening(true);
          addMessage('Sistema', 'Escuchando...');
        };

        recognitionRef.current.onresult = (event) => {
          const text = event.results[0][0].transcript;
          setTranscript(text);
          addMessage('Tú', text);
          processCommand(text.toLowerCase());
        };

        recognitionRef.current.onerror = (event) => {
          console.error('Error de reconocimiento:', event.error);
          setIsListening(false);
          addMessage('Sistema', `Error: ${event.error}`);
        };

        recognitionRef.current.onend = () => {
          setIsListening(false);
        };
      } else {
        console.warn('El navegador no soporta reconocimiento de voz.');
      }
    }
  }, []);

  const addMessage = (sender, text) => {
    setMessages((prev) => [...prev, { sender, text, id: Date.now() }]);
  };

  const speak = (text) => {
    if ('speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(text);
      
      // Buscar una voz en español o inglés británico que suene elegante
      const voices = window.speechSynthesis.getVoices();
      let selectedVoice = voices.find(v => v.lang === 'es-ES' && v.name.includes('Google'));
      if (!selectedVoice) selectedVoice = voices.find(v => v.lang === 'es-ES');
      if (!selectedVoice) selectedVoice = voices.find(v => v.lang === 'en-GB'); // JARVIS original
      if (!selectedVoice) selectedVoice = voices[0];
      
      if (selectedVoice) utterance.voice = selectedVoice;
      utterance.rate = 1.0;
      utterance.pitch = 0.9; // Un tono un poco más grave para sonar como JARVIS
      
      window.speechSynthesis.speak(utterance);
    }
  };

  const processCommand = (command) => {
    let response = '';
    let route = '';

    if (command.includes('producto') || command.includes('inventario')) {
      route = '/productos';
      response = 'Abriendo el módulo de productos, señor.';
    } else if (command.includes('movimiento') || command.includes('entrada') || command.includes('salida')) {
      route = '/movimientos';
      response = 'Accediendo al registro de movimientos.';
    } else if (command.includes('almacén') || command.includes('almacen')) {
      route = '/almacenes';
      response = 'Mostrando la gestión de almacenes.';
    } else if (command.includes('dashboard') || command.includes('inicio') || command.includes('resumen')) {
      route = '/';
      response = 'Volviendo al panel principal.';
    } else if (command.includes('auditoría') || command.includes('auditoria')) {
      route = '/auditoria';
      response = 'Abriendo el historial de auditoría.';
    } else if (command.includes('hola') || command.includes('hey')) {
      response = 'Hola, señor. ¿En qué puedo ayudarle hoy?';
    } else {
      response = 'Lo siento, no he entendido el comando. Intente con "ir a productos" o "ir a movimientos".';
    }

    addMessage('Jarvis', response);
    speak(response);

    if (route) {
      setTimeout(() => {
        router.push(route);
      }, 1500); // Esperar un poco antes de redirigir
    }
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

  return (
    <>
      {/* Botón flotante */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="fixed bottom-6 right-6 z-50 p-4 rounded-full bg-gradient-to-r from-neon-blue to-neon-pink text-white shadow-lg hover:scale-110 transition-transform"
        title="Abrir Asistente de Voz"
      >
        <FiMic className="w-6 h-6" />
      </button>

      {/* Panel de Chat */}
      {isOpen && (
        <div className="fixed bottom-24 right-6 z-50 w-80 md:w-96 glass rounded-2xl border border-neon-blue/30 shadow-2xl overflow-hidden flex flex-col max-h-[500px]">
          {/* Header */}
          <div className="flex justify-between items-center p-4 border-b border-white/10 bg-black/40">
            <h3 className="text-white font-semibold flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-neon-green animate-pulse"></span>
              JARVIS
            </h3>
            <button onClick={() => setIsOpen(false)} className="text-gray-400 hover:text-white">
              <FiX className="w-5 h-5" />
            </button>
          </div>

          {/* Historial de mensajes */}
          <div className="flex-1 p-4 overflow-y-auto space-y-3">
            {messages.length === 0 && (
              <p className="text-gray-400 text-sm text-center">Presiona el micrófono y habla...</p>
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

          {/* Controles */}
          <div className="p-4 border-t border-white/10 bg-black/40 flex justify-center">
            <button
              onClick={isListening ? stopListening : startListening}
              className={`p-4 rounded-full transition-all ${
                isListening 
                  ? 'bg-red-500/20 text-red-400 animate-pulse' 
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