import React, { useState, useEffect, useRef } from 'react';
import { auth, db } from '../config/firebase';
import {
  collection,
  onSnapshot,
  query,
  orderBy,
  limit,
  setDoc,
  deleteDoc,
  doc,
  getDocs
} from 'firebase/firestore';
import { buildPublicDirectoryEntry } from '../shared/lib/directorySync';
import {
  MessageSquare,
  Send,
  X,
  AlertTriangle,
  Building2,
  Wrench,
  ShieldCheck,
  Trash2,
  Users,
  Lock
} from 'lucide-react';

const CANALES_CORPORATIVOS = [
  { id: 'CANAL_GENERAL', nombre: '🌐 General IGC', icono: Users },
  { id: 'CANAL_OPERACIONES', nombre: '🛠️ Operaciones y OTs', icono: Wrench },
  { id: 'CANAL_COMERCIAL', nombre: '💼 Comercial y Sedes', icono: Building2 },
  { id: 'CANAL_DIRECTIVA', nombre: '🛡️ Presidencia', icono: ShieldCheck }
];

const ESTADOS_BLOQUEADOS = ['SUSPENDIDO', 'INACTIVO', 'RECHAZADO'];

const esPerfilActivoInterno = (u) =>
  Boolean(u) &&
  u.aprobado === true &&
  !ESTADOS_BLOQUEADOS.includes(u.estado) &&
  u.rol !== 'AUDITOR_CLIENTE';

