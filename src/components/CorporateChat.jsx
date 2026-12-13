import React, { useState, useEffect, useRef } from 'react';
import { db } from '../config/firebase';
import {
  collection,
  addDoc,
  onSnapshot,
  query,
  orderBy,
  limit,
  deleteDoc,
  doc
} from 'firebase/firestore';
import {
  MessageSquare,
  Send,
  X,
  AlertTriangle,
  Building2,
  Wrench,
  ShieldCheck,
  Trash2,
  Users
} from 'lucide-react';

const CANALES_CORPORATIVOS = [
  { id: 'GENERAL', nombre: '🌐 General IGC', icono: Users },
  { id: 'SEDE_ACTIVA', nombre: '🏥 Canal de Sede', icono: Building2 },
  { id: 'OPERACIONES_OTS', nombre: '🛠️ Operaciones y OTs', icono: Wrench },
  { id: 'DIRECTIVA', nombre: '💼 Presidencia & Socios', icono: ShieldCheck }
];

const SEMILLA_MENSAJES_CHAT = [
  {
    id: 'msg-seed-1',
    canal: 'GENERAL',
    autorNombre: 'Ing. Deivy Meléndez',
    autorCargo: 'Presidente / CEO',
    autorEmail: 'deivy.melendez@igcintegra.com',
    texto:
      'Bienvenidos al Chat Corporativo Interno de IGC INTEGRA, C.A. Utilicen este canal para reportar avances de OTs, requerimientos de repuestos y novedades en clínicas.',
    prioridad: 'NORMAL',
    sedeNombre: 'Todas las Sedes',
    fechaHora: '08:30 AM',
    createdAt: new Date(Date.now() - 3600000).toISOString()
  },
  {
    id: 'msg-seed-2',
    canal: 'OPERACIONES_OTS',
    autorNombre: 'Ing. Jesús Díaz',
    autorCargo: 'Director Ingeniería Mecánica',
    autorEmail: 'jesus.diaz@igcintegra.com',
    texto:
      'Completada la inspección del Chiller Trane 120 TR en San Bernardino. Presiones de R-134a estabilizadas.',
    prioridad: 'NORMAL',
    sedeNombre: 'CENTRO MEDICO DE CARACAS',
    fechaHora: '09:15 AM',
    createdAt: new Date(Date.now() - 1800000).toISOString()
  }
];

