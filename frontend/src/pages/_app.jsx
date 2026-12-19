import { useEffect, useState } from 'react';
import '../styles/globals.css';
import { ThemeProvider } from '../components/ThemeProvider';
import { AuthProvider, useAuth } from '../hooks/useAuth';
import Navbar from '../components/ui/Navbar';
import Jarvis from '../components/ui/Jarvis';
import { Toaster, toast } from 'react-hot-toast';
import api from '../services/api';
import '../utils/i18n';

// ✅ Componente interno que usa useAuth (debe estar dentro de AuthProvider)
function AlertaFinJornada() {
  const { user } = useAuth();

  useEffect(() => {
    if (!user?.email) return;
    const ahora = new Date();
    const hora = ahora.getHours();
    const key = `kardex_descargado_${ahora.toISOString().split('T')[0]}`;
    const yaDescargo = localStorage.getItem(key) === '1';
    const esAdmin = user.role === 'admin';

    if (hora >= 20 && !yaDescargo && esAdmin) {
      setTimeout(() => {
        toast((t) => (
          <div className="space-y-2">
            <p className="text-white font-semibold">🌙 Fin de jornada</p>
            <p className="text-sm text-gray-300">¿Descargamos el Kardex del día?</p>
            <div className="flex gap-2">
              <button
                onClick={async () => {
                  try {
                    toast.loading('Generando Kardex...', { id: 'kardex' });
                    const fecha = new Date().toISOString().split('T')[0];
                    const res = await api.get('/reportes/kardex-diario/export', {
                      params: { fecha },
                      responseType: 'blob',
                    });
                    const url = URL.createObjectURL(new Blob([res.data]));
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `kardex_diario_${fecha}.xlsx`;
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    URL.revokeObjectURL(url);
                    localStorage.setItem(key, '1');
                    toast.success('✅ Kardex descargado', { id: 'kardex' });
                    toast.dismiss(t.id);
                  } catch (e) {
                    toast.error('❌ Error al descargar Kardex', { id: 'kardex' });
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-neon-blue/30 text-white text-sm"
              >
                Descargar
              </button>
              <button
                onClick={() => toast.dismiss(t.id)}
                className="px-3 py-1.5 rounded-lg bg-white/10 text-gray-300 text-sm"
              >
                Ahora no
              </button>
            </div>
          </div>
        ), { duration: 15000, position: 'bottom-right' });
      }, 1500);
    }
  }, [user?.email, user?.role]);

  return null;
}

function MyApp({ Component, pageProps }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);

    // ✅ Registrar Service Worker para PWA
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js')
        .then((registration) => {
          console.log('✅ Service Worker registrado:', registration.scope);
        })
        .catch((error) => {
          console.warn('⚠️ Error al registrar Service Worker:', error);
        });
    }
  }, []);

  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false} forcedTheme="dark">
      <AuthProvider>
        <div className="min-h-screen bg-crystal-dark text-white">
          {mounted && <Navbar />}
          <main className="max-w-7xl mx-auto px-4 py-6">
            <Component {...pageProps} />
          </main>
          
          {/* ✅ JARVIS integrado aquí */}
          <Jarvis />

          {/* ✅ Alerta de fin de jornada (en cualquier página) */}
          <AlertaFinJornada />

          <Toaster 
            position="top-right"
            toastOptions={{
              style: {
                background: 'rgba(10, 10, 15, 0.9)',
                color: '#fff',
                border: '1px solid rgba(255,255,255,0.1)',
                backdropFilter: 'blur(10px)',
              },
            }}
          />
        </div>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default MyApp;