export default function CorporateChat({
  usuarioActivo,
  esCEO = false,
  sedeActivaId = 'TODAS',
  sedeActivaNombre = 'Todas las Sedes Consolidado',
  usuariosDirectorio = [],
  modoEmbebido = false,
  abierto = false,
  onCerrar,
  onMensajesChange
}) {
  const [modoChat, setModoChat] = useState('GRUPAL'); // 'GRUPAL' | 'PRIVADO_DM'
  const [canalActivo, setCanalActivo] = useState('CANAL_GENERAL');
  const [directorioInterno, setDirectorioInterno] = useState([]);
  const [destinatarioDMEmail, setDestinatarioDMEmail] = useState('');
  const [mensajes, setMensajes] = useState([]);
  const [nuevoTexto, setNuevoTexto] = useState('');
  const [esUrgenteNFPA, setEsUrgenteNFPA] = useState(false);
  const finalChatRef = useRef(null);

  const usuarioPuedeUsarChat = esPerfilActivoInterno(usuarioActivo);
  const miUidActual = auth.currentUser?.uid || usuarioActivo?.uid || '';
  const miEmailActual = (
    usuarioActivo?.emailCorporativo ||
    usuarioActivo?.email ||
    ''
  ).toLowerCase();
  const miNombreActual = usuarioActivo?.nombre || 'Usuario IGC';
  const miCargoActual = usuarioActivo?.cargo || usuarioActivo?.rol || 'Personal IGC';

  // Cargar directorio interno sin PII desde prop sanitizada o desde Firestore igc_directorio_interno
  useEffect(() => {
    if (!usuarioPuedeUsarChat) {
      setDirectorioInterno([]);
      return undefined;
    }

    const fallbackDesdeProps = Array.isArray(usuariosDirectorio)
      ? usuariosDirectorio
          .filter((u) => u?.aprobado === true && !ESTADOS_BLOQUEADOS.includes(u?.estado))
          .map((u) => ({
            ...buildPublicDirectoryEntry(u),
            id: u.uid || u.id
          }))
      : [];

    let cancelado = false;

    getDocs(collection(db, 'igc_directorio_interno'))
      .then((snap) => {
        if (cancelado) return;
        const lista = [];
        snap.forEach((d) => {
          const data = d.data() || {};
          if (data.aprobado === true && !ESTADOS_BLOQUEADOS.includes(data.estado)) {
            lista.push({ id: d.id, uid: data.uid || d.id, ...data });
          }
        });

        if (lista.length > 0) {
          setDirectorioInterno(lista);
        } else {
          // Fallback seguro si igc_directorio_interno aún está vacío antes de la primera sincronización
          setDirectorioInterno(fallbackDesdeProps);
        }
      })
      .catch(() => {
        if (!cancelado) {
          setDirectorioInterno(fallbackDesdeProps);
        }
      });

    return () => {
      cancelado = true;
    };
  }, [usuariosDirectorio, usuarioPuedeUsarChat]);

  const contactosDM = directorioInterno.filter(
    (u) =>
      u.rol !== 'AUDITOR_CLIENTE' &&
      (u.email || '').toLowerCase() &&
      (u.email || '').toLowerCase() !== miEmailActual
  );

  useEffect(() => {
    if (!destinatarioDMEmail && contactosDM.length > 0) {
      setDestinatarioDMEmail((contactosDM[0].email || '').toLowerCase());
    }
  }, [contactosDM, destinatarioDMEmail]);

  // Suscripción única en tiempo real a Firestore (igc_chat_messages)
  useEffect(() => {
    if (!usuarioPuedeUsarChat) return undefined;

    const q = query(
      collection(db, 'igc_chat_messages'),
      orderBy('timestamp', 'asc'),
      limit(150)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const remotos = [];
        snapshot.forEach((d) => remotos.push({ id: d.id, ...d.data() }));
        setMensajes(remotos);
        if (typeof onMensajesChange === 'function') {
          onMensajesChange(remotos.length);
        }
      },
      (err) => {
        console.warn('Listener de chat corporativo en espera:', err?.code || err);
      }
    );

    return () => {
      unsubscribe();
    };
  }, [usuarioPuedeUsarChat]);

  useEffect(() => {
    if ((modoEmbebido || abierto) && finalChatRef.current) {
      finalChatRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [mensajes, abierto, modoEmbebido, modoChat, canalActivo, destinatarioDMEmail]);

  const contactoSeleccionado =
    contactosDM.find((u) => (u.email || '').toLowerCase() === destinatarioDMEmail) || null;

  const enviarMensajeChat = async (e) => {
    e.preventDefault();
    if (!nuevoTexto.trim() || !usuarioPuedeUsarChat) return;
    if (modoChat === 'PRIVADO_DM' && !contactoSeleccionado) return;

    const uidRemitente = auth.currentUser?.uid || usuarioActivo?.uid || '';
    if (!uidRemitente) return;

    const ahora = new Date();
    const idMsg = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const destEmail = (contactoSeleccionado?.email || '').toLowerCase();

    const nuevoMsg = {
      id: idMsg,
      tipoConversacion: modoChat === 'GRUPAL' ? 'CANAL_GRUPAL' : 'PRIVADO_1A1',
      canalId:
        modoChat === 'GRUPAL'
          ? canalActivo
          : [miEmailActual, destEmail].sort().join('__'),
      canal: modoChat === 'GRUPAL' ? canalActivo : 'PRIVADO_1A1',
      remitenteUid: uidRemitente,
      remitenteNombre: miNombreActual,
      remitenteEmail: miEmailActual,
      remitenteCargo: miCargoActual,
      destinatarioUid:
        modoChat === 'PRIVADO_DM' ? contactoSeleccionado?.uid || contactoSeleccionado?.id || '' : '',
      destinatarioEmail: modoChat === 'PRIVADO_DM' ? destEmail : 'TODOS',
      destinatarioNombre:
        modoChat === 'PRIVADO_DM'
          ? contactoSeleccionado?.nombre || destEmail
          : CANALES_CORPORATIVOS.find((c) => c.id === canalActivo)?.nombre || canalActivo,
      texto: nuevoTexto.trim(),
      prioridad: esUrgenteNFPA ? 'URGENTE_NFPA99' : 'NORMAL',
      sedeId: sedeActivaId,
      sedeNombre: sedeActivaNombre,
      fechaHora: ahora.toLocaleTimeString('es-VE', {
        hour: '2-digit',
        minute: '2-digit'
      }),
      createdAt: ahora.toISOString(),
      timestamp: ahora.getTime()
    };

    setNuevoTexto('');
    setEsUrgenteNFPA(false);

    try {
      await setDoc(doc(db, 'igc_chat_messages', idMsg), nuevoMsg);
    } catch (err) {
      console.error('Error enviando mensaje corporativo:', err);
    }
  };

  const eliminarMensaje = async (msg) => {
    if (!msg?.id) return;
    const coincideUid = Boolean(miUidActual && msg.remitenteUid && msg.remitenteUid === miUidActual);
    const coincideEmailLegacy =
      !msg.remitenteUid &&
      (msg.remitenteEmail || msg.autorEmail || '').toLowerCase() === miEmailActual;
    const esAutor = coincideUid || coincideEmailLegacy;
    if (!esCEO && !esAutor) return;

    try {
      await deleteDoc(doc(db, 'igc_chat_messages', msg.id));
    } catch (err) {
      console.error('Error eliminando mensaje de chat:', err);
    }
  };

  const mensajesFiltrados = mensajes.filter((m) => {
    if (modoChat === 'GRUPAL') {
      const canalMsg = m.canalId || m.canal || 'CANAL_GENERAL';
      const normalizado =
        canalMsg === 'GENERAL'
          ? 'CANAL_GENERAL'
          : canalMsg === 'OPERACIONES_OTS'
          ? 'CANAL_OPERACIONES'
          : canalMsg === 'DIRECTIVA'
          ? 'CANAL_DIRECTIVA'
          : canalMsg;
      return (m.tipoConversacion || 'CANAL_GRUPAL') === 'CANAL_GRUPAL' && normalizado === canalActivo;
    }

    if (!destinatarioDMEmail) return false;
    const rem = (m.remitenteEmail || m.autorEmail || '').toLowerCase();
    const dest = (m.destinatarioEmail || '').toLowerCase();
    return (
      m.tipoConversacion === 'PRIVADO_1A1' &&
      ((rem === miEmailActual && dest === destinatarioDMEmail) ||
        (rem === destinatarioDMEmail && dest === miEmailActual))
    );
  });

  if (!usuarioPuedeUsarChat || (!modoEmbebido && !abierto)) {
    return null;
  }

  const contenedorStyle = modoEmbebido
    ? {
        width: '100%',
        minHeight: '520px',
        maxHeight: '72vh',
        backgroundColor: '#ffffff',
        borderRadius: '16px',
        border: '1.5px solid #cbd5e1',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        boxShadow: '0 6px 18px rgba(15, 23, 42, 0.08)'
      }
    : {
        position: 'fixed',
        bottom: '20px',
        right: '20px',
        width: '395px',
        maxWidth: 'calc(100vw - 32px)',
        height: '570px',
        maxHeight: 'calc(100vh - 80px)',
        backgroundColor: '#ffffff',
        borderRadius: '18px',
        boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.55)',
        border: '2px solid #0284c7',
        zIndex: 9995,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden'
      };

  return (
    <div className="no-print" style={contenedorStyle}>
      {/* CABECERA */}
      <div
        style={{
          background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
          color: '#ffffff',
          padding: '13px 16px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}
      >
        <div>
          <div
            style={{
              fontWeight: '900',
              fontSize: '14px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <MessageSquare size={16} color="#38bdf8" />
            Chat Corporativo IGC INTEGRA
          </div>
          <div style={{ fontSize: '10.5px', color: '#93c5fd', marginTop: '2px' }}>
            Conectado en tiempo real • {miNombreActual}
          </div>
        </div>
        {!modoEmbebido && typeof onCerrar === 'function' && (
          <button
            type="button"
            onClick={onCerrar}
            style={{
              background: 'rgba(255,255,255,0.12)',
              border: 'none',
              color: '#ffffff',
              borderRadius: '8px',
              padding: '6px',
              cursor: 'pointer'
            }}
          >
            <X size={16} />
          </button>
        )}
      </div>

      {/* CONMUTADOR: CANALES GRUPALES vs MENSAJES PRIVADOS 1 A 1 */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          backgroundColor: '#f1f5f9',
          padding: '6px',
          gap: '6px',
          borderBottom: '1px solid #e2e8f0'
        }}
      >
        <button
          type="button"
          onClick={() => setModoChat('GRUPAL')}
          style={{
            padding: '7px',
            borderRadius: '8px',
            border: 'none',
            fontSize: '11.5px',
            fontWeight: '800',
            cursor: 'pointer',
            backgroundColor: modoChat === 'GRUPAL' ? '#0284c7' : 'transparent',
            color: modoChat === 'GRUPAL' ? '#ffffff' : '#475569'
          }}
        >
          🏢 Canales Grupales
        </button>
        <button
          type="button"
          onClick={() => setModoChat('PRIVADO_DM')}
          style={{
            padding: '7px',
            borderRadius: '8px',
            border: 'none',
            fontSize: '11.5px',
            fontWeight: '800',
            cursor: 'pointer',
            backgroundColor: modoChat === 'PRIVADO_DM' ? '#7c3aed' : 'transparent',
            color: modoChat === 'PRIVADO_DM' ? '#ffffff' : '#475569',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '4px'
          }}
        >
          <Lock size={12} /> Privado 1 a 1
        </button>
      </div>

      {/* SELECTOR DE CANAL O DE USUARIO DESTINATARIO */}
      <div
        style={{
          padding: '8px 10px',
          backgroundColor: '#f8fafc',
          borderBottom: '1px solid #e2e8f0'
        }}
      >
        {modoChat === 'GRUPAL' ? (
          <div style={{ display: 'flex', gap: '5px', overflowX: 'auto' }}>
            {CANALES_CORPORATIVOS.map((c) => {
              const Icono = c.icono;
              const activo = canalActivo === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCanalActivo(c.id)}
                  style={{
                    padding: '6px 10px',
                    borderRadius: '8px',
                    border: activo ? '1.5px solid #0284c7' : '1px solid #cbd5e1',
                    backgroundColor: activo ? '#0284c7' : '#ffffff',
                    color: activo ? '#ffffff' : '#334155',
                    fontSize: '11px',
                    fontWeight: '800',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  <Icono size={12} />
                  {c.nombre}
                </button>
              );
            })}
          </div>
        ) : contactosDM.length === 0 ? (
          <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: '600', padding: '4px' }}>
            No hay otros usuarios sincronizados en el directorio interno para chat privado.
          </div>
        ) : (
          <select
            value={destinatarioDMEmail}
            onChange={(e) => setDestinatarioDMEmail(e.target.value)}
            style={{
              width: '100%',
              padding: '7px 10px',
              borderRadius: '8px',
              border: '1px solid #c4b5fd',
              fontSize: '12px',
              fontWeight: '700',
              backgroundColor: '#ffffff',
              color: '#0f172a'
            }}
          >
            {contactosDM.map((u) => (
              <option key={u.uid || u.id || u.email} value={(u.email || '').toLowerCase()}>
                🔒 {u.nombre} ({u.cargo || u.rol})
              </option>
            ))}
          </select>
        )}
      </div>

      {/* BANDEJA DE MENSAJES */}
      <div
        style={{
          flex: 1,
          padding: '12px',
          overflowY: 'auto',
          backgroundColor: '#f1f5f9',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px'
        }}
      >
        {mensajesFiltrados.length === 0 ? (
          <div
            style={{
              textAlign: 'center',
              color: '#64748b',
              fontSize: '12px',
              padding: '32px 12px',
              fontWeight: '600'
            }}
          >
            Sin mensajes en esta conversación. Escribe abajo para comunicarte en tiempo real.
          </div>
        ) : (
          mensajesFiltrados.map((m) => {
            const autorEmail = (m.remitenteEmail || m.autorEmail || '').toLowerCase();
            const esMio =
              (miUidActual && m.remitenteUid && m.remitenteUid === miUidActual) ||
              (!m.remitenteUid && autorEmail === miEmailActual);
            const urgente = m.prioridad === 'URGENTE_NFPA99';

            return (
              <div
                key={m.id}
                style={{
                  alignSelf: esMio ? 'flex-end' : 'flex-start',
                  maxWidth: '86%',
                  backgroundColor: urgente
                    ? '#fef2f2'
                    : esMio
                    ? modoChat === 'PRIVADO_DM'
                      ? '#6d28d9'
                      : '#0284c7'
                    : '#ffffff',
                  color: urgente ? '#991b1b' : esMio ? '#ffffff' : '#0f172a',
                  padding: '9px 12px',
                  borderRadius: esMio ? '14px 14px 3px 14px' : '14px 14px 14px 3px',
                  border: urgente
                    ? '2px solid #dc2626'
                    : esMio
                    ? 'none'
                    : '1px solid #cbd5e1',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.06)'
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
                  <span
                    style={{
                      fontSize: '10.5px',
                      fontWeight: '900',
                      color: urgente ? '#dc2626' : esMio ? '#e0f2fe' : '#0369a1'
                    }}
                  >
                    {urgente && '🚨 URGENTE NFPA 99 • '}
                    {m.remitenteNombre || m.autorNombre || 'Usuario'}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <span
                      style={{
                        fontSize: '9.5px',
                        opacity: 0.85,
                        fontWeight: '700'
                      }}
                    >
                      {m.fechaHora || ''}
                    </span>
                    {(esCEO || esMio) && (
                      <button
                        type="button"
                        onClick={() => eliminarMensaje(m)}
                        title="Eliminar mensaje"
                        style={{
                          background: 'transparent',
                          border: 'none',
                          padding: 0,
                          cursor: 'pointer',
                          color: urgente ? '#dc2626' : esMio ? '#bae6fd' : '#94a3b8'
                        }}
                      >
                        <Trash2 size={11} />
                      </button>
                    )}
                  </div>
                </div>

                <div
                  style={{
                    fontSize: '12.5px',
                    lineHeight: '1.4',
                    fontWeight: urgente ? '800' : '500',
                    wordBreak: 'break-word'
                  }}
                >
                  {m.texto}
                </div>
              </div>
            );
          })
        )}
        <div ref={finalChatRef} />
      </div>

      {/* FORMULARIO DE ENVÍO */}
      <form
        onSubmit={enviarMensajeChat}
        style={{
          padding: '10px 12px',
          backgroundColor: '#ffffff',
          borderTop: '1px solid #cbd5e1',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px'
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
          <AlertTriangle size={13} color={esUrgenteNFPA ? '#dc2626' : '#64748b'} />
          Marcar como Alerta Crítica NFPA 99 / Emergencia en Sede
        </label>

        <div style={{ display: 'flex', gap: '8px' }}>
          <input
            type="text"
            value={nuevoTexto}
            onChange={(e) => setNuevoTexto(e.target.value)}
            placeholder={
              modoChat === 'PRIVADO_DM'
                ? `Mensaje privado para ${contactoSeleccionado?.nombre || 'usuario'}...`
                : 'Escribe reporte técnico o mensaje...'
            }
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
            disabled={modoChat === 'PRIVADO_DM' && !contactoSeleccionado}
            style={{
              padding: '9px 14px',
              backgroundColor: esUrgenteNFPA
                ? '#dc2626'
                : modoChat === 'PRIVADO_DM'
                ? '#7c3aed'
                : '#0284c7',
              color: '#ffffff',
              border: 'none',
              borderRadius: '10px',
              fontWeight: '900',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '5px'
            }}
          >
            <Send size={15} />
          </button>
        </div>
      </form>
    </div>
  );
}