export default function CorporateChat({
  usuarioActivo,
  sedeActivaId = 'TODAS',
  sedeActivaNombre = 'Todas las Sedes Consolidado',
  abiertoExternamente = false,
  onCerrarExterno
}) {
  const [abierto, setAbierto] = useState(false);
  const [canalActivo, setCanalActivo] = useState('GENERAL');
  const [mensajes, setMensajes] = useState([]);
  const [nuevoTexto, setNuevoTexto] = useState('');
  const [esUrgenteNFPA, setEsUrgenteNFPA] = useState(false);
  const [noLeidos, setNoLeidos] = useState(0);
  const finalChatRef = useRef(null);

  useEffect(() => {
    if (abiertoExternamente) {
      setAbierto(true);
      setNoLeidos(0);
    }
  }, [abiertoExternamente]);

  // Suscripción en tiempo real a Cloud Firestore + Respaldo LocalStorage
  useEffect(() => {
    const cacheLocal = JSON.parse(localStorage.getItem('igc_internal_chat_v1') || 'null');
    if (Array.isArray(cacheLocal) && cacheLocal.length > 0) {
      setMensajes(cacheLocal);
    } else {
      localStorage.setItem('igc_internal_chat_v1', JSON.stringify(SEMILLA_MENSAJES_CHAT));
      setMensajes(SEMILLA_MENSAJES_CHAT);
    }

    let unsubscribe = null;
    try {
      const q = query(
        collection(db, 'igc_chat_mensajes'),
        orderBy('createdAt', 'asc'),
        limit(120)
      );
      unsubscribe = onSnapshot(
        q,
        (snapshot) => {
          const remotos = [];
          snapshot.forEach((d) => remotos.push({ id: d.id, ...d.data() }));
          if (remotos.length > 0) {
            setMensajes(remotos);
            localStorage.setItem('igc_internal_chat_v1', JSON.stringify(remotos));
            if (!abierto) {
              setNoLeidos((prev) => prev + 1);
            }
          }
        },
        () => {
          // Modo local silencioso si no hay red
        }
      );
    } catch {
      // Fallback local activo
    }

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (abierto && finalChatRef.current) {
      finalChatRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [mensajes, abierto, canalActivo]);

  const enviarMensajeChat = async (e) => {
    e.preventDefault();
    if (!nuevoTexto.trim()) return;

    const hora = new Date().toLocaleTimeString('es-VE', {
      hour: '2-digit',
      minute: '2-digit'
    });

    const nuevoMsg = {
      canal: canalActivo,
      autorNombre: usuarioActivo?.nombre || 'Ing. Deivy Meléndez',
      autorCargo: usuarioActivo?.cargo || 'Presidente / CEO',
      autorEmail: usuarioActivo?.email || 'deivy.melendez@igcintegra.com',
      texto: nuevoTexto.trim(),
      prioridad: esUrgenteNFPA ? 'URGENTE_NFPA99' : 'NORMAL',
      sedeId: sedeActivaId,
      sedeNombre: sedeActivaNombre,
      fechaHora: hora,
      createdAt: new Date().toISOString()
    };

    setNuevoTexto('');
    setEsUrgenteNFPA(false);

    // Guardar inmediatamente en estado y caché local
    const idTemp = 'msg-' + Date.now();
    const actualizados = [...mensajes, { id: idTemp, ...nuevoMsg }];
    setMensajes(actualizados);
    localStorage.setItem('igc_internal_chat_v1', JSON.stringify(actualizados));

    // Sincronizar con Cloud Firestore para todos los teléfonos y PCs conectados
    try {
      await addDoc(collection(db, 'igc_chat_mensajes'), nuevoMsg);
    } catch {
      // Guardado en local
    }
  };

  const eliminarMensaje = async (msg) => {
    const filtrados = mensajes.filter((m) => m.id !== msg.id);
    setMensajes(filtrados);
    localStorage.setItem('igc_internal_chat_v1', JSON.stringify(filtrados));

    try {
      if (msg.id && !String(msg.id).startsWith('msg-')) {
        await deleteDoc(doc(db, 'igc_chat_mensajes', msg.id));
      }
    } catch {
      // Eliminado local
    }
  };

  const mensajesCanal = mensajes.filter((m) => m.canal === canalActivo);

  const cerrarPanel = () => {
    setAbierto(false);
    if (onCerrarExterno) onCerrarExterno();
  };

  return (
    <div className="no-print">
      {/* BOTÓN FLOTANTE EN ESQUINA INFERIOR DERECHA */}
      {!abierto && (
        <button
          onClick={() => {
            setAbierto(true);
            setNoLeidos(0);
          }}
          style={{
            position: 'fixed',
            bottom: '22px',
            right: '24px',
            zIndex: 9990,
            padding: '13px 18px',
            borderRadius: '999px',
            background: 'linear-gradient(135deg, #0f172a 0%, #0284c7 100%)',
            color: '#ffffff',
            border: '2px solid #38bdf8',
            boxShadow: '0 12px 25px rgba(2, 132, 199, 0.45)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontWeight: '900',
            fontSize: '13px'
          }}
        >
          <MessageSquare size={19} color="#38bdf8" />
          <span>Chat Interno IGC</span>
          {noLeidos > 0 && (
            <span
              style={{
                backgroundColor: '#ef4444',
                color: '#ffffff',
                padding: '2px 7px',
                borderRadius: '999px',
                fontSize: '10.5px',
                fontWeight: '900'
              }}
            >
              {noLeidos}
            </span>
          )}
        </button>
      )}

      {/* VENTANA LATERAL DESLIZANTE DEL CHAT CORPORATIVO EN TIEMPO REAL */}
      {abierto && (
        <div
          style={{
            position: 'fixed',
            bottom: '20px',
            right: '20px',
            width: '395px',
            maxWidth: 'calc(100vw - 32px)',
            height: '580px',
            maxHeight: 'calc(100vh - 80px)',
            backgroundColor: '#ffffff',
            borderRadius: '18px',
            border: '2px solid #0f172a',
            boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.55)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            zIndex: 9998,
            fontFamily: 'system-ui, -apple-system, sans-serif'
          }}
        >
          {/* Cabecera del Chat */}
          <div
            style={{
              background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
              color: '#ffffff',
              padding: '14px 16px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <MessageSquare size={20} color="#38bdf8" />
              <div>
                <div style={{ fontSize: '14px', fontWeight: '900' }}>
                  Chat Interno — IGC INTEGRA, C.A.
                </div>
                <div style={{ fontSize: '10.5px', color: '#93c5fd', fontWeight: '600' }}>
                  ● Sincronizado en la Nube (PC y Teléfonos)
                </div>
              </div>
            </div>

            <button
              onClick={cerrarPanel}
              style={{
                background: 'rgba(255,255,255,0.15)',
                border: 'none',
                color: '#ffffff',
                padding: '6px',
                borderRadius: '8px',
                cursor: 'pointer'
              }}
            >
              <X size={18} />
            </button>
          </div>

          {/* Selector de los 4 Canales Corporativos */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, 1fr)',
              gap: '4px',
              padding: '8px',
              backgroundColor: '#f1f5f9',
              borderBottom: '1px solid #cbd5e1'
            }}
          >
            {CANALES_CORPORATIVOS.map((c) => {
              const activo = canalActivo === c.id;
              return (
                <button
                  key={c.id}
                  onClick={() => setCanalActivo(c.id)}
                  style={{
                    padding: '6px 8px',
                    borderRadius: '8px',
                    border: activo ? '1.5px solid #0284c7' : '1px solid transparent',
                    backgroundColor: activo ? '#ffffff' : 'transparent',
                    color: activo ? '#0369a1' : '#475569',
                    fontSize: '11px',
                    fontWeight: '800',
                    cursor: 'pointer',
                    textAlign: 'left'
                  }}
                >
                  {c.nombre}
                </button>
              );
            })}
          </div>

          {/* Área de Mensajes */}
          <div
            style={{
              flex: 1,
              padding: '12px',
              overflowY: 'auto',
              backgroundColor: '#f8fafc',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px'
            }}
          >
            {mensajesCanal.length === 0 ? (
              <div
                style={{
                  textAlign: 'center',
                  padding: '30px 14px',
                  color: '#64748b',
                  fontSize: '12px'
                }}
              >
                No hay mensajes en este canal. Escribe el primero abajo.
              </div>
            ) : (
              mensajesCanal.map((msg) => {
                const esMio =
                  msg.autorEmail?.toLowerCase() === usuarioActivo?.email?.toLowerCase() ||
                  msg.autorNombre === usuarioActivo?.nombre;
                const esUrgente = msg.prioridad === 'URGENTE_NFPA99';

                return (
                  <div
                    key={msg.id}
                    style={{
                      alignSelf: esMio ? 'flex-end' : 'flex-start',
                      maxWidth: '86%',
                      backgroundColor: esUrgente
                        ? '#fef2f2'
                        : esMio
                        ? '#e0f2fe'
                        : '#ffffff',
                      border: esUrgente
                        ? '1.5px solid #ef4444'
                        : esMio
                        ? '1px solid #7dd3fc'
                        : '1px solid #cbd5e1',
                      borderRadius: '12px',
                      padding: '9px 12px',
                      boxShadow: '0 2px 4px rgba(0,0,0,0.04)'
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '8px',
                        marginBottom: '4px'
                      }}
                    >
                      <span style={{ fontSize: '11px', fontWeight: '900', color: '#0f172a' }}>
                        {msg.autorNombre}{' '}
                        <span style={{ fontSize: '9.5px', color: '#0284c7', fontWeight: '700' }}>
                          ({msg.autorCargo})
                        </span>
                      </span>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <span style={{ fontSize: '9.5px', color: '#64748b' }}>
                          {msg.fechaHora}
                        </span>
                        {(esMio || usuarioActivo?.rol === 'CEO') && (
                          <button
                            onClick={() => eliminarMensaje(msg)}
                            style={{
                              background: 'transparent',
                              border: 'none',
                              color: '#94a3b8',
                              cursor: 'pointer',
                              padding: 0
                            }}
                            title="Borrar mensaje"
                          >
                            <Trash2 size={11} />
                          </button>
                        )}
                      </div>
                    </div>

                    {esUrgente && (
                      <div
                        style={{
                          fontSize: '10px',
                          fontWeight: '900',
                          color: '#dc2626',
                          marginBottom: '3px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px'
                        }}
                      >
                        <AlertTriangle size={12} /> ALERTA URGENTE EN CAMPO / NFPA 99
                      </div>
                    )}

                    <div
                      style={{
                        fontSize: '12.5px',
                        color: '#1e293b',
                        lineHeight: '1.35',
                        whiteSpace: 'pre-wrap'
                      }}
                    >
                      {msg.texto}
                    </div>

                    {msg.sedeNombre && msg.sedeNombre !== 'Todas las Sedes Consolidado' && (
                      <div
                        style={{
                          fontSize: '9.5px',
                          color: '#64748b',
                          marginTop: '4px',
                          fontWeight: '700'
                        }}
                      >
                        📍 {msg.sedeNombre}
                      </div>
                    )}
                  </div>
                );
              })
            )}
            <div ref={finalChatRef} />
          </div>

          {/* Formulario de Envío de Mensaje */}
          <form
            onSubmit={enviarMensajeChat}
            style={{
              padding: '10px 12px',
              backgroundColor: '#ffffff',
              borderTop: '1px solid #cbd5e1',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px'
            }}
          >
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '11px',
                fontWeight: '800',
                color: esUrgenteNFPA ? '#dc2626' : '#64748b',
                cursor: 'pointer'
              }}
            >
              <input
                type="checkbox"
                checked={esUrgenteNFPA}
                onChange={(e) => setEsUrgenteNFPA(e.target.checked)}
              />
              🚨 Marcar como Alerta Urgente de Ingeniería / Emergencia Clínica
            </label>

            <div style={{ display: 'flex', gap: '8px' }}>
              <input
                type="text"
                placeholder="Escribe un mensaje para el equipo IGC INTEGRA..."
                value={nuevoTexto}
                onChange={(e) => setNuevoTexto(e.target.value)}
                style={{
                  flex: 1,
                  padding: '9px 12px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  fontSize: '12.5px',
                  outline: 'none'
                }}
              />
              <button
                type="submit"
                style={{
                  padding: '9px 14px',
                  backgroundColor: '#0284c7',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '10px',
                  fontWeight: '800',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <Send size={16} />
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}