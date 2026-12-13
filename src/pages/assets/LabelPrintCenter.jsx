import React, { useState, useEffect } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import CorporateLogo from '../../components/CorporateLogo';
import { getEquipment, getZones } from '../../services/assetsService';
import {
  QrCode,
  Printer,
  CheckSquare,
  Square,
  Cpu,
  Building2,
  Search,
  RefreshCw,
  Layers,
  ExternalLink,
  Smartphone
} from 'lucide-react';

export default function LabelPrintCenter({
  sedeActivaId = 'TODAS',
  sedeActivaNombre = 'Todas las Sedes Consolidado',
  equipoPreseleccionado = null
}) {
  const [equipos, setEquipos] = useState([]);
  const [zonas, setZonas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState('');

  // Casillas de selección múltiple (Checkboxes) para Equipos y Localizaciones
  const [equiposSeleccionados, setEquiposSeleccionados] = useState({});
  const [zonasSeleccionadas, setZonasSeleccionadas] = useState({});

  // Filtro de vista y Selector de los 2 Tamaños Físicos Exactos
  const [filtroVista, setFiltroVista] = useState('AMBOS'); // 'AMBOS' | 'EQUIPOS' | 'ZONAS'
  const [tamanoEtiqueta, setTamanoEtiqueta] = useState('PEQUENO_11X6'); // 'PEQUENO_11X6' | 'GRANDE_DOBLE'

  // Dominio base al que apuntarán los códigos QR al ser escaneados con la cámara del teléfono
  const [dominioBaseQR, setDominioBaseQR] = useState('https://app.igcintegra.com');

  useEffect(() => {
    cargarDatosEtiquetado();
  }, [sedeActivaId]);

  const cargarDatosEtiquetado = async () => {
    setCargando(true);
    try {
      const [listaEq, listaZn] = await Promise.all([getEquipment(), getZones()]);

      const eqFiltrados = listaEq.filter((e) => {
        if (!sedeActivaId || sedeActivaId === 'TODAS') return true;
        return (e.sedeId || e.zoneId) === sedeActivaId;
      });

      const znFiltradas = listaZn.filter((z) => {
        if (!sedeActivaId || sedeActivaId === 'TODAS') return true;
        return (z.sedeId || z.id) === sedeActivaId;
      });

      setEquipos(eqFiltrados);
      setZonas(znFiltradas);

      // Si viene un equipo preseleccionado desde la Ficha 360°, seleccionarlo prioritariamente
      if (equipoPreseleccionado && equipoPreseleccionado.id) {
        setEquiposSeleccionados({ [equipoPreseleccionado.id]: true });
        setZonasSeleccionadas({});
      } else {
        const selEq = {};
        eqFiltrados.forEach((e) => {
          selEq[e.id] = true;
        });
        setEquiposSeleccionados(selEq);

        const selZn = {};
        znFiltradas.slice(0, 3).forEach((z) => {
          selZn[z.id] = true;
        });
        setZonasSeleccionadas(selZn);
      }
    } catch (error) {
      console.error('Error cargando centro de etiquetado QR:', error);
    } finally {
      setCargando(false);
    }
  };

  const toggleEquipo = (id) => {
    setEquiposSeleccionados((prev) => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  const toggleZona = (id) => {
    setZonasSeleccionadas((prev) => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  const seleccionarTodosEquipos = (estado) => {
    const nuevo = {};
    equipos.forEach((e) => {
      nuevo[e.id] = estado;
    });
    setEquiposSeleccionados(nuevo);
  };

  const seleccionarTodasZonas = (estado) => {
    const nuevo = {};
    zonas.forEach((z) => {
      nuevo[z.id] = estado;
    });
    setZonasSeleccionadas(nuevo);
  };

  // Generador de URL inteligente que abre directo la App Móvil en el Equipo o Área escaneada
  const construirEnlaceQR = (tipo, item) => {
    const base = dominioBaseQR.replace(/\/$/, '');
    const codigo = encodeURIComponent(item.codigo || item.code || item.id || '');
    const id = encodeURIComponent(item.id || '');
    const sede = encodeURIComponent(item.sedeId || item.zoneId || sedeActivaId || 'TODAS');

    if (tipo === 'EQUIPMENT') {
      return `${base}/?modo=movil&tipo=EQUIPMENT&qr=${codigo}&equipoId=${id}&sede=${sede}`;
    }
    return `${base}/?modo=movil&tipo=LOCATION&qr=${codigo}&zonaId=${id}&sede=${sede}`;
  };

  const equiposVisibles = equipos.filter((e) =>
    `${e.codigo} ${e.nombre} ${e.marca || ''} ${e.ubicacion || ''}`
      .toLowerCase()
      .includes(busqueda.toLowerCase())
  );

  const zonasVisibles = zonas.filter((z) =>
    `${z.codigo} ${z.nombre} ${z.centroCostos || ''} ${z.categoriaNFPA99 || ''}`
      .toLowerCase()
      .includes(busqueda.toLowerCase())
  );

  // Construir lista final consolidada de Stickers QR a imprimir con URL directa
  const etiquetasParaImprimir = [
    ...equipos
      .filter((e) => equiposSeleccionados[e.id])
      .map((e) => ({
        uid: `EQ-${e.id}`,
        tipoSticker: 'ACTIVO TECNOLÓGICO',
        codigo: e.codigo || e.code || e.id,
        nombre: e.nombre || e.name || 'Equipo Clínico',
        subtitulo1: `${e.marca || 'Marca'} • Mod: ${e.modelo || 'S/M'}`,
        subtitulo2: e.ubicacion || e.location || sedeActivaNombre,
        norma: e.criticidad || 'NFPA 99',
        qrPayload: construirEnlaceQR('EQUIPMENT', e)
      })),
    ...zonas
      .filter((z) => zonasSeleccionadas[z.id])
      .map((z) => ({
        uid: `ZN-${z.id}`,
        tipoSticker: 'ÁREA / LOCALIZACIÓN',
        codigo: z.codigo || z.code || z.id,
        nombre: z.nombre || z.name || 'Ambiente Clínico',
        subtitulo1: `C. Costos: ${z.centroCostos || 'CC-GEN'} • ${
          z.areaM2 ? `${z.areaM2} m²` : 'Sede'
        }`,
        subtitulo2: z.presionSala || 'Presión Balanceada',
        norma: z.categoriaNFPA99?.slice(0, 24) || 'NFPA 99',
        qrPayload: construirEnlaceQR('LOCATION', z)
      }))
  ];

  const esTamanoPequeno = tamanoEtiqueta === 'PEQUENO_11X6';

  const imprimirPlanchaQR = () => {
    if (etiquetasParaImprimir.length === 0) {
      alert(
        'Selecciona al menos un Equipo o una Localización con las casillas (checkbox) para generar la hoja de etiquetas QR.'
      );
      return;
    }
    window.print();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* ========================================================================
          CSS DE IMPRESIÓN MILIMÉTRICA: APROVECHA EL 100% DE LA HOJA
          - Pequeño (11cm x 6cm): 2 columnas por fila
          - Grande (Doble: 22cm x 12cm): 1 columna ancha de doble altura
         ======================================================================== */}
      <style>{`
        @media print {
          @page {
            size: ${esTamanoPequeno ? 'landscape' : 'portrait'};
            margin: 6mm;
          }
          body {
            background: #ffffff !important;
            margin: 0 !important;
            padding: 0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .no-print {
            display: none !important;
          }
          .qr-workspace-layout {
            display: block !important;
            width: 100% !important;
          }
          .print-qr-sheet {
            width: 100% !important;
            padding: 0 !important;
            margin: 0 !important;
            border: none !important;
            box-shadow: none !important;
          }
          .qr-stickers-grid-small {
            display: grid !important;
            grid-template-columns: repeat(2, 11cm) !important;
            justify-content: center !important;
            gap: 4mm 6mm !important;
          }
          .qr-sticker-card-small {
            width: 11cm !important;
            height: 6cm !important;
            box-sizing: border-box !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .qr-stickers-grid-large {
            display: grid !important;
            grid-template-columns: 1fr !important;
            justify-items: center !important;
            gap: 8mm !important;
          }
          .qr-sticker-card-large {
            width: 19.5cm !important;
            height: 11.8cm !important;
            box-sizing: border-box !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
        }
      `}</style>

      {/* BARRA DE CONTROL SUPERIOR (OCULTA AL IMPRIMIR) */}
      <div
        className="no-print"
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '14px',
          border: '1px solid #cbd5e1',
          padding: '18px 22px',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '14px'
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <QrCode size={22} color="#0284c7" />
            <h2 style={{ margin: 0, fontSize: '17px', fontWeight: '800', color: '#0f172a' }}>
              Centro de Etiquetas QR Conectadas a la App Móvil (100% de Hoja)
            </h2>
          </div>
          <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#64748b' }}>
            Al escanear cualquier sticker con la cámara del teléfono, se abre automáticamente la ficha u OT del equipo en la App
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {/* Selector del Dominio Destino del QR */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              backgroundColor: '#ecfdf5',
              border: '1.5px solid #059669',
              padding: '7px 12px',
              borderRadius: '10px',
              fontSize: '12px',
              fontWeight: '800'
            }}
          >
            <Smartphone size={15} color="#059669" />
            <span style={{ color: '#065f46' }}>Destino QR:</span>
            <select
              value={dominioBaseQR}
              onChange={(e) => setDominioBaseQR(e.target.value)}
              style={{
                border: 'none',
                backgroundColor: 'transparent',
                fontWeight: '900',
                color: '#047857',
                cursor: 'pointer',
                outline: 'none',
                fontSize: '12px'
              }}
            >
              <option value="https://app.igcintegra.com">
                🌐 app.igcintegra.com (Modo Móvil Directo)
              </option>
              <option value="https://appmovil.igcintegra.com">
                📲 appmovil.igcintegra.com (Subdominio Móvil)
              </option>
            </select>
          </div>

          {/* Selector de los 2 Tamaños Exactos */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              backgroundColor: '#f0f9ff',
              border: '1.5px solid #0284c7',
              padding: '7px 14px',
              borderRadius: '10px',
              fontSize: '12.5px',
              fontWeight: '800'
            }}
          >
            <Layers size={16} color="#0284c7" />
            <span style={{ color: '#0f172a' }}>Medida:</span>
            <select
              value={tamanoEtiqueta}
              onChange={(e) => setTamanoEtiqueta(e.target.value)}
              style={{
                border: 'none',
                backgroundColor: 'transparent',
                fontWeight: '900',
                color: '#0369a1',
                cursor: 'pointer',
                outline: 'none',
                fontSize: '12.5px'
              }}
            >
              <option value="PEQUENO_11X6">
                📏 Estándar: 11 cm × 6 cm (2 columnas por hoja)
              </option>
              <option value="GRANDE_DOBLE">
                📐 Grande Doble: 22 cm × 12 cm (Alta visibilidad)
              </option>
            </select>
          </div>

          <button
            onClick={cargarDatosEtiquetado}
            style={{
              padding: '9px 12px',
              backgroundColor: '#f1f5f9',
              border: '1px solid #cbd5e1',
              borderRadius: '8px',
              cursor: 'pointer'
            }}
            title="Sincronizar catálogo"
          >
            <RefreshCw size={15} />
          </button>

          <button
            onClick={imprimirPlanchaQR}
            style={{
              padding: '10px 18px',
              backgroundColor: '#0284c7',
              color: '#ffffff',
              border: 'none',
              borderRadius: '10px',
              fontSize: '13px',
              fontWeight: '800',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              boxShadow: '0 4px 12px rgba(2, 132, 199, 0.3)'
            }}
          >
            <Printer size={16} /> Imprimir Plancha QR en PDF ({etiquetasParaImprimir.length} Stickers)
          </button>
        </div>
      </div>

      {/* CONTENEDOR DE TRABAJO: EN PANTALLA TIENE 2 COLUMNAS, AL IMPRIMIR USA EL 100% DE LA HOJA */}
      <div
        className="qr-workspace-layout"
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(340px, 380px) 1fr',
          gap: '18px',
          alignItems: 'start'
        }}
      >
        {/* COLUMNA IZQUIERDA: SELECTOR DE EQUIPOS Y ÁREAS CON CHECKBOXES (OCULTA AL IMPRIMIR) */}
        <div
          className="no-print"
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '14px',
            border: '1px solid #cbd5e1',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px'
          }}
        >
          <div style={{ position: 'relative' }}>
            <Search
              size={15}
              style={{
                position: 'absolute',
                left: '12px',
                top: '50%',
                transform: 'translateY(-50%)',
                color: '#64748b'
              }}
            />
            <input
              type="text"
              placeholder="Buscar equipo o área por código o nombre..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              style={{
                width: '100%',
                padding: '9px 12px 9px 34px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '12.5px',
                boxSizing: 'border-box'
              }}
            />
          </div>

          <div style={{ display: 'flex', gap: '6px' }}>
            {['AMBOS', 'EQUIPOS', 'ZONAS'].map((f) => (
              <button
                key={f}
                onClick={() => setFiltroVista(f)}
                style={{
                  flex: 1,
                  padding: '7px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: filtroVista === f ? '#0f172a' : '#f8fafc',
                  color: filtroVista === f ? '#ffffff' : '#334155',
                  fontSize: '11.5px',
                  fontWeight: '700',
                  cursor: 'pointer'
                }}
              >
                {f === 'AMBOS'
                  ? 'Todos'
                  : f === 'EQUIPOS'
                  ? `Equipos (${equipos.length})`
                  : `Áreas (${zonas.length})`}
              </button>
            ))}
          </div>

          {/* LISTA 1: CASILLAS DE EQUIPOS */}
          {(filtroVista === 'AMBOS' || filtroVista === 'EQUIPOS') && (
            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  backgroundColor: '#f1f5f9',
                  padding: '8px 10px',
                  borderRadius: '8px',
                  marginBottom: '8px'
                }}
              >
                <span
                  style={{
                    fontSize: '11.5px',
                    fontWeight: '800',
                    color: '#0f172a',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px'
                  }}
                >
                  <Cpu size={14} color="#0284c7" /> Equipos
                </span>
                <div style={{ display: 'flex', gap: '4px' }}>
                  <button
                    type="button"
                    onClick={() => seleccionarTodosEquipos(true)}
                    style={btnMiniCheckStyle}
                  >
                    Todos
                  </button>
                  <button
                    type="button"
                    onClick={() => seleccionarTodosEquipos(false)}
                    style={btnMiniCheckStyle}
                  >
                    Ninguno
                  </button>
                </div>
              </div>

              <div
                style={{
                  maxHeight: '230px',
                  overflowY: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px'
                }}
              >
                {equiposVisibles.map((eq) => {
                  const marcado = !!equiposSeleccionados[eq.id];
                  return (
                    <label
                      key={eq.id}
                      onClick={() => toggleEquipo(eq.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '7px 9px',
                        borderRadius: '8px',
                        border: marcado ? '1px solid #0284c7' : '1px solid #e2e8f0',
                        backgroundColor: marcado ? '#f0f9ff' : '#ffffff',
                        cursor: 'pointer',
                        fontSize: '11.5px'
                      }}
                    >
                      {marcado ? (
                        <CheckSquare size={16} color="#0284c7" />
                      ) : (
                        <Square size={16} color="#94a3b8" />
                      )}
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: '800', color: '#0f172a' }}>
                          {eq.codigo} — {eq.nombre}
                        </div>
                        <div style={{ fontSize: '10.5px', color: '#64748b' }}>
                          {eq.ubicacion || 'Sede Principal'}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* LISTA 2: CASILLAS DE ÁREAS Y LOCALIZACIONES FÍSICAS */}
          {(filtroVista === 'AMBOS' || filtroVista === 'ZONAS') && (
            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  backgroundColor: '#f1f5f9',
                  padding: '8px 10px',
                  borderRadius: '8px',
                  marginBottom: '8px'
                }}
              >
                <span
                  style={{
                    fontSize: '11.5px',
                    fontWeight: '800',
                    color: '#0f172a',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px'
                  }}
                >
                  <Building2 size={14} color="#059669" /> Áreas / Localizaciones
                </span>
                <div style={{ display: 'flex', gap: '4px' }}>
                  <button
                    type="button"
                    onClick={() => seleccionarTodasZonas(true)}
                    style={btnMiniCheckStyle}
                  >
                    Todas
                  </button>
                  <button
                    type="button"
                    onClick={() => seleccionarTodasZonas(false)}
                    style={btnMiniCheckStyle}
                  >
                    Ninguna
                  </button>
                </div>
              </div>

              <div
                style={{
                  maxHeight: '230px',
                  overflowY: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px'
                }}
              >
                {zonasVisibles.map((zn) => {
                  const marcado = !!zonasSeleccionadas[zn.id];
                  return (
                    <label
                      key={zn.id}
                      onClick={() => toggleZona(zn.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '7px 9px',
                        borderRadius: '8px',
                        border: marcado ? '1px solid #059669' : '1px solid #e2e8f0',
                        backgroundColor: marcado ? '#ecfdf5' : '#ffffff',
                        cursor: 'pointer',
                        fontSize: '11.5px'
                      }}
                    >
                      {marcado ? (
                        <CheckSquare size={16} color="#059669" />
                      ) : (
                        <Square size={16} color="#94a3b8" />
                      )}
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: '800', color: '#0f172a' }}>
                          {zn.codigo} — {zn.nombre}
                        </div>
                        <div style={{ fontSize: '10.5px', color: '#64748b' }}>
                          C. Costos: {zn.centroCostos || 'CC-GEN'}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* COLUMNA DERECHA: PLANCHA DE IMPRESIÓN QUE APROVECHA TODA LA HOJA EN PDF */}
        <div
          className="print-qr-sheet"
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '14px',
            border: '1px solid #cbd5e1',
            padding: '20px',
            boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)'
          }}
        >
          {/* Guía de tamaño solo visible en pantalla (no gasta espacio en el papel al imprimir) */}
          <div
            className="no-print"
            style={{
              borderBottom: '2px solid #0f172a',
              paddingBottom: '10px',
              marginBottom: '16px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <CorporateLogo height={34} />
              <div>
                <div style={{ fontWeight: '900', fontSize: '13.5px', color: '#0f172a' }}>
                  VISTA PREVIA DE PLANCHA QR —{' '}
                  {esTamanoPequeno
                    ? 'FORMATO PEQUEÑO (11 cm × 6 cm • 2 POR FILA)'
                    : 'FORMATO GRANDE DOBLE (22 cm × 12 cm • ALTA VISIBILIDAD)'}
                </div>
                <div style={{ fontSize: '11px', color: '#475569' }}>
                  Cada QR codifica el enlace web directo a la App Móvil para abrir la ficha u Orden de Trabajo al escanear
                </div>
              </div>
            </div>
            <div style={{ fontSize: '12px', fontWeight: '800', color: '#0284c7' }}>
              {etiquetasParaImprimir.length} Stickers Activos
            </div>
          </div>

          {cargando ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
              Generando vectores QR...
            </div>
          ) : etiquetasParaImprimir.length === 0 ? (
            <div
              style={{
                padding: '40px',
                textAlign: 'center',
                backgroundColor: '#f8fafc',
                borderRadius: '12px',
                color: '#64748b',
                fontSize: '13px'
              }}
            >
              Selecciona al menos un Equipo o Localización en la columna izquierda.
            </div>
          ) : (
            <div
              className={
                esTamanoPequeno ? 'qr-stickers-grid-small' : 'qr-stickers-grid-large'
              }
              style={{
                display: 'grid',
                gridTemplateColumns: esTamanoPequeno
                  ? 'repeat(auto-fill, minmax(380px, 1fr))'
                  : '1fr',
                gap: esTamanoPequeno ? '14px' : '20px'
              }}
            >
              {etiquetasParaImprimir.map((item) => {
                const esEquipo = item.tipoSticker === 'ACTIVO TECNOLÓGICO';

                return (
                  <div
                    key={item.uid}
                    className={
                      esTamanoPequeno
                        ? 'qr-sticker-card-small'
                        : 'qr-sticker-card-large'
                    }
                    style={{
                      border: esTamanoPequeno
                        ? '2px solid #0f172a'
                        : '3px solid #0f172a',
                      borderRadius: esTamanoPequeno ? '10px' : '14px',
                      padding: esTamanoPequeno ? '10px 14px' : '20px 26px',
                      backgroundColor: '#ffffff',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      minHeight: esTamanoPequeno ? '210px' : '410px',
                      boxSizing: 'border-box'
                    }}
                  >
                    {/* CABECERA DEL STICKER */}
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        borderBottom: esTamanoPequeno
                          ? '1.5px solid #cbd5e1'
                          : '2.5px solid #0f172a',
                        paddingBottom: esTamanoPequeno ? '6px' : '12px'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <CorporateLogo height={esTamanoPequeno ? 26 : 48} />
                        <div>
                          <div
                            style={{
                              fontSize: esTamanoPequeno ? '11.5px' : '20px',
                              fontWeight: '900',
                              color: '#0f172a',
                              lineHeight: '1.1'
                            }}
                          >
                            IGC INTEGRA, C.A.
                          </div>
                          <div
                            style={{
                              fontSize: esTamanoPequeno ? '9px' : '13px',
                              color: '#334155',
                              fontWeight: '800'
                            }}
                          >
                            RIF: J-507899632 • INGENIERÍA HOSPITALARIA NFPA 99
                          </div>
                        </div>
                      </div>

                      <span
                        style={{
                          backgroundColor: esEquipo ? '#0284c7' : '#059669',
                          color: '#ffffff',
                          padding: esTamanoPequeno ? '3px 8px' : '6px 14px',
                          borderRadius: '6px',
                          fontSize: esTamanoPequeno ? '9px' : '13px',
                          fontWeight: '900',
                          letterSpacing: '0.4px'
                        }}
                      >
                        {item.tipoSticker}
                      </span>
                    </div>

                    {/* CUERPO CENTRAL: QR VECTORIAL + DATOS DEL ACTIVO O ÁREA */}
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: esTamanoPequeno ? '14px' : '26px',
                        margin: esTamanoPequeno ? '8px 0' : '16px 0'
                      }}
                    >
                      <div
                        style={{
                          padding: esTamanoPequeno ? '5px' : '10px',
                          border: '1.5px solid #0f172a',
                          borderRadius: '8px',
                          backgroundColor: '#ffffff',
                          flexShrink: 0,
                          textAlign: 'center'
                        }}
                      >
                        <QRCodeSVG
                          value={item.qrPayload}
                          size={esTamanoPequeno ? 92 : 188}
                          level="M"
                          includeMargin={false}
                        />
                        <div
                          style={{
                            fontSize: esTamanoPequeno ? '7.5px' : '11px',
                            fontWeight: '900',
                            color: '#0369a1',
                            marginTop: '3px'
                          }}
                        >
                          ESCANEAR CON CÁMARA
                        </div>
                      </div>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: esTamanoPequeno ? '15px' : '28px',
                            fontWeight: '900',
                            color: '#0369a1',
                            fontFamily: 'monospace',
                            letterSpacing: '0.5px'
                          }}
                        >
                          {item.codigo}
                        </div>
                        <div
                          style={{
                            fontSize: esTamanoPequeno ? '13px' : '22px',
                            fontWeight: '900',
                            color: '#0f172a',
                            margin: esTamanoPequeno ? '3px 0' : '8px 0',
                            lineHeight: '1.2'
                          }}
                        >
                          {item.nombre}
                        </div>
                        <div
                          style={{
                            fontSize: esTamanoPequeno ? '10.5px' : '16px',
                            color: '#334155',
                            fontWeight: '700'
                          }}
                        >
                          {item.subtitulo1}
                        </div>
                        <div
                          style={{
                            fontSize: esTamanoPequeno ? '10px' : '15px',
                            color: '#475569',
                            marginTop: esTamanoPequeno ? '3px' : '6px',
                            fontWeight: '600'
                          }}
                        >
                          📍 {item.subtitulo2}
                        </div>

                        {/* Botón de prueba rápida solo visible en pantalla (no sale impreso en el sticker) */}
                        <div className="no-print" style={{ marginTop: '6px' }}>
                          <a
                            href={item.qrPayload}
                            target="_blank"
                            rel="noreferrer"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontSize: '10px',
                              fontWeight: '800',
                              color: '#0284c7',
                              textDecoration: 'none',
                              backgroundColor: '#f0f9ff',
                              padding: '3px 7px',
                              borderRadius: '5px',
                              border: '1px solid #bae6fd'
                            }}
                          >
                            <ExternalLink size={11} /> Probar apertura en App Móvil
                          </a>
                        </div>
                      </div>
                    </div>

                    {/* PIE DEL STICKER */}
                    <div
                      style={{
                        borderTop: '1.5px dashed #94a3b8',
                        paddingTop: esTamanoPequeno ? '5px' : '10px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: esTamanoPequeno ? '9.5px' : '14px',
                        color: '#0f172a',
                        fontWeight: '800'
                      }}
                    >
                      <span>🛡️ {item.norma}</span>
                      <span>📲 app.igcintegra.com • J-507899632</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const btnMiniCheckStyle = {
  padding: '3px 8px',
  backgroundColor: '#ffffff',
  border: '1px solid #cbd5e1',
  borderRadius: '5px',
  fontSize: '10.5px',
  fontWeight: '700',
  color: '#334155',
  cursor: 'pointer'
};