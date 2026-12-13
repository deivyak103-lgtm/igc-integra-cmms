import React, { useState, useEffect, useRef } from 'react';
import { db } from '../../config/firebase';
import {
  collection,
  getDocs,
  addDoc,
  setDoc,
  doc
} from 'firebase/firestore';

import CorporateLogo from '../../components/CorporateLogo';
import {
  getEquipment,
  getZones,
  updateEquipment
} from '../../services/assetsService';
import { updateBudget, saveMasterCatalogItem } from '../../services/financeService';
import { INITIAL_SALES_CATALOG_SEED } from '../finance/SalesCatalogPortal';

import {
  ClipboardList,
  Cpu,
  Play,
  Square,
  Camera,
  MessageSquare,
  Send,
  Wind,
  ShoppingBag,
  Trash2,
  Share2,
  MessageCircle,
  Printer,
  Building2,
  Monitor,
  LogOut,
  QrCode,
  Wrench,
  ExternalLink,
  Download,
  Smartphone,
  X
} from 'lucide-react';

// ============================================================================
// CONSTANTES Y CATÁLOGOS TÉCNICOS DE LA APLICACIÓN MÓVIL NATIVA PWA
// ============================================================================
const STORAGE_KEYS_SALES = {
  SALES_CATALOG: 'igc_sales_catalog_v1',
  SALES_QUOTES: 'igc_sales_quotes_v1'
};

const CATEGORIAS_PRODUCTOS_MOVIL = [
  'Gases Medicinales y Vacío Clínico (NFPA 99)',
  'Equipos de Climatización, Chillers y UMAs (HVAC)',
  'Electromedicina, Monitores y Soporte de Vida',
  'Esterilización, Autoclaves y Vapor Clínico',
  'Filtros Absolutos HEPA, Prefiltros y Calidad de Aire',
  'Potencia Eléctrica, UPS Clínicos y Tableros Aislados',
  'Señalética en Acero Inoxidable y Mobiliario Clínico',
  'Kits de Repuestos, Sellos Mecánicos y Consumibles'
];

const CANALES_GRUPALES = [
  {
    id: 'CANAL_GENERAL',
    nombre: '🏢 Canal General IGC INTEGRA'
  },
  {
    id: 'CANAL_OPERACIONES',
    nombre: '🛠️ Operaciones, OTs y Campo'
  },
  {
    id: 'CANAL_COMERCIAL',
    nombre: '💼 Presupuestos, Ventas y Administración'
  }
];

const DIRECTORIO_BASE_DM = [
  {
    id: 'ceo-deivy-melendez-oficial',
    nombre: 'Ing. Deivy Meléndez',
    cargo: 'Presidente / CEO',
    email: 'deivy.melendez@igcintegra.com',
    rol: 'CEO'
  },
  {
    id: 'dir-jesus-diaz',
    nombre: 'Ing. Jesús Díaz',
    cargo: 'Co-Fundador / Director Técnico',
    email: 'jesus.diaz@igcintegra.com',
    rol: 'DIRECTOR_OPERACIONES'
  },
  {
    id: 'coord-jesus-ramos',
    nombre: 'Jesús Ramos',
    cargo: 'Socio / Coordinador de Mantenimiento',
    email: 'jesus.ramos@igcintegra.com',
    rol: 'COORDINADOR_SEDE'
  }
];

const TIPOS_AMBIENTE_MOVIL = [
  {
    id: 'QUIROFANO_CAT1',
    nombre: '⚕️ Quirófano Hospitalario (ASHRAE 170 / NFPA 99)',
    tempInteriorC: 20,
    achRenovaciones: 20,
    pctAireExterior: 30,
    wIluminacionM2: 25,
    calorPersonaBTU: 1000
  },
  {
    id: 'UCI_CUIDADOS_INTENSIVOS',
    nombre: '🏥 Unidad de Cuidados Intensivos (UCI)',
    tempInteriorC: 21,
    achRenovaciones: 6,
    pctAireExterior: 25,
    wIluminacionM2: 18,
    calorPersonaBTU: 600
  },
  {
    id: 'IMAGENOLOGIA_TOMOGRAFIA',
    nombre: '☢️ Sala de Tomografía / Resonancia / Rayos X',
    tempInteriorC: 19,
    achRenovaciones: 6,
    pctAireExterior: 20,
    wIluminacionM2: 15,
    calorPersonaBTU: 550
  },
  {
    id: 'HOSPITALIZACION_CONSULTORIO',
    nombre: '🩺 Habitación Hospitalización / Consultorio',
    tempInteriorC: 22,
    achRenovaciones: 4,
    pctAireExterior: 15,
    wIluminacionM2: 12,
    calorPersonaBTU: 450
  },
  {
    id: 'OFICINA_COMERCIAL',
    nombre: '🏢 Oficina Corporativa / Sala de Juntas / Local',
    tempInteriorC: 23,
    achRenovaciones: 2,
    pctAireExterior: 10,
    wIluminacionM2: 12,
    calorPersonaBTU: 450
  }
];

const TIPOS_PAREDES_MOVIL = [
  {
    id: 'BLOQUE_ESTANDAR',
    nombre: 'Bloque de arcilla/concreto 15 cm frisado (U = 2.15 W/m²K)',
    uValue: 2.15
  },
  {
    id: 'CONCRETO_ARMADO',
    nombre: 'Muro de concreto armado sin aislar (U = 2.85 W/m²K)',
    uValue: 2.85
  },
  {
    id: 'DRYWALL_AISLADO',
    nombre: 'Tabiquería Drywall con lana mineral interna (U = 0.95 W/m²K)',
    uValue: 0.95
  },
  {
    id: 'PARED_DOBLE_CAMARA',
    nombre: 'Pared doble con cámara de aire / anime (U = 0.85 W/m²K)',
    uValue: 0.85
  },
  {
    id: 'PANEL_PIR_QUIRURGICO',
    nombre: 'Panel Termoacústico PIR Quirúrgico (U = 0.45 W/m²K)',
    uValue: 0.45
  }
];

const TIPOS_TECHO_MOVIL = [
  {
    id: 'ENTREPISO_CLIMATIZADO',
    nombre: 'Entrepiso intermedio con piso climatizado arriba (U = 0.55)',
    uValue: 0.55
  },
  {
    id: 'ENTREPISO_NO_CLIMATIZADO',
    nombre: 'Entrepiso bajo área no climatizada (U = 1.35)',
    uValue: 1.35
  },
  {
    id: 'AZOTEA_AISLADA',
    nombre: 'Azotea superior impermeabilizada con aislante (U = 1.15)',
    uValue: 1.15
  },
  {
    id: 'AZOTEA_EXPUESTA_SOL',
    nombre: 'Placa / Techo expuesto directo al sol sin aislar (U = 2.75)',
    uValue: 2.75
  }
];

const CAPACIDADES_COMERCIALES_HVAC = [
  { btu: 12000, tr: 1.0, nombre: 'Unidad 12,000 BTU/h (1.0 TR)' },
  { btu: 18000, tr: 1.5, nombre: 'Unidad 18,000 BTU/h (1.5 TR)' },
  { btu: 24000, tr: 2.0, nombre: 'Unidad 24,000 BTU/h (2.0 TR)' },
  { btu: 36000, tr: 3.0, nombre: 'Unidad 36,000 BTU/h (3.0 TR)' },
  { btu: 48000, tr: 4.0, nombre: 'Unidad 48,000 BTU/h (4.0 TR)' },
  { btu: 60000, tr: 5.0, nombre: 'Unidad 60,000 BTU/h (5.0 TR)' },
  { btu: 90000, tr: 7.5, nombre: 'UMA / Compacto 90,000 BTU/h (7.5 TR)' },
  { btu: 120000, tr: 10.0, nombre: 'UMA / Compacto 120,000 BTU/h (10.0 TR)' },
  { btu: 180000, tr: 15.0, nombre: 'Sistema Agua Helada / UMA 180,000 BTU/h (15.0 TR)' },
  { btu: 240000, tr: 20.0, nombre: 'Sistema Agua Helada / UMA 240,000 BTU/h (20.0 TR)' }
];

const formatoMonedaPropuesta = (numero) => {
  const val = Number(numero) || 0;
  return val.toLocaleString('de-DE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
};

const formatearFechaDDMMYYYY = (fechaISO) => {
  if (!fechaISO) return '14/11/2026';
  if (fechaISO.includes('/')) return fechaISO;
  const partes = String(fechaISO).slice(0, 10).split('-');
  if (partes.length === 3) {
    return `${partes[2]}/${partes[1]}/${partes[0]}`;
  }
  return fechaISO;
};

// Generador secuencial iniciando desde OT-00100
const obtenerSiguienteFolioOTMovil = (listaOrdenes = []) => {
  const nums = (Array.isArray(listaOrdenes) ? listaOrdenes : [])
    .map((o) => {
      const m = String(o?.folio || '').match(/(\d+)/);
      return m ? parseInt(m[1], 10) : 0;
    })
    .filter((n) => !isNaN(n) && n >= 100 && n < 90000);

  const proximo = nums.length > 0 ? Math.max(...nums) + 1 : 100;
  return `OT-${String(proximo).padStart(5, '0')}`;
};

// ============================================================================
// DISPARADOR NATIVO DE WHATSAPP MEDIANTE ETIQUETA <a> (SIN BLOQUEO EN SAFARI iOS)
// ============================================================================
const abrirEnlaceWhatsAppDirecto = (telefonoDestino, textoMensaje) => {
  let tlfLimpio = String(telefonoDestino || '').replace(/\D/g, '');
  if (tlfLimpio.startsWith('0')) {
    tlfLimpio = '58' + tlfLimpio.slice(1);
  }

  const textoCodificado = encodeURIComponent(textoMensaje);
  const urlFinal = tlfLimpio
    ? `https://wa.me/${tlfLimpio}?text=${textoCodificado}`
    : `https://wa.me/?text=${textoCodificado}`;

  const linkNativo = document.createElement('a');
  linkNativo.href = urlFinal;
  linkNativo.target = '_blank';
  linkNativo.rel = 'noopener noreferrer';
  document.body.appendChild(linkNativo);
  linkNativo.click();
  document.body.removeChild(linkNativo);
};

export default function MobileFieldApp({
  sedeActivaId = 'TODAS',
  sedeActivaNombre = 'Todas las Sedes Consolidado',
  usuarioActivo,
  modoPantallaCompleta = false,
  sedesDisponibles = [],
  onCambiarSede,
  onIrAEscritorioERP,
  onCerrarSesion,
  registrarAuditoriaBorrado
}) {
  // 1. Navegación Superior Fija de 5 Botones:
  // 'OTS' | 'ACTIVOS' | 'VENTAS' | 'CALC_BTU' | 'CHAT'
  const [navInferior, setNavInferior] = useState('OTS');

  // 2. Las 4 Pestañas de la OT activa:
  // 'INFO' | 'ACTIVIDADES' | 'RECURSOS' | 'FIRMAS'
  const [pestanaOT, setPestanaOT] = useState('ACTIVIDADES');

  const [ordenes, setOrdenes] = useState([]);
  const [equipos, setEquipos] = useState([]);
  const [sedesRaiz, setSedesRaiz] = useState([]);
  const [otActiva, setOtActiva] = useState(null);
  const [busquedaActivos, setBusquedaActivos] = useState('');
  const [notificacion, setNotificacion] = useState('');

  // Controlador de Instalación Nativa PWA en Android y Apple (iPhone / iPad)
  const [eventoInstalacionPWA, setEventoInstalacionPWA] = useState(null);
  const [modalInstalarAppAbierto, setModalInstalarAppAbierto] = useState(false);
  const [appYaInstalada, setAppYaInstalada] = useState(() => {
    try {
      return (
        window.matchMedia('(display-mode: standalone)').matches ||
        window.navigator.standalone === true
      );
    } catch {
      return false;
    }
  });

  // Estado para el Activo o Área detectada al escanear un Sticker QR físico
  const [activoEscaneadoQR, setActivoEscaneadoQR] = useState(null);
  const [modalCrearOTDesdeQR, setModalCrearOTDesdeQR] = useState({
    abierto: false,
    equipo: null,
    tituloFalla: '',
    tipoOT: 'Correctivo Emergencia',
    prioridad: 'Crítica NFPA 99'
  });

  // Control del Botón Start / Stop de Tiempo en Campo (Pestaña Actividades)
  const [cronometroActivo, setCronometroActivo] = useState(false);

  // Control de Recursos Consumidos en Campo (Pestaña Recursos)
  const [nuevoRepuestoCampo, setNuevoRepuestoCampo] = useState({
    nombre: '',
    cantidad: 1,
    horasHombre: 2
  });

  // Control de Pizarra Táctil Digital de Firma (Pestaña Firmas)
  const canvasRef = useRef(null);
  const [dibujando, setDibujando] = useState(false);
  const [clienteFirmante, setClienteFirmante] = useState({
    nombre: '',
    cargo: 'Jefe de Servicio Clínico / Ingeniería'
  });

  // ============================================================================
  // ESTADOS DE LA PESTAÑA MÓVIL 3: VENTAS Y COTIZADOR RÁPIDO
  // ============================================================================
  const [subVistaVentasMovil, setSubVistaVentasMovil] = useState('CATALOGO');
  const [catalogoVentas, setCatalogoVentas] = useState([]);
  const [busquedaVentasMovil, setBusquedaVentasMovil] = useState('');
  const [categoriaVentasMovil, setCategoriaVentasMovil] = useState('TODAS');

  const [carritoMovil, setCarritoMovil] = useState([
    {
      id: 'prod-nfpa-003',
      codigo: 'TOM-CHEM-O2',
      nombre: 'TOMA MURAL PARA GASES MEDICINALES (O2 / VAC / AIRE) CONEXIÓN CHEMETRON / DISS',
      marcaModelo: 'Ohio Medical / Grado Hospitalario UL',
      incluyeEspecificaciones:
        'CUERPO BASE DE EMPOTRAR CON TUBO DE COBRE TIPO K SOLDADO DE FÁBRICA, PLACA FRONTAL CROMADA Y DOBLE VÁLVULA CHECK',
      tiempoEntrega: 'Entrega Inmediata (En Stock)',
      garantia: '12 Meses',
      unidad: 'UND',
      cantidad: 5,
      costoBaseUnitarioUSD: 45.0,
      precioCatalogoUSD: 69.75,
      precioUnitarioOfertaUSD: 69.75
    }
  ]);

  const [clienteVentaMovil, setClienteVentaMovil] = useState({
    sedeId: '',
    codigoCliente: 'CLI',
    codigoOferta: 'P001-CLI-112026',
    clienteNombre: '',
    clienteRif: 'J-00000000-0',
    direccionFiscal: 'Caracas, Distrito Capital',
    telefonoCliente: '0212-0000000',
    emailCliente: 'serviciosgenerales@clinica.com',
    atencionA: 'Ing. Jefe de Mantenimiento',
    cargoAtencion: 'Mantenimiento Técnico / Ingeniería',
    tituloGeneralOferta: 'Suministro de Equipamiento e Insumos Hospitalarios',
    condicionPago: '50% Anticipo con la Orden de compra',
    validezDias: '5 Dias.',
    tiempoProcura: 'Entrega Inmediata',
    tiempoEjecucion: '2 dias',
    garantiaGeneral: '12 Meses contra defectos de fábrica',
    aplicaIVA: true
  });

  const [nuevoEquipoVentaMovil, setNuevoEquipoVentaMovil] = useState({
    codigo: 'EQ-MOV-01',
    nombre: '',
    marcaModelo: '',
    categoria: CATEGORIAS_PRODUCTOS_MOVIL[0],
    incluyeEspecificaciones: '',
    costoCompraUSD: 100,
    porcentajeMargen: 35,
    precioVentaUSD: 135,
    fotoUrl: ''
  });

  const [cotizacionMovilParaImprimir, setCotizacionMovilParaImprimir] = useState(null);

  // ============================================================================
  // ESTADOS DE LA PESTAÑA MÓVIL 4: CALCULADORA DE CAPACIDAD HVAC EN BTU/h
  // ============================================================================
  const [calcMovil, setCalcMovil] = useState({
    nombreArea: 'Quirófano / Sala Evaluada en Campo',
    tipoAmbienteId: 'QUIROFANO_CAT1',
    largoM: 6.5,
    anchoM: 6.0,
    alturaM: 3.0,
    tempExteriorC: 33,
    tempInteriorC: 20,
    tipoParedId: 'DRYWALL_AISLADO',
    paredesSolCount: 1,
    tipoTechoId: 'ENTREPISO_CLIMATIZADO',
    areaVentanasM2: 2.0,
    personasCount: 8,
    calorPorPersonaBTU: 1000,
    potenciaEquiposW: 2200,
    wIluminacionM2: 25,
    renovacionesACH: 20,
    pctAireExterior: 30,
    factorSeguridadPct: 10
  });

  // ============================================================================
  // ESTADOS DE LA PESTAÑA MÓVIL 5: CHAT GRUPAL Y MENSAJES PRIVADOS 1 A 1
  // ============================================================================
  const [modoChatMovil, setModoChatMovil] = useState('GRUPAL');
  const [canalGrupalActivo, setCanalGrupalActivo] = useState('CANAL_OPERACIONES');
  const [usuariosDirectorio, setUsuariosDirectorio] = useState(DIRECTORIO_BASE_DM);
  const [destinatarioDM, setDestinatarioDM] = useState(DIRECTORIO_BASE_DM[0]);
  const [mensajesChat, setMensajesChat] = useState([]);
  const [textoMensaje, setTextoMensaje] = useState('');
  const chatScrollRef = useRef(null);

  const miEmailActual = (
    usuarioActivo?.emailCorporativo ||
    usuarioActivo?.email ||
    'deivy.melendez@igcintegra.com'
  ).toLowerCase();

  const miNombreActual = usuarioActivo?.nombre || 'Ing. Deivy Meléndez';

  const ejecutarLogAuditoria = async (datos) => {
    if (typeof registrarAuditoriaBorrado === 'function') {
      await registrarAuditoriaBorrado({ ...datos, usuario: usuarioActivo });
    } else if (typeof window !== 'undefined' && typeof window.registrarAuditoriaIGC === 'function') {
      await window.registrarAuditoriaIGC({ ...datos, usuario: usuarioActivo });
    }
  };

  useEffect(() => {
    const capturarEventoInstall = (e) => {
      e.preventDefault();
      setEventoInstalacionPWA(e);
    };

    const detectarInstalacionCompletada = () => {
      setAppYaInstalada(true);
      setModalInstalarAppAbierto(false);
    };

    window.addEventListener('beforeinstallprompt', capturarEventoInstall);
    window.addEventListener('appinstalled', detectarInstalacionCompletada);

    return () => {
      window.removeEventListener('beforeinstallprompt', capturarEventoInstall);
      window.removeEventListener('appinstalled', detectarInstalacionCompletada);
    };
  }, []);

  useEffect(() => {
    cargarDatosTerminalMovil();
    cargarCatalogoVentasMovil();
    cargarDirectorioYMensajesChat();
  }, [sedeActivaId]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [mensajesChat, navInferior, modoChatMovil, canalGrupalActivo, destinatarioDM]);

  const mostrarAlerta = (texto) => {
    setNotificacion(texto);
    setTimeout(() => setNotificacion(''), 4200);
  };

  const manejarClickInstalarApp = async () => {
    if (eventoInstalacionPWA) {
      try {
        eventoInstalacionPWA.prompt();
        const resultado = await eventoInstalacionPWA.userChoice;
        if (resultado.outcome === 'accepted') {
          setEventoInstalacionPWA(null);
          setAppYaInstalada(true);
          mostrarAlerta('✅ Aplicación IGC INTEGRA instalada en tu teléfono.');
        }
        return;
      } catch {
        // Guía manual
      }
    }
    setModalInstalarAppAbierto(true);
  };

  // ============================================================================
  // CARGA DE ÓRDENES DE TRABAJO, SEDES, EQUIPOS Y DETECTOR DE STICKERS QR
  // ============================================================================
  const cargarDatosTerminalMovil = async () => {
    try {
      const [listaEq, listaZonas] = await Promise.all([getEquipment(), getZones()]);
      const eqSeguros = Array.isArray(listaEq) ? listaEq : [];
      const zonasSeguras = Array.isArray(listaZonas) ? listaZonas : [];

      setEquipos(eqSeguros);

      const principales = zonasSeguras.filter(
        (z) => !z.parentId || z.parentId === 'ROOT' || z.tipo === 'SEDE'
      );
      setSedesRaiz(principales);

      let idsBorrados = new Set();
      try {
        const arrDel = JSON.parse(localStorage.getItem('igc_deleted_workorders_ids') || '[]');
        if (Array.isArray(arrDel)) idsBorrados = new Set(arrDel);
      } catch {
        // Ignorar
      }

      const mapaOTs = new Map();
      try {
        const snap = await getDocs(collection(db, 'workOrders'));
        snap.forEach((d) => {
          if (!idsBorrados.has(d.id)) {
            mapaOTs.set(d.id, { id: d.id, ...d.data() });
          }
        });
      } catch {
        // Respaldo local
      }

      const locales = JSON.parse(localStorage.getItem('igc_workorders_cache') || '[]');
      if (Array.isArray(locales)) {
        locales.forEach((loc) => {
          if (loc && loc.id && !idsBorrados.has(loc.id) && !mapaOTs.has(loc.id)) {
            mapaOTs.set(loc.id, loc);
          }
        });
      }

      const listaOTs = Array.from(mapaOTs.values());

      // RECEPTOR INTELIGENTE DE ESCANEO QR DESDE LA CÁMARA DEL TELÉFONO
      const paramsUrl = new URLSearchParams(window.location.search);
      const qrCodeParam = paramsUrl.get('qr');
      const qrEquipoIdParam = paramsUrl.get('equipoId') || paramsUrl.get('id');
      const qrZonaIdParam = paramsUrl.get('zonaId');
      const qrTipoParam = paramsUrl.get('tipo');

      if (qrCodeParam || qrEquipoIdParam || qrZonaIdParam) {
        if (qrTipoParam === 'LOCATION' || qrZonaIdParam) {
          const zonaEncontrada = zonasSeguras.find(
            (z) =>
              (qrZonaIdParam && String(z.id) === String(qrZonaIdParam)) ||
              (qrCodeParam &&
                String(z.codigo || z.code || '').toUpperCase() ===
                  String(qrCodeParam).toUpperCase())
          );

          if (zonaEncontrada) {
            setBusquedaActivos(zonaEncontrada.nombre || zonaEncontrada.codigo || '');
            setNavInferior('ACTIVOS');
            mostrarAlerta(
              `📍 Área escaneada vía QR: ${zonaEncontrada.codigo} — ${zonaEncontrada.nombre}`
            );
          }
        } else {
          const equipoEncontrado = eqSeguros.find(
            (e) =>
              (qrEquipoIdParam && String(e.id) === String(qrEquipoIdParam)) ||
              (qrCodeParam &&
                String(e.codigo || e.code || '').toUpperCase() ===
                  String(qrCodeParam).toUpperCase())
          );

          if (equipoEncontrado) {
            setActivoEscaneadoQR(equipoEncontrado);
            setBusquedaActivos(equipoEncontrado.codigo || equipoEncontrado.nombre || '');

            const otDelEquipo = listaOTs.find(
              (o) =>
                (o.equipoId && String(o.equipoId) === String(equipoEncontrado.id)) ||
                (o.equipoCodigo &&
                  String(o.equipoCodigo).toUpperCase() ===
                    String(equipoEncontrado.codigo).toUpperCase()) ||
                (o.equipoNombre &&
                  String(o.equipoNombre).toLowerCase() ===
                    String(equipoEncontrado.nombre).toLowerCase())
            );

            if (otDelEquipo) {
              setOrdenes(listaOTs);
              setOtActiva(otDelEquipo);
              setNavInferior('OTS');
              setPestanaOT('INFO');
              mostrarAlerta(
                `📲 QR Detectado: ${equipoEncontrado.codigo}. Orden ${otDelEquipo.folio} abierta.`
              );
              return;
            } else {
              setOrdenes(listaOTs);
              setNavInferior('ACTIVOS');
              mostrarAlerta(
                `📲 QR Detectado: ${equipoEncontrado.codigo} — ${equipoEncontrado.nombre}`
              );
              return;
            }
          }
        }
      }

      const filtradas = listaOTs.filter((o) => {
        if (!sedeActivaId || sedeActivaId === 'TODAS') return true;
        return !o.sedeId || o.sedeId === sedeActivaId;
      });

      setOrdenes(filtradas);
      if (filtradas.length > 0 && !otActiva) {
        setOtActiva(filtradas[0]);
        setClienteFirmante({
          nombre: filtradas[0].firmadoPorCliente || '',
          cargo: filtradas[0].cargoFirmante || 'Coordinación Clínica / Mantenimiento'
        });
      } else if (filtradas.length === 0) {
        setOtActiva(null);
      } else if (otActiva) {
        const actualizada = filtradas.find((x) => x.id === otActiva.id);
        setOtActiva(actualizada || filtradas[0] || null);
      }
    } catch (error) {
      console.error('Error cargando App Móvil:', error);
    }
  };

  const crearOrdenEnSitioDesdeMovil = async (e) => {
    e.preventDefault();
    const eq = modalCrearOTDesdeQR.equipo;
    if (!eq || !modalCrearOTDesdeQR.tituloFalla.trim()) return;

    const todasLocales = JSON.parse(localStorage.getItem('igc_workorders_cache') || '[]');
    const folioNuevo = obtenerSiguienteFolioOTMovil(
      todasLocales.length > 0 ? todasLocales : ordenes
    );
    const otId = `ot-${Date.now()}`;

    const nuevaOT = {
      id: otId,
      folio: folioNuevo,
      titulo: modalCrearOTDesdeQR.tituloFalla.trim(),
      title: modalCrearOTDesdeQR.tituloFalla.trim(),
      equipoId: eq.id,
      equipoCodigo: eq.codigo,
      equipoNombre: eq.nombre,
      equipmentName: eq.nombre,
      ubicacion: eq.ubicacion || sedeActivaNombre,
      sedeId: eq.sedeId || (sedeActivaId === 'TODAS' ? '' : sedeActivaId),
      zoneId: eq.sedeId || (sedeActivaId === 'TODAS' ? '' : sedeActivaId),
      tipo: modalCrearOTDesdeQR.tipoOT,
      prioridad: modalCrearOTDesdeQR.prioridad,
      priority: modalCrearOTDesdeQR.prioridad,
      tecnicoAsignado: `${miNombreActual} — Especialista en Campo`,
      assignedTo: miNombreActual,
      responsable: miNombreActual,
      fechaProgramada: new Date().toISOString().slice(0, 10),
      estado: 'En revisión',
      status: 'En revisión',
      avancePct: 0,
      fotosEvidencia: [],
      costoTotalUSD: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    try {
      await setDoc(doc(db, 'workOrders', otId), nuevaOT, { merge: true });
    } catch {
      // Fallback local
    }

    const otsLocales = [nuevaOT, ...(Array.isArray(todasLocales) ? todasLocales : [])];
    localStorage.setItem('igc_workorders_cache', JSON.stringify(otsLocales));

    setOrdenes((prev) => [nuevaOT, ...prev]);
    setOtActiva(nuevaOT);
    setModalCrearOTDesdeQR({
      abierto: false,
      equipo: null,
      tituloFalla: '',
      tipoOT: 'Correctivo Emergencia',
      prioridad: 'Crítica NFPA 99'
    });
    setNavInferior('OTS');
    setPestanaOT('ACTIVIDADES');
    mostrarAlerta(`✅ Orden ${nuevaOT.folio} abierta en sitio para ${eq.codigo}.`);
  };

  const cambiarEstadoEquipoDesdeMovil = async (eq, nuevoEstado) => {
    await updateEquipment(eq.id, { estado: nuevoEstado, status: nuevoEstado });
    setEquipos((prev) =>
      prev.map((item) => (item.id === eq.id ? { ...item, estado: nuevoEstado } : item))
    );
    if (activoEscaneadoQR?.id === eq.id) {
      setActivoEscaneadoQR((prev) => ({ ...prev, estado: nuevoEstado }));
    }
    mostrarAlerta(`🔄 Estado de ${eq.codigo} actualizado a "${nuevoEstado}".`);
  };

  // ============================================================================
  // LÓGICA DE VENTAS MÓVIL SINCRONIZADA CON CLOUD FIRESTORE + WHATSAPP DIRECTO
  // ============================================================================
  const cargarCatalogoVentasMovil = async () => {
    const listaNube = [];
    try {
      const snap = await getDocs(collection(db, 'salesCatalog'));
      snap.forEach((d) => listaNube.push({ id: d.id, ...d.data() }));
    } catch {
      // Fallback local
    }

    const guardadosLocal = JSON.parse(
      localStorage.getItem(STORAGE_KEYS_SALES.SALES_CATALOG) || '[]'
    );
    if (Array.isArray(guardadosLocal)) {
      guardadosLocal.forEach((loc) => {
        if (!listaNube.some((n) => n.codigo === loc.codigo)) {
          listaNube.push(loc);
        }
      });
    }

    const catalogoFinal =
      listaNube.length > 0 ? listaNube : INITIAL_SALES_CATALOG_SEED;

    setCatalogoVentas(catalogoFinal);
    localStorage.setItem(
      STORAGE_KEYS_SALES.SALES_CATALOG,
      JSON.stringify(catalogoFinal)
    );
  };

  const agregarEquipoACarritoMovil = (prod) => {
    const costoBase =
      (Number(prod.costoCompraUSD) || 0) + (Number(prod.costoFleteUSD) || 0);
    const precioPreset = Number(prod.precioVentaUSD) || 0;

    setCarritoMovil((prev) => {
      const idx = prev.findIndex((x) => x.codigo === prod.codigo);
      if (idx >= 0) {
        return prev.map((item, i) =>
          i === idx ? { ...item, cantidad: Number(item.cantidad) + 1 } : item
        );
      }
      return [
        ...prev,
        {
          id: prod.id,
          codigo: prod.codigo,
          nombre: prod.nombre,
          marcaModelo: prod.marcaModelo || '',
          incluyeEspecificaciones: prod.incluyeEspecificaciones || '',
          tiempoEntrega: prod.tiempoEntrega || 'Inmediata',
          garantia: prod.garantia || '12 Meses',
          unidad: prod.unidad || 'UND',
          cantidad: 1,
          costoBaseUnitarioUSD: costoBase,
          precioCatalogoUSD: precioPreset,
          precioUnitarioOfertaUSD: precioPreset
        }
      ];
    });

    mostrarAlerta(
      `🛒 "${prod.codigo}" agregado. Toca "Cotización (${carritoMovil.length + 1})" para ajustar precios o enviar.`
    );
  };

  const seleccionarSedeClienteEnVentasMovil = (idSede) => {
    const listaBusqueda = sedesRaiz.length > 0 ? sedesRaiz : sedesDisponibles;
    const sObj = (listaBusqueda || []).find((s) => s.id === idSede);
    if (!sObj) return;

    const abrev = (sObj.codigo || 'CLI').toUpperCase();
    const quotesGuardadas = JSON.parse(
      localStorage.getItem(STORAGE_KEYS_SALES.SALES_QUOTES) || '[]'
    );
    const corr = String(quotesGuardadas.length + 1).padStart(3, '0');

    setClienteVentaMovil((prev) => ({
      ...prev,
      sedeId: sObj.id,
      codigoCliente: abrev,
      codigoOferta: `P${corr}-${abrev}-112026`,
      clienteNombre: (sObj.nombre || '').toUpperCase(),
      clienteRif: sObj.rifCliente || 'J-00000000-0',
      direccionFiscal:
        sObj.direccionFiscal ||
        'Av. Panteón con calle Alameda, Urbanización San Bernardino, Caracas',
      telefonoCliente: sObj.telefonoCliente || '0212-0000000',
      emailCliente: sObj.emailCliente || 'serviciosgenerales@clinica.com',
      atencionA: sObj.atencionContacto || 'Ing. Jefe de Mantenimiento',
      cargoAtencion: sObj.cargoContacto || 'Mantenimiento Técnico'
    }));
  };

  const costoTotalCarritoMovilUSD = carritoMovil.reduce(
    (acc, it) =>
      acc + (Number(it.cantidad) || 0) * (Number(it.costoBaseUnitarioUSD) || 0),
    0
  );

  const subtotalVentaMovilUSD = carritoMovil.reduce(
    (acc, it) =>
      acc + (Number(it.cantidad) || 0) * (Number(it.precioUnitarioOfertaUSD) || 0),
    0
  );

  const ivaVentaMovilUSD = clienteVentaMovil.aplicaIVA
    ? Number((subtotalVentaMovilUSD * 0.16).toFixed(2))
    : 0;

  const totalGeneralVentaMovilUSD = Number(
    (subtotalVentaMovilUSD + ivaVentaMovilUSD).toFixed(2)
  );

  const gananciaNetaMovilUSD = Number(
    (subtotalVentaMovilUSD - costoTotalCarritoMovilUSD).toFixed(2)
  );

  const margenPorcentajeMovil =
    costoTotalCarritoMovilUSD > 0
      ? Number(((gananciaNetaMovilUSD / costoTotalCarritoMovilUSD) * 100).toFixed(1))
      : 100;

  const procesarCotizacionMovil = (accion = 'WHATSAPP') => {
    if (carritoMovil.length === 0) {
      alert('Selecciona primero al menos un equipo del catálogo.');
      return;
    }
    if (!clienteVentaMovil.clienteNombre.trim()) {
      alert('Ingresa el nombre del cliente para personalizar la cotización.');
      return;
    }

    const hoyISO = new Date().toISOString().slice(0, 10);
    const idDoc = 'vta-mov-' + Date.now();
    const nuevaOferta = {
      id: idDoc,
      ...clienteVentaMovil,
      fechaEmision: hoyISO,
      monedaOferta: 'Dolares, Tasa BCV.',
      ordenCompraANombreDe: 'IGC INTEGRA, C.A',
      items: carritoMovil,
      costoTotalRealUSD: Number(costoTotalCarritoMovilUSD.toFixed(2)),
      subtotalUSD: Number(subtotalVentaMovilUSD.toFixed(2)),
      ivaUSD: Number(ivaVentaMovilUSD.toFixed(2)),
      totalUSD: Number(totalGeneralVentaMovilUSD.toFixed(2)),
      gananciaNetaEstimadaUSD: gananciaNetaMovilUSD,
      margenPorcentaje: margenPorcentajeMovil,
      estadoCotizacion: 'Emitida desde App Móvil',
      vendedorResponsable: miNombreActual,
      createdAt: new Date().toISOString()
    };

    const prevQuotes = JSON.parse(
      localStorage.getItem(STORAGE_KEYS_SALES.SALES_QUOTES) || '[]'
    );
    localStorage.setItem(
      STORAGE_KEYS_SALES.SALES_QUOTES,
      JSON.stringify([nuevaOferta, ...prevQuotes])
    );

    setDoc(doc(db, 'salesQuotes', idDoc), nuevaOferta, { merge: true }).catch(
      () => {}
    );

    setCotizacionMovilParaImprimir(nuevaOferta);

    if (accion === 'IMPRIMIR_PDF') {
      mostrarAlerta(`📄 Generando Propuesta Oficial ${nuevaOferta.codigoOferta}...`);
      setTimeout(() => {
        window.print();
      }, 250);
      return;
    }

    const lineasEquipos = carritoMovil
      .map(
        (it, idx) =>
          `• *${idx + 1}. [${it.codigo}] ${it.nombre}*\n   Cant: ${it.cantidad} ${
            it.unidad || 'UND'
          } × $${formatoMonedaPropuesta(it.precioUnitarioOfertaUSD)} = *$${formatoMonedaPropuesta(
            Number(it.cantidad) * Number(it.precioUnitarioOfertaUSD)
          )} US$*`
      )
      .join('\n');

    const desgloseTotalesWA = nuevaOferta.aplicaIVA
      ? `💵 *Sub-Total "a":* $${formatoMonedaPropuesta(nuevaOferta.subtotalUSD)} US$\n` +
        `🧾 *16% IVA:* $${formatoMonedaPropuesta(nuevaOferta.ivaUSD)} US$\n` +
        `💰 *TOTAL GENERAL DE LA OFERTA:* *$${formatoMonedaPropuesta(nuevaOferta.totalUSD)} US$*`
      : `💰 *TOTAL GENERAL DE LA OFERTA:* *$${formatoMonedaPropuesta(
          nuevaOferta.totalUSD
        )} US$* _(Precios no incluyen IVA)_`;

    const textoWhatsApp =
      `*IGC INTEGRA, C.A. • RIF: J-507899632*\n` +
      `*PROPUESTA COMERCIAL N°: ${nuevaOferta.codigoOferta}*\n` +
      `📅 Fecha: ${formatearFechaDDMMYYYY(hoyISO)}\n\n` +
      `🏥 *Señores:* ${nuevaOferta.clienteNombre}\n` +
      `🆔 *RIF:* ${nuevaOferta.clienteRif}\n` +
      `👤 *At´n:* ${nuevaOferta.atencionA} (${nuevaOferta.cargoAtencion || 'Ingeniería'})\n\n` +
      `Estimados Señores,\nNos complace presentarles nuestra oferta (${nuevaOferta.tituloGeneralOferta}):\n\n` +
      `${lineasEquipos}\n\n` +
      `${desgloseTotalesWA}\n\n` +
      `*CONDICIONES COMERCIALES:*\n` +
      `• *Los precios ofertados son:* Dolares, Tasa BCV.\n` +
      `• *Colocar Orden de Compra a nombre de:* IGC INTEGRA, C.A\n` +
      `• *Validez de la oferta:* ${nuevaOferta.validezDias}\n` +
      `• *Procura / Entrega:* ${nuevaOferta.tiempoProcura}\n` +
      `• *Tiempo Ejecución y puesta en marcha:* ${nuevaOferta.tiempoEjecucion || 'Inmediata'}\n` +
      `• *Garantía:* ${nuevaOferta.garantiaGeneral || '12 Meses'}\n` +
      `• *Condiciones de Pago:* ${nuevaOferta.condicionPago}\n\n` +
      `_Emitido por: Ing. Deivy Meléndez — Presidente / CEO IGC INTEGRA, C.A._`;

    abrirEnlaceWhatsAppDirecto(nuevaOferta.telefonoCliente, textoWhatsApp);
  };

  const capturarFotoLigeraEquipoMovil = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxD = 250;
        const scale = img.width > maxD ? maxD / img.width : 1;
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const miniatura = canvas.toDataURL('image/jpeg', 0.65);
        setNuevoEquipoVentaMovil((prev) => ({ ...prev, fotoUrl: miniatura }));
        mostrarAlerta('📸 Foto ligera comprimida (~14 KB) lista.');
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };

  const guardarNuevoEquipoDesdeMovil = async (e) => {
    e.preventDefault();
    if (!nuevoEquipoVentaMovil.nombre.trim()) return;

    const codLimpio = nuevoEquipoVentaMovil.codigo.trim().toUpperCase();
    const idDoc = codLimpio.replace(/[^a-zA-Z0-9_-]/g, '_');

    const prodCreado = {
      id: idDoc,
      codigo: codLimpio,
      nombre: nuevoEquipoVentaMovil.nombre.trim().toUpperCase(),
      marcaModelo: nuevoEquipoVentaMovil.marcaModelo.trim(),
      categoria:
        nuevoEquipoVentaMovil.categoria || CATEGORIAS_PRODUCTOS_MOVIL[0],
      incluyeEspecificaciones: nuevoEquipoVentaMovil.incluyeEspecificaciones
        .trim()
        .toUpperCase(),
      unidad: 'UND',
      garantia: '12 Meses',
      tiempoEntrega: 'Entrega Inmediata',
      stockDisponible: 5,
      costoCompraUSD: Number(nuevoEquipoVentaMovil.costoCompraUSD) || 0,
      costoFleteUSD: 0,
      porcentajeMargen: Number(nuevoEquipoVentaMovil.porcentajeMargen) || 35,
      precioVentaUSD: Number(nuevoEquipoVentaMovil.precioVentaUSD) || 0,
      fotoUrl: nuevoEquipoVentaMovil.fotoUrl || '',
      updatedAt: new Date().toISOString()
    };

    const actualizados = [
      prodCreado,
      ...catalogoVentas.filter((p) => p.codigo !== codLimpio)
    ];
    setCatalogoVentas(actualizados);
    localStorage.setItem(
      STORAGE_KEYS_SALES.SALES_CATALOG,
      JSON.stringify(actualizados)
    );

    setDoc(doc(db, 'salesCatalog', idDoc), prodCreado, { merge: true }).catch(
      () => {}
    );

    agregarEquipoACarritoMovil(prodCreado);
    setSubVistaVentasMovil('COTIZACION_ACTIVA');
  };

  // ============================================================================
  // MOTOR DE CÁLCULO TÉRMICO HVAC EN CAMPO (BTU/h, TR, CFM Y SELECCIÓN DE EQUIPO)
  // ============================================================================
  const seleccionarPresetAmbienteMovil = (idPreset) => {
    const preset = TIPOS_AMBIENTE_MOVIL.find((a) => a.id === idPreset);
    if (!preset) return;

    setCalcMovil((prev) => ({
      ...prev,
      tipoAmbienteId: preset.id,
      tempInteriorC: preset.tempInteriorC,
      renovacionesACH: preset.achRenovaciones,
      pctAireExterior: preset.pctAireExterior,
      wIluminacionM2: preset.wIluminacionM2,
      calorPorPersonaBTU: preset.calorPersonaBTU
    }));
  };

  const calcularCargaTermicaMovilCompleta = () => {
    const largo = Math.max(1, Number(calcMovil.largoM) || 1);
    const ancho = Math.max(1, Number(calcMovil.anchoM) || 1);
    const alto = Math.max(2, Number(calcMovil.alturaM) || 2.5);

    const areaM2 = largo * ancho;
    const volumenM3 = areaM2 * alto;
    const volumenFt3 = volumenM3 * 35.3147;

    const tExt = Number(calcMovil.tempExteriorC) || 33;
    const tInt = Number(calcMovil.tempInteriorC) || 20;
    const deltaTC = Math.max(2, tExt - tInt);
    const deltaTF = deltaTC * 1.8;

    const perimetroM = 2 * (largo + ancho);
    const areaTotalParedesM2 = Math.max(
      0,
      perimetroM * alto - Number(calcMovil.areaVentanasM2 || 0)
    );
    const paredObj =
      TIPOS_PAREDES_MOVIL.find((p) => p.id === calcMovil.tipoParedId) ||
      TIPOS_PAREDES_MOVIL[0];

    const numExpuestas = Math.min(4, Math.max(0, Number(calcMovil.paredesSolCount) || 0));
    const fraccionExpuesta = numExpuestas / 4;
    const areaExt = areaTotalParedesM2 * fraccionExpuesta;
    const areaInt = areaTotalParedesM2 * (1 - fraccionExpuesta);

    const qParedesBTU = Math.round(
      (paredObj.uValue * areaExt * (deltaTC + 5) +
        paredObj.uValue * areaInt * (deltaTC * 0.45)) *
        3.41214
    );

    const techoObj =
      TIPOS_TECHO_MOVIL.find((t) => t.id === calcMovil.tipoTechoId) ||
      TIPOS_TECHO_MOVIL[0];
    const deltaTTecho =
      techoObj.id === 'AZOTEA_EXPUESTA_SOL'
        ? deltaTC + 12
        : techoObj.id === 'ENTREPISO_CLIMATIZADO'
        ? 3
        : deltaTC * 0.7;
    const qTechoBTU = Math.round(techoObj.uValue * areaM2 * deltaTTecho * 3.41214);

    const areaVidrio = Math.max(0, Number(calcMovil.areaVentanasM2) || 0);
    const qVentanasBTU = Math.round(areaVidrio * (3.2 * deltaTC + 240) * 3.41214);

    const personas = Math.max(0, Number(calcMovil.personasCount) || 0);
    const btuPersona = Math.max(350, Number(calcMovil.calorPorPersonaBTU) || 450);
    const qPersonasBTU = Math.round(personas * btuPersona);

    const wattsEq = Math.max(0, Number(calcMovil.potenciaEquiposW) || 0);
    const wattsLuz = areaM2 * (Number(calcMovil.wIluminacionM2) || 15);
    const qEquiposYLucesBTU = Math.round((wattsEq + wattsLuz) * 3.41214);

    const ach = Math.max(1, Number(calcMovil.renovacionesACH) || 4);
    const pctOA = Math.min(100, Math.max(5, Number(calcMovil.pctAireExterior) || 15)) / 100;
    const cfmPorRenovaciones = Math.round((volumenFt3 * ach) / 60);
    const cfmAireExterior = Math.round(cfmPorRenovaciones * pctOA);

    const qVentilacionBTU = Math.round(
      1.08 * cfmAireExterior * deltaTF * 0.35 + cfmAireExterior * 18.5 * 0.35
    );

    const subtotalBTU =
      qParedesBTU +
      qTechoBTU +
      qVentanasBTU +
      qPersonasBTU +
      qEquiposYLucesBTU +
      qVentilacionBTU;

    const factorSeg = Math.max(0, Number(calcMovil.factorSeguridadPct) || 10);
    const btuSeguridad = Math.round(subtotalBTU * (factorSeg / 100));
    const totalBTU = subtotalBTU + btuSeguridad;
    const totalTR = Number((totalBTU / 12000).toFixed(2));
    const totalKW = Number((totalBTU / 3412.14).toFixed(2));

    const cfmTermico = Math.round(totalTR * 400);
    const cfmDisenoFinal = Math.max(cfmTermico, cfmPorRenovaciones);

    const equipoRecomendado =
      CAPACIDADES_COMERCIALES_HVAC.find((c) => c.btu >= totalBTU) || {
        btu: Math.ceil(totalTR) * 12000,
        tr: Math.ceil(totalTR),
        nombre: `Sistema UMA / Chiller de ${Math.ceil(totalTR)} TR`
      };

    return {
      areaM2: Number(areaM2.toFixed(2)),
      volumenM3: Number(volumenM3.toFixed(2)),
      volumenFt3: Math.round(volumenFt3),
      deltaTC,
      qParedesBTU,
      qTechoBTU,
      qVentanasBTU,
      qPersonasBTU,
      qEquiposYLucesBTU,
      qVentilacionBTU,
      btuSeguridad,
      totalBTU,
      totalTR,
      totalKW,
      cfmDisenoFinal,
      cfmAireExterior,
      equipoRecomendado
    };
  };

  const resBTUMovil = calcularCargaTermicaMovilCompleta();

  const guardarCalculoMovilEnSede = async () => {
    const corr = String(Date.now()).slice(-3);
    const nuevaMem = {
      codigoMemoria: `MEM-CAMPO-${corr}`,
      fechaCalculo: new Date().toISOString().slice(0, 10),
      sedeId: sedeActivaId === 'TODAS' ? '' : sedeActivaId,
      codigoCliente: 'CAMPO',
      clienteNombre: sedeActivaNombre,
      nombreEspacioEvaluado: calcMovil.nombreArea,
      resultadoHVAC: {
        areaPisoM2: resBTUMovil.areaM2,
        volumenM3: resBTUMovil.volumenM3,
        totalBTU: resBTUMovil.totalBTU,
        totalTR: resBTUMovil.totalTR,
        cfmDisenoFinal: resBTUMovil.cfmDisenoFinal,
        equipoRecomendado: resBTUMovil.equipoRecomendado
      },
      ingenieroAutor: miNombreActual,
      createdAt: new Date().toISOString()
    };

    const actuales = JSON.parse(
      localStorage.getItem('igc_engineering_calculations_v1') || '[]'
    );
    localStorage.setItem(
      'igc_engineering_calculations_v1',
      JSON.stringify([{ ...nuevaMem, id: 'calc-' + Date.now() }, ...actuales])
    );

    mostrarAlerta(
      `✅ Memoria ${nuevaMem.codigoMemoria} (${resBTUMovil.totalBTU.toLocaleString()} BTU/h) sincronizada con el Módulo 11.`
    );
  };

  const enviarCalculoMovilABaseDatosAPU = async () => {
    const nuevaPartida = await saveMasterCatalogItem({
      codigo: `HVAC-${resBTUMovil.equipoRecomendado.tr}TR`,
      capitulo: 'CAPITULO II: CLIMATIZACIÓN HOSPITALARIA Y AGUA HELADA',
      subCapitulo: `CLIMATIZACIÓN PARA ${calcMovil.nombreArea.toUpperCase()}`,
      tituloPartida: `SUMINISTRO E INSTALACIÓN DE ${resBTUMovil.equipoRecomendado.nombre.toUpperCase()}`,
      descripcion: `EQUIPO DE CLIMATIZACIÓN DE CAPACIDAD CALCULADA EN CAMPO DE ${resBTUMovil.totalBTU.toLocaleString()} BTU/H (${resBTUMovil.totalTR} TR / ${resBTUMovil.cfmDisenoFinal} CFM)`,
      incluye: 'MEMORIA DE CÁLCULO TÉRMICO ASHRAE 170 Y PUESTA EN MARCHA',
      unidad: 'UND',
      precioUnitarioUSD: Math.round(resBTUMovil.totalTR * 980)
    });
    mostrarAlerta(`💼 Partida "${nuevaPartida.codigo}" enviada a tu Base de Datos APU.`);
  };

  const enviarCalculoMovilAlChat = () => {
    const resumen = `❄️ [Levantamiento HVAC en Campo — ${calcMovil.nombreArea}]: Área ${resBTUMovil.areaM2} m² (${resBTUMovil.volumenM3} m³) | ΔT=${resBTUMovil.deltaTC}°C ➔ Capacidad requerida: ${resBTUMovil.totalBTU.toLocaleString()} BTU/h (${resBTUMovil.totalTR} TR / ${resBTUMovil.cfmDisenoFinal} CFM).`;
    setTextoMensaje(resumen);
    setNavInferior('CHAT');
  };

  // ============================================================================
  // CARGA Y ENVÍO DE CHAT GRUPAL Y MENSAJES PRIVADOS 1 A 1 (DMs)
  // ============================================================================
  const construirClaveSalaPrivada = (emailA, emailB) => {
    const par = [String(emailA || '').toLowerCase(), String(emailB || '').toLowerCase()].sort();
    return `DM_${par[0]}__${par[1]}`;
  };

  const cargarDirectorioYMensajesChat = async () => {
    try {
      const guardadosU = JSON.parse(localStorage.getItem('igc_usuarios_registrados') || '[]');
      const combinadosU = [...DIRECTORIO_BASE_DM];

      if (Array.isArray(guardadosU)) {
        guardadosU.forEach((u) => {
          if (
            u.email &&
            u.email.toLowerCase() !== 'presidencia@igcintegra.com' &&
            !combinadosU.some((c) => c.email.toLowerCase() === u.email.toLowerCase())
          ) {
            combinadosU.push({
              id: u.id || 'usr-' + Date.now(),
              nombre: u.nombre,
              cargo: u.cargo || u.especialidad || 'Especialista',
              email: u.email.toLowerCase(),
              rol: u.rol || 'ESPECIALISTA'
            });
          }
        });
      }

      setUsuariosDirectorio(combinadosU);
      const localesM = JSON.parse(localStorage.getItem('igc_chat_cache_v1') || '[]');
      setMensajesChat(Array.isArray(localesM) ? localesM : []);
    } catch (error) {
      console.error('Error cargando chat móvil:', error);
    }
  };

  const adjuntarOTActivaAlMensaje = () => {
    if (!otActiva) return;
    const resumenOT = `[Ref. ${otActiva.folio} | ${otActiva.equipoNombre} | Avance: ${
      otActiva.avancePct || 0
    }%]: `;
    setTextoMensaje((prev) => `${resumenOT}${prev}`);
  };

  const enviarMensajeMovil = async (e) => {
    e.preventDefault();
    if (!textoMensaje.trim()) return;

    const esDM = modoChatMovil === 'PRIVADO_DM';
    const claveCanal = esDM
      ? construirClaveSalaPrivada(miEmailActual, destinatarioDM?.email)
      : canalGrupalActivo;

    const nuevoMsg = {
      id: 'msg-' + Date.now(),
      canal: claveCanal,
      esPrivado: esDM,
      autor: miNombreActual,
      autorEmail: miEmailActual,
      cargo: usuarioActivo?.cargo || 'Especialista en Campo',
      destinatarioNombre: esDM ? destinatarioDM?.nombre : 'Grupo',
      destinatarioEmail: esDM ? destinatarioDM?.email?.toLowerCase() : '',
      sedeContexto: sedeActivaId,
      texto: textoMensaje.trim(),
      fechaHora: new Date().toLocaleTimeString('es-VE', {
        hour: '2-digit',
        minute: '2-digit'
      }),
      timestamp: Date.now()
    };

    const actualizados = [...mensajesChat, nuevoMsg];
    setMensajesChat(actualizados);
    localStorage.setItem('igc_chat_cache_v1', JSON.stringify(actualizados));
    setTextoMensaje('');

    try {
      await addDoc(collection(db, 'igc_chat_messages'), nuevoMsg);
    } catch {
      // Sincronizado localmente
    }
  };

  const mensajesVisiblesMovil = mensajesChat.filter((m) => {
    if (modoChatMovil === 'GRUPAL') {
      return !m.esPrivado && (m.canal || 'CANAL_GENERAL') === canalGrupalActivo;
    }
    const claveEsperada = construirClaveSalaPrivada(miEmailActual, destinatarioDM?.email);
    return m.canal === claveEsperada;
  });

  // ============================================================================
  // PERSISTENCIA DE CAMBIOS DE LA OT, FOTOS Y PIZARRA TÁCTIL DE FIRMA
  // ============================================================================
  const persistirCambiosOT = async (otActualizada) => {
    setOtActiva(otActualizada);

    const todas = JSON.parse(localStorage.getItem('igc_workorders_cache') || '[]');
    const existe = Array.isArray(todas) && todas.some((x) => x.id === otActualizada.id);
    const nuevasTodas = existe
      ? todas.map((x) => (x.id === otActualizada.id ? otActualizada : x))
      : [otActualizada, ...(Array.isArray(todas) ? todas : [])];

    localStorage.setItem('igc_workorders_cache', JSON.stringify(nuevasTodas));
    setOrdenes((prev) => prev.map((x) => (x.id === otActualizada.id ? otActualizada : x)));

    try {
      if (otActualizada.id) {
        await setDoc(doc(db, 'workOrders', otActualizada.id), otActualizada, {
          merge: true
        });
      }
    } catch {
      // Sincronizado localmente
    }

    try {
      const estadoTraducido =
        otActualizada.estado === 'Terminada'
          ? 'Ejecutado (Con Acta)'
          : otActualizada.estado === 'En espera de material'
          ? 'Paralizado'
          : 'En Ejecución';

      const presupuestos = JSON.parse(localStorage.getItem('igc_budgets_cache_v2') || '[]');
      const coincidente = (Array.isArray(presupuestos) ? presupuestos : []).find(
        (b) =>
          b.id === otActualizada.presupuestoOrigenId ||
          b.workOrderId === otActualizada.id ||
          (otActualizada.presupuestoCodigo &&
            (b.codigo === otActualizada.presupuestoCodigo ||
              b.code === otActualizada.presupuestoCodigo))
      );
      if (coincidente) {
        await updateBudget(coincidente.id, { estadoOT: estadoTraducido });
      }
    } catch {
      // Sincronización opcional
    }
  };

  const manejarBotonStartStop = async () => {
    if (!otActiva) return;
    const horaActual = new Date().toLocaleTimeString('es-VE', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });

    if (!cronometroActivo) {
      setCronometroActivo(true);
      await persistirCambiosOT({
        ...otActiva,
        horaInicioReal: otActiva.horaInicioReal || horaActual,
        estado: otActiva.estado === 'Por Hacer' ? 'En revisión' : otActiva.estado
      });
      mostrarAlerta(`▶ Intervención iniciada a las ${horaActual}.`);
    } else {
      setCronometroActivo(false);
      await persistirCambiosOT({
        ...otActiva,
        horaFinReal: horaActual
      });
      mostrarAlerta(`⏹ Tiempo detenido. Hora fin registrada: ${horaActual}.`);
    }
  };

  const toggleSwitchActividad = async (idxActividad) => {
    if (!otActiva) return;
    const listaBase =
      Array.isArray(otActiva.actividades) && otActiva.actividades.length > 0
        ? otActiva.actividades
        : [
            {
              id: 'sw-1',
              descripcion: 'Inspección inicial y bloqueo de seguridad LOTO',
              completada: false
            },
            {
              id: 'sw-2',
              descripcion: 'Ejecución de protocolo técnico NFPA 99 en el activo',
              completada: false
            },
            {
              id: 'sw-3',
              descripcion: 'Pruebas funcionales y verificación de parámetros nominales',
              completada: false
            }
          ];

    const nuevasActividades = listaBase.map((act, i) =>
      i === idxActividad ? { ...act, completada: !act.completada } : act
    );

    const completadasCount = nuevasActividades.filter((a) => a.completada).length;
    const nuevoAvance = Math.round((completadasCount / nuevasActividades.length) * 100);

    await persistirCambiosOT({
      ...otActiva,
      actividades: nuevasActividades,
      avancePct: nuevoAvance
    });
  };

  const agregarRecursoCampo = async (e) => {
    e.preventDefault();
    if (!otActiva || !nuevoRepuestoCampo.nombre.trim()) return;

    const listaPrev = Array.isArray(otActiva.recursosCampo) ? otActiva.recursosCampo : [];
    const nuevoItem = {
      id: 'rec-' + Date.now(),
      nombre: nuevoRepuestoCampo.nombre.trim(),
      cantidad: Number(nuevoRepuestoCampo.cantidad) || 1,
      horasHombre: Number(nuevoRepuestoCampo.horasHombre) || 1,
      fecha: new Date().toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' })
    };

    await persistirCambiosOT({
      ...otActiva,
      recursosCampo: [nuevoItem, ...listaPrev]
    });
    setNuevoRepuestoCampo({ nombre: '', cantidad: 1, horasHombre: 2 });
    mostrarAlerta('Recurso y Horas-Hombre registrados en la OT.');
  };

  const capturarFotoEvidenciaMovil = (e) => {
    const file = e.target.files?.[0];
    if (!file || !otActiva) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = async () => {
        const canvas = document.createElement('canvas');
        const maxW = 640;
        const scale = img.width > maxW ? maxW / img.width : 1;
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const base64Comprimida = canvas.toDataURL('image/jpeg', 0.7);

        const fotosPrev = Array.isArray(otActiva.fotosEvidencia) ? otActiva.fotosEvidencia : [];
        await persistirCambiosOT({
          ...otActiva,
          fotosEvidencia: [
            {
              id: 'f-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
              fecha: new Date().toLocaleString('es-VE'),
              url: base64Comprimida
            },
            ...fotosPrev
          ]
        });
        mostrarAlerta('📸 Fotografía comprimida y anexada al expediente.');
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Eliminar fotografía subida por error desde la App Móvil + Registro en Bitácora CEO
  const eliminarFotoEvidenciaMovil = async (fotoId, idxFoto) => {
    if (!otActiva) return;
    if (!window.confirm('¿Deseas eliminar esta fotografía de evidencia de la OT?')) return;

    const fotosActuales = Array.isArray(otActiva.fotosEvidencia)
      ? otActiva.fotosEvidencia
      : [];
    const nuevasFotos = fotosActuales.filter((f, i) =>
      fotoId ? f.id !== fotoId : i !== idxFoto
    );

    await persistirCambiosOT({
      ...otActiva,
      fotosEvidencia: nuevasFotos
    });

    await ejecutarLogAuditoria({
      modulo: 'Módulo 9 - Terminal Móvil (PWA)',
      tipoRegistro: 'Fotografía de Evidencia Eliminada',
      codigo: otActiva.folio || 'OT',
      nombre: `Evidencia Fotográfica #${idxFoto + 1} de ${otActiva.folio}`,
      detalle: `Equipo: ${otActiva.equipoCodigo || ''} ${otActiva.equipoNombre}`
    });

    mostrarAlerta('🗑️ Fotografía eliminada y registrada en la Bitácora CEO.');
  };

  const obtenerCoordenadasCanvas = (e, canvas) => {
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: clientX - rect.left,
      y: clientY - rect.top
    };
  };

  const iniciarTrazoFirma = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const { x, y } = obtenerCoordenadasCanvas(e, canvas);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#0f172a';
    setDibujando(true);
  };

  const moverTrazoFirma = (e) => {
    if (!dibujando) return;
    if (e.cancelable) e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const { x, y } = obtenerCoordenadasCanvas(e, canvas);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const finalizarTrazoFirma = () => {
    setDibujando(false);
  };

  const limpiarPizarraFirma = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const guardarFirmaYCerrarActa = async () => {
    if (!otActiva) return;
    if (!clienteFirmante.nombre.trim()) {
      alert('Por favor ingresa el Nombre y Apellido de la persona que recibe conforme.');
      return;
    }

    let firmaDataUrl = otActiva.firmaClienteUrl || '';
    if (canvasRef.current) {
      firmaDataUrl = canvasRef.current.toDataURL('image/png');
    }

    await persistirCambiosOT({
      ...otActiva,
      estado: 'Terminada',
      status: 'Terminada',
      avancePct: 100,
      firmadoPorCliente: clienteFirmante.nombre.trim(),
      cargoFirmante: clienteFirmante.cargo.trim(),
      firmaClienteUrl: firmaDataUrl,
      fechaFirmaActa: new Date().toISOString()
    });
    mostrarAlerta('✅ Firma digital registrada y OT cerrada al 100%.');
  };

  const actividadesOT =
    otActiva && Array.isArray(otActiva.actividades) && otActiva.actividades.length > 0
      ? otActiva.actividades
      : [
          {
            id: 'sw-1',
            descripcion: 'Inspección inicial y bloqueo de seguridad LOTO',
            completada: false
          },
          {
            id: 'sw-2',
            descripcion: 'Ejecución de protocolo técnico NFPA 99 en el activo',
            completada: false
          },
          {
            id: 'sw-3',
            descripcion: 'Pruebas funcionales y verificación de parámetros nominales',
            completada: false
          }
        ];

  const equiposFiltradosMovil = (equipos || []).filter((e) => {
    if (sedeActivaId && sedeActivaId !== 'TODAS' && (e.sedeId || e.zoneId) !== sedeActivaId) {
      return false;
    }
    if (!busquedaActivos.trim()) return true;
    return `${e.codigo || ''} ${e.nombre || ''} ${e.ubicacion || ''} ${e.marca || ''}`
      .toLowerCase()
      .includes(busquedaActivos.toLowerCase());
  });

  const productosVentasFiltradosMovil = (catalogoVentas || []).filter((p) => {
    if (categoriaVentasMovil !== 'TODAS' && p.categoria !== categoriaVentasMovil) {
      return false;
    }
    if (!busquedaVentasMovil.trim()) return true;
    return `${p.codigo || ''} ${p.nombre || ''} ${p.marcaModelo || ''}`
      .toLowerCase()
      .includes(busquedaVentasMovil.toLowerCase());
  });

  const listaSedesParaSelector =
    sedesDisponibles && sedesDisponibles.length > 0 ? sedesDisponibles : sedesRaiz;

  const firmaCEOImagen = localStorage.getItem('igc_firma_ceo_base64') || '';

  return (
    <div
      style={{
        width: '100%',
        minHeight: modoPantallaCompleta ? '100dvh' : '820px',
        backgroundColor: '#f8fafc',
        display: 'flex',
        flexDirection: 'column'
      }}
    >
      {/* ESTILO DE IMPRESIÓN PDF LIMPIO SIN FECHA NI URL DEL NAVEGADOR */}
      <style>{`
        @media print {
          @page {
            size: portrait;
            margin: 0mm;
          }
          body {
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .no-print-mobile {
            display: none !important;
          }
          .only-print-mobile-quote {
            display: block !important;
            width: 100% !important;
            padding: 12mm 14mm !important;
            box-sizing: border-box !important;
            background: #ffffff !important;
            font-family: Calibri, 'Segoe UI', Arial, sans-serif !important;
            color: #000000 !important;
          }
        }
        .only-print-mobile-quote {
          display: none;
        }
      `}</style>

      {/* ====================================================================
          PLANTILLA PDF IDÉNTICA AL FORMATO EXCEL DE PROPUESTA IGC INTEGRA
         ==================================================================== */}
      {cotizacionMovilParaImprimir && (
        <div className="only-print-mobile-quote">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              marginBottom: '12px'
            }}
          >
            <div>
              <CorporateLogo height={64} />
              <div style={{ fontSize: '12px', fontWeight: '600', marginTop: '4px' }}>
                Rif: J-507899632
              </div>
            </div>

            <div
              style={{
                fontSize: '22px',
                fontWeight: '900',
                letterSpacing: '0.5px',
                marginTop: '18px'
              }}
            >
              PROPUESTA
            </div>

            <div
              style={{
                border: '1.5px solid #5b9bd5',
                borderRadius: '16px',
                padding: '10px 16px',
                fontSize: '12px',
                minWidth: '230px',
                lineHeight: '1.45'
              }}
            >
              <div style={{ fontWeight: '800', textDecoration: 'underline' }}>
                Fecha: {formatearFechaDDMMYYYY(cotizacionMovilParaImprimir.fechaEmision)}
              </div>
              <div style={{ fontWeight: '800' }}>
                At´n: {cotizacionMovilParaImprimir.atencionA}
              </div>
              <div style={{ fontWeight: '500', color: '#1e293b' }}>
                {cotizacionMovilParaImprimir.cargoAtencion || 'Mantenimiento Técnico'}
              </div>
              <div style={{ fontWeight: '800', marginTop: '4px' }}>
                Oferta N°: {cotizacionMovilParaImprimir.codigoOferta}
              </div>
            </div>
          </div>

          <div
            style={{
              border: '1.5px solid #5b9bd5',
              borderRadius: '18px',
              padding: '12px 18px',
              marginBottom: '12px',
              fontSize: '12px',
              lineHeight: '1.45'
            }}
          >
            <div style={{ fontWeight: '800' }}>Señores:</div>
            <div style={{ fontWeight: '900', fontSize: '13.5px' }}>
              {cotizacionMovilParaImprimir.clienteNombre}
            </div>
            <div>Rif: {cotizacionMovilParaImprimir.clienteRif}</div>
            <div>{cotizacionMovilParaImprimir.direccionFiscal}</div>
            <div style={{ marginTop: '5px', textDecoration: 'underline' }}>
              <strong>Telefonos:</strong> {cotizacionMovilParaImprimir.telefonoCliente}
            </div>
            {cotizacionMovilParaImprimir.emailCliente && (
              <div style={{ marginTop: '2px', textDecoration: 'underline' }}>
                <strong>E-mail:</strong> {cotizacionMovilParaImprimir.emailCliente}
              </div>
            )}
          </div>

          <div style={{ fontSize: '12px', marginBottom: '10px', lineHeight: '1.4' }}>
            <div>Estimados Señores,</div>
            <div>
              Nos complace presentarles nuestra oferta (
              <strong>
                {cotizacionMovilParaImprimir.tituloGeneralOferta ||
                  'Suministro de Equipamiento e Insumos'}
              </strong>
              ):
            </div>
          </div>

          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontSize: '11.5px',
              marginBottom: '14px'
            }}
          >
            <thead>
              <tr style={{ backgroundColor: '#dce6f1', border: '1.5px solid #8ea9db' }}>
                <th style={{ padding: '6px', border: '1px solid #8ea9db', width: '36px' }}>N°</th>
                <th style={{ padding: '6px', border: '1px solid #8ea9db', width: '90px' }}>Cod.</th>
                <th style={{ padding: '6px', border: '1px solid #8ea9db', width: '50px' }}>
                  Cant.
                </th>
                <th style={{ padding: '6px', border: '1px solid #8ea9db', textAlign: 'left' }}>
                  Descripcion
                </th>
                <th style={{ padding: '6px', border: '1px solid #8ea9db', width: '105px' }}>
                  P.Unitario US$
                </th>
                <th style={{ padding: '6px', border: '1px solid #8ea9db', width: '105px' }}>
                  Total US$
                </th>
              </tr>
            </thead>
            <tbody>
              {(cotizacionMovilParaImprimir.items || []).map((it, idx) => (
                <tr key={it.id || idx}>
                  <td style={{ padding: '6px', border: '1px solid #000', textAlign: 'center' }}>
                    {idx + 1}
                  </td>
                  <td style={{ padding: '6px', border: '1px solid #000', textAlign: 'center' }}>
                    {it.codigo}
                  </td>
                  <td style={{ padding: '6px', border: '1px solid #000', textAlign: 'center' }}>
                    {it.cantidad}
                  </td>
                  <td style={{ padding: '6px', border: '1px solid #000' }}>
                    <div style={{ fontWeight: '800' }}>{it.nombre}</div>
                    {it.marcaModelo && (
                      <div style={{ fontSize: '10.5px', color: '#1e293b' }}>
                        <strong>Marca / Modelo:</strong> {it.marcaModelo}
                      </div>
                    )}
                    {it.incluyeEspecificaciones && (
                      <div style={{ fontSize: '10.5px', marginTop: '2px' }}>
                        <strong>INCLUYE:</strong> {it.incluyeEspecificaciones}
                      </div>
                    )}
                    <div style={{ fontSize: '10px', color: '#334155', marginTop: '2px' }}>
                      <strong>Garantía:</strong> {it.garantia || '12 Meses'} |{' '}
                      <strong>Entrega:</strong> {it.tiempoEntrega || 'Inmediata'}
                    </div>
                  </td>
                  <td style={{ padding: '6px', border: '1px solid #000', textAlign: 'right' }}>
                    ${formatoMonedaPropuesta(it.precioUnitarioOfertaUSD)}
                  </td>
                  <td
                    style={{
                      padding: '6px',
                      border: '1px solid #000',
                      textAlign: 'right',
                      fontWeight: '800'
                    }}
                  >
                    $
                    {formatoMonedaPropuesta(
                      Number(it.cantidad) * Number(it.precioUnitarioOfertaUSD)
                    )}
                  </td>
                </tr>
              ))}

              <tr style={{ backgroundColor: '#dce6f1' }}>
                <td
                  colSpan={5}
                  style={{
                    padding: '5px 10px',
                    textAlign: 'right',
                    fontWeight: '600',
                    border: '1px solid #8ea9db'
                  }}
                >
                  Sub-Total "a":
                </td>
                <td
                  style={{
                    padding: '5px 10px',
                    textAlign: 'right',
                    fontWeight: '700',
                    border: '1px solid #8ea9db'
                  }}
                >
                  ${formatoMonedaPropuesta(cotizacionMovilParaImprimir.subtotalUSD)}
                </td>
              </tr>

              {cotizacionMovilParaImprimir.aplicaIVA ? (
                <tr style={{ backgroundColor: '#dce6f1' }}>
                  <td
                    colSpan={5}
                    style={{
                      padding: '5px 10px',
                      textAlign: 'right',
                      fontWeight: '600',
                      border: '1px solid #8ea9db'
                    }}
                  >
                    16% IVA
                  </td>
                  <td
                    style={{
                      padding: '5px 10px',
                      textAlign: 'right',
                      fontWeight: '700',
                      border: '1px solid #8ea9db'
                    }}
                  >
                    ${formatoMonedaPropuesta(cotizacionMovilParaImprimir.ivaUSD)}
                  </td>
                </tr>
              ) : (
                <tr style={{ backgroundColor: '#dce6f1' }}>
                  <td
                    colSpan={5}
                    style={{
                      padding: '5px 10px',
                      textAlign: 'right',
                      fontWeight: '700',
                      color: '#334155',
                      border: '1px solid #8ea9db'
                    }}
                  >
                    IVA (Precios ofertados NO incluyen IVA):
                  </td>
                  <td
                    style={{
                      padding: '5px 10px',
                      textAlign: 'right',
                      fontWeight: '700',
                      border: '1px solid #8ea9db'
                    }}
                  >
                    No Incluye IVA
                  </td>
                </tr>
              )}

              <tr style={{ backgroundColor: '#dce6f1' }}>
                <td
                  colSpan={5}
                  style={{
                    padding: '6px 10px',
                    textAlign: 'right',
                    fontWeight: '900',
                    textDecoration: 'underline',
                    border: '1px solid #8ea9db'
                  }}
                >
                  Total General de la Oferta
                </td>
                <td
                  style={{
                    padding: '6px 10px',
                    textAlign: 'right',
                    fontWeight: '900',
                    textDecoration: 'underline',
                    border: '1px solid #8ea9db'
                  }}
                >
                  ${formatoMonedaPropuesta(cotizacionMovilParaImprimir.totalUSD)}
                </td>
              </tr>
            </tbody>
          </table>

          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontSize: '11.5px',
              marginBottom: '26px',
              border: '1px solid #cbd5e1'
            }}
          >
            <tbody>
              <tr>
                <td colSpan={2} style={tdColetillaStyle}>
                  Los precios ofertados son: <strong>Dolares, Tasa BCV.</strong>{' '}
                  {cotizacionMovilParaImprimir.aplicaIVA
                    ? '(Incluye 16% IVA)'
                    : '(Los precios NO incluyen IVA)'}
                </td>
              </tr>
              <tr>
                <td colSpan={2} style={tdColetillaStyle}>
                  Colocar la Orden de Compra a nombre de: <strong>IGC INTEGRA, C.A</strong>
                </td>
              </tr>
              <tr>
                <td colSpan={2} style={tdColetillaStyle}>
                  Validez de la oferta: <strong>{cotizacionMovilParaImprimir.validezDias}</strong>
                </td>
              </tr>
              <tr>
                <td style={{ ...tdColetillaStyle, width: '45%' }}>
                  Procura / Tiempo de Entrega:{' '}
                  <strong>{cotizacionMovilParaImprimir.tiempoProcura}</strong>
                </td>
                <td style={tdColetillaStyle}>
                  Tiempo Ejecucion y puesta en marcha:{' '}
                  <strong>{cotizacionMovilParaImprimir.tiempoEjecucion || '2 dias'}</strong>
                </td>
              </tr>
              <tr>
                <td colSpan={2} style={tdColetillaStyle}>
                  Garantía Comercial:{' '}
                  <strong>
                    {cotizacionMovilParaImprimir.garantiaGeneral ||
                      '12 Meses contra defectos de fabricación'}
                  </strong>
                </td>
              </tr>
              <tr>
                <td colSpan={2} style={tdColetillaStyle}>
                  Condiciones de Pago: <strong>{cotizacionMovilParaImprimir.condicionPago}</strong>
                </td>
              </tr>
            </tbody>
          </table>

          <div style={{ marginTop: '24px', textAlign: 'center' }}>
            {firmaCEOImagen && (
              <img
                src={firmaCEOImagen}
                alt="Firma"
                style={{ maxHeight: '54px', margin: '0 auto' }}
              />
            )}
            <div style={{ fontWeight: '900', fontSize: '12px' }}>Ing. Deivy Meléndez</div>
            <div style={{ fontSize: '11px' }}>Presidente / CEO — IGC INTEGRA, C.A.</div>
          </div>
        </div>
      )}

      {/* ====================================================================
          CONTENEDOR MÓVIL NATIVO DE BORDE A BORDE (100% PANTALLA COMPLETA)
         ==================================================================== */}
      <div
        className="no-print-mobile"
        style={{
          width: '100%',
          flex: 1,
          backgroundColor: '#f8fafc',
          display: 'flex',
          flexDirection: 'column',
          borderRadius: modoPantallaCompleta ? '0px' : '16px',
          border: modoPantallaCompleta ? 'none' : '1px solid #cbd5e1',
          overflow: 'visible'
        }}
      >
        {/* ====================================================================
            BLOQUE SUPERIOR FIJO (CABECERA + BARRA DE NAVEGACIÓN DE 5 MÓDULOS)
            Siempre visible arriba sin bajar al final y sin bloqueo de Netlify
           ==================================================================== */}
        <div
          style={{
            position: 'sticky',
            top: 0,
            zIndex: 50,
            boxShadow: '0 4px 14px rgba(15, 23, 42, 0.28)'
          }}
        >
          {/* 1. CABECERA SUPERIOR CORPORATIVA */}
          <div
            style={{
              background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
              color: '#ffffff',
              padding: '10px 14px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '8px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
              <CorporateLogo height={28} />
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontSize: '12.5px',
                    fontWeight: '900',
                    letterSpacing: '0.3px',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                  }}
                >
                  IGC INTEGRA APP
                </div>
                <div
                  style={{
                    fontSize: '10px',
                    color: '#38bdf8',
                    fontWeight: '700',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                  }}
                >
                  {miNombreActual} • Cloud Sync
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
              {!appYaInstalada && (
                <button
                  type="button"
                  onClick={manejarClickInstalarApp}
                  style={{
                    padding: '6px 9px',
                    backgroundColor: '#10b981',
                    border: 'none',
                    color: '#ffffff',
                    borderRadius: '8px',
                    fontSize: '10.5px',
                    fontWeight: '900',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                  title="Instalar aplicación nativa en este teléfono"
                >
                  <Download size={12} /> 📲 Instalar
                </button>
              )}

              {onIrAEscritorioERP && modoPantallaCompleta && (
                <button
                  type="button"
                  onClick={onIrAEscritorioERP}
                  style={{
                    padding: '6px 9px',
                    backgroundColor: 'rgba(255, 255, 255, 0.14)',
                    border: '1px solid rgba(255, 255, 255, 0.25)',
                    color: '#ffffff',
                    borderRadius: '8px',
                    fontSize: '10.5px',
                    fontWeight: '800',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                  title="Cambiar a vista de Escritorio ERP (12 Módulos)"
                >
                  <Monitor size={12} /> Modo PC
                </button>
              )}

              {onCerrarSesion && modoPantallaCompleta && (
                <button
                  type="button"
                  onClick={onCerrarSesion}
                  style={{
                    padding: '6px 8px',
                    backgroundColor: '#dc2626',
                    border: 'none',
                    color: '#ffffff',
                    borderRadius: '8px',
                    fontSize: '10.5px',
                    fontWeight: '800',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center'
                  }}
                  title="Cerrar sesión segura"
                >
                  <LogOut size={12} />
                </button>
              )}
            </div>
          </div>

          {/* 2. BARRA DE NAVEGACIÓN SUPERIOR FIJA CON 5 SECCIONES:
              1. ÓRDENES | 2. ACTIVOS | 3. VENTAS | 4. CALC BTU | 5. CHAT */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(5, 1fr)',
              backgroundColor: '#0f172a',
              borderTop: '1px solid rgba(255,255,255,0.12)',
              borderBottom: '2px solid #0284c7',
              padding: '6px 6px 7px 6px',
              gap: '4px'
            }}
          >
            {[
              { id: 'OTS', label: 'Órdenes', icon: ClipboardList },
              { id: 'ACTIVOS', label: 'Activos', icon: Cpu },
              { id: 'VENTAS', label: 'Ventas', icon: ShoppingBag },
              { id: 'CALC_BTU', label: 'Calc BTU', icon: Wind },
              { id: 'CHAT', label: 'Chat/DMs', icon: MessageSquare }
            ].map((btn) => {
              const Icono = btn.icon;
              const activo = navInferior === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => {
                    if (btn.id === 'VENTAS') cargarCatalogoVentasMovil();
                    if (btn.id === 'CHAT') cargarDirectorioYMensajesChat();
                    setNavInferior(btn.id);
                  }}
                  style={{
                    padding: '7px 2px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: activo ? '#0284c7' : 'rgba(255,255,255,0.06)',
                    color: activo ? '#ffffff' : '#cbd5e1',
                    fontWeight: '900',
                    fontSize: '10.5px',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '3px'
                  }}
                >
                  <Icono size={15} />
                  <span>{btn.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* BARRA RÁPIDA DE SELECTOR DE SEDE ACTIVA EN PANTALLA COMPLETA MÓVIL */}
        {modoPantallaCompleta && onCambiarSede && (
          <div
            style={{
              backgroundColor: '#ffffff',
              borderBottom: '1px solid #cbd5e1',
              padding: '8px 14px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}
          >
            <Building2 size={15} color="#0284c7" style={{ flexShrink: 0 }} />
            <span style={{ fontSize: '10.5px', fontWeight: '800', color: '#475569' }}>
              SEDE:
            </span>
            <select
              value={sedeActivaId}
              onChange={(e) => onCambiarSede(e.target.value)}
              style={{
                flex: 1,
                border: 'none',
                backgroundColor: 'transparent',
                fontSize: '12px',
                fontWeight: '900',
                color: '#0f172a',
                outline: 'none'
              }}
            >
              <option value="TODAS">🌐 TODAS LAS SEDES (CONSOLIDADO)</option>
              {(listaSedesParaSelector || []).map((s) => (
                <option key={s.id} value={s.id}>
                  🏥 {s.nombre} {s.codigo ? `(${s.codigo})` : ''}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* BANNER ACTIVO CUANDO SE ESCANEA UN STICKER QR EN CAMPO */}
        {activoEscaneadoQR && (
          <div
            style={{
              backgroundColor: '#eff6ff',
              borderBottom: '2px solid #0284c7',
              padding: '10px 14px',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '8px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
              <QrCode size={18} color="#0284c7" style={{ flexShrink: 0 }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '10px', fontWeight: '900', color: '#0369a1' }}>
                  ACTIVO VINCULADO VÍA ESCANEO QR:
                </div>
                <div
                  style={{
                    fontSize: '12.5px',
                    fontWeight: '900',
                    color: '#0f172a',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                  }}
                >
                  {activoEscaneadoQR.codigo} — {activoEscaneadoQR.nombre}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
              <button
                type="button"
                onClick={() =>
                  setModalCrearOTDesdeQR({
                    abierto: true,
                    equipo: activoEscaneadoQR,
                    tituloFalla: '',
                    tipoOT: 'Correctivo Emergencia',
                    prioridad: 'Crítica NFPA 99'
                  })
                }
                style={{
                  padding: '6px 10px',
                  backgroundColor: '#0284c7',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '7px',
                  fontSize: '11px',
                  fontWeight: '900',
                  cursor: 'pointer'
                }}
              >
                + Abrir OT en Sitio
              </button>
              <button
                type="button"
                onClick={() => {
                  setActivoEscaneadoQR(null);
                  window.history.replaceState({}, document.title, window.location.pathname);
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#64748b',
                  cursor: 'pointer',
                  padding: '4px'
                }}
              >
                <X size={16} />
              </button>
            </div>
          </div>
        )}

        {notificacion && (
          <div
            style={{
              backgroundColor: '#059669',
              color: '#ffffff',
              padding: '9px 14px',
              fontSize: '12px',
              fontWeight: '800',
              textAlign: 'center'
            }}
          >
            {notificacion}
          </div>
        )}

        {/* ====================================================================
            VISTA 1: GESTIÓN DE ÓRDENES DE TRABAJO EN 4 PESTAÑAS SUPERIORES
           ==================================================================== */}
        {navInferior === 'OTS' && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', paddingBottom: '64px' }}>
            <div
              style={{
                padding: '10px 14px',
                backgroundColor: '#ffffff',
                borderBottom: '1px solid #e2e8f0'
              }}
            >
              <label
                style={{
                  display: 'block',
                  fontSize: '10px',
                  fontWeight: '800',
                  color: '#64748b',
                  textTransform: 'uppercase',
                  marginBottom: '4px'
                }}
              >
                Orden de Trabajo Asignada en Campo ({ordenes.length}):
              </label>
              <select
                value={otActiva?.id || ''}
                onChange={(e) => {
                  const sel = ordenes.find((o) => o.id === e.target.value);
                  if (sel) {
                    setOtActiva(sel);
                    setClienteFirmante({
                      nombre: sel.firmadoPorCliente || '',
                      cargo: sel.cargoFirmante || 'Coordinación Clínica / Mantenimiento'
                    });
                  }
                }}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: '1.5px solid #0284c7',
                  fontSize: '13px',
                  fontWeight: '800',
                  color: '#0f172a',
                  backgroundColor: '#f0f9ff'
                }}
              >
                {ordenes.length === 0 ? (
                  <option value="">Sin órdenes de trabajo activas</option>
                ) : (
                  ordenes.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.folio} — {o.equipoNombre} ({o.avancePct || 0}%)
                    </option>
                  ))
                )}
              </select>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(4, 1fr)',
                backgroundColor: '#ffffff',
                borderBottom: '2px solid #e2e8f0'
              }}
            >
              {[
                { id: 'INFO', label: 'Info' },
                { id: 'ACTIVIDADES', label: 'Actividades' },
                { id: 'RECURSOS', label: 'Recursos' },
                { id: 'FIRMAS', label: 'Firmas' }
              ].map((tab) => {
                const activo = pestanaOT === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setPestanaOT(tab.id)}
                    style={{
                      padding: '12px 6px',
                      border: 'none',
                      backgroundColor: activo ? '#f0f9ff' : 'transparent',
                      borderBottom: activo ? '3px solid #0284c7' : '3px solid transparent',
                      color: activo ? '#0284c7' : '#64748b',
                      fontSize: '12.5px',
                      fontWeight: '900',
                      cursor: 'pointer'
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {otActiva ? (
              <div style={{ flex: 1, padding: '14px', overflowY: 'auto' }}>
                {pestanaOT === 'INFO' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div
                      style={{
                        backgroundColor: '#ffffff',
                        borderRadius: '12px',
                        padding: '14px',
                        border: '1px solid #cbd5e1'
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          marginBottom: '6px'
                        }}
                      >
                        <span
                          style={{
                            fontFamily: 'monospace',
                            fontWeight: '900',
                            fontSize: '14px',
                            color: '#0369a1'
                          }}
                        >
                          {otActiva.folio}
                        </span>
                        <span
                          style={{
                            padding: '3px 9px',
                            borderRadius: '999px',
                            fontSize: '10.5px',
                            fontWeight: '800',
                            backgroundColor: '#fee2e2',
                            color: '#991b1b'
                          }}
                        >
                          {otActiva.prioridad || 'Alta'}
                        </span>
                      </div>
                      <div style={{ fontWeight: '800', fontSize: '14px', color: '#0f172a' }}>
                        {otActiva.titulo}
                      </div>
                      <div style={{ fontSize: '12px', color: '#475569', marginTop: '8px' }}>
                        <div>
                          <strong>🔧 Equipo:</strong> {otActiva.equipoCodigo} —{' '}
                          {otActiva.equipoNombre}
                        </div>
                        <div style={{ marginTop: '4px' }}>
                          <strong>📍 Ubicación:</strong> {otActiva.ubicacion || sedeActivaNombre}
                        </div>
                        <div style={{ marginTop: '4px' }}>
                          <strong>👷 Especialista:</strong> {otActiva.tecnicoAsignado}
                        </div>
                      </div>
                    </div>

                    <div
                      style={{
                        backgroundColor: '#ffffff',
                        borderRadius: '12px',
                        padding: '14px',
                        border: '1px solid #cbd5e1'
                      }}
                    >
                      <div
                        style={{
                          fontSize: '11px',
                          fontWeight: '900',
                          color: '#334155',
                          marginBottom: '8px',
                          textTransform: 'uppercase'
                        }}
                      >
                        Etapa Actual de la Orden:
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                        {['Por Hacer', 'En espera de material', 'En revisión', 'Terminada'].map(
                          (est) => {
                            const esActual = otActiva.estado === est;
                            return (
                              <button
                                key={est}
                                onClick={() =>
                                  persistirCambiosOT({
                                    ...otActiva,
                                    estado: est,
                                    avancePct: est === 'Terminada' ? 100 : otActiva.avancePct
                                  })
                                }
                                style={{
                                  padding: '11px 8px',
                                  borderRadius: '8px',
                                  border: esActual ? '2px solid #0284c7' : '1px solid #cbd5e1',
                                  backgroundColor: esActual ? '#0284c7' : '#f8fafc',
                                  color: esActual ? '#ffffff' : '#334155',
                                  fontSize: '12px',
                                  fontWeight: '800',
                                  cursor: 'pointer'
                                }}
                              >
                                {est}
                              </button>
                            );
                          }
                        )}
                      </div>
                    </div>

                    <div
                      style={{
                        backgroundColor: '#ffffff',
                        borderRadius: '12px',
                        padding: '14px',
                        border: '1px solid #cbd5e1'
                      }}
                    >
                      <div
                        style={{
                          fontSize: '11px',
                          fontWeight: '900',
                          color: '#0369a1',
                          marginBottom: '6px'
                        }}
                      >
                        PROTOCOLO TÉCNICO NFPA 99 / COVENIN:
                      </div>
                      <pre
                        style={{
                          margin: 0,
                          whiteSpace: 'pre-wrap',
                          fontFamily: 'system-ui, sans-serif',
                          fontSize: '12px',
                          color: '#334155',
                          lineHeight: '1.45'
                        }}
                      >
                        {otActiva.diagnosticoIA ||
                          'Ejecutar protocolo preventivo/correctivo según lista de actividades.'}
                      </pre>
                    </div>
                  </div>
                )}

                {pestanaOT === 'ACTIVIDADES' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    <div
                      style={{
                        backgroundColor: '#ffffff',
                        borderRadius: '14px',
                        padding: '14px',
                        border: '1px solid #cbd5e1',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center'
                      }}
                    >
                      <div>
                        <div style={{ fontSize: '11px', fontWeight: '800', color: '#64748b' }}>
                          CONTROL DE TIEMPO EN CAMPO (SLA)
                        </div>
                        <div
                          style={{
                            fontSize: '12.5px',
                            fontWeight: '800',
                            color: '#0f172a',
                            marginTop: '3px'
                          }}
                        >
                          🕒 Inicio: {otActiva.horaInicioReal || '--:--'} | Fin:{' '}
                          {otActiva.horaFinReal || '--:--'}
                        </div>
                      </div>

                      <button
                        onClick={manejarBotonStartStop}
                        style={{
                          padding: '10px 18px',
                          borderRadius: '999px',
                          border: 'none',
                          backgroundColor: cronometroActivo ? '#dc2626' : '#10b981',
                          color: '#ffffff',
                          fontWeight: '900',
                          fontSize: '12.5px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px'
                        }}
                      >
                        {cronometroActivo ? (
                          <>
                            <Square size={14} /> STOP
                          </>
                        ) : (
                          <>
                            <Play size={14} /> START
                          </>
                        )}
                      </button>
                    </div>

                    <div
                      style={{
                        backgroundColor: '#ffffff',
                        borderRadius: '12px',
                        padding: '12px 14px',
                        border: '1px solid #cbd5e1'
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: '12px',
                          fontWeight: '900',
                          color: '#0f172a',
                          marginBottom: '6px'
                        }}
                      >
                        <span>Avance Calculado por Switches</span>
                        <span style={{ color: '#0284c7' }}>{otActiva.avancePct || 0}%</span>
                      </div>
                      <div
                        style={{
                          width: '100%',
                          height: '9px',
                          backgroundColor: '#e2e8f0',
                          borderRadius: '999px',
                          overflow: 'hidden'
                        }}
                      >
                        <div
                          style={{
                            width: `${otActiva.avancePct || 0}%`,
                            height: '100%',
                            backgroundColor:
                              (otActiva.avancePct || 0) === 100 ? '#10b981' : '#0284c7',
                            transition: 'width 0.25s ease'
                          }}
                        />
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {actividadesOT.map((act, idx) => {
                        const encendido = Boolean(act.completada);
                        return (
                          <div
                            key={act.id || idx}
                            onClick={() => toggleSwitchActividad(idx)}
                            style={{
                              backgroundColor: '#ffffff',
                              borderRadius: '12px',
                              padding: '13px 14px',
                              border: encendido
                                ? '1.5px solid #10b981'
                                : '1px solid #cbd5e1',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: '12px',
                              cursor: 'pointer'
                            }}
                          >
                            <div
                              style={{
                                fontSize: '13px',
                                fontWeight: encendido ? '800' : '600',
                                color: encendido ? '#065f46' : '#0f172a',
                                flex: 1
                              }}
                            >
                              {idx + 1}. {act.descripcion}
                            </div>

                            <div
                              style={{
                                width: '48px',
                                height: '26px',
                                borderRadius: '999px',
                                backgroundColor: encendido ? '#10b981' : '#cbd5e1',
                                padding: '3px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: encendido ? 'flex-end' : 'flex-start'
                              }}
                            >
                              <div
                                style={{
                                  width: '20px',
                                  height: '20px',
                                  borderRadius: '50%',
                                  backgroundColor: '#ffffff'
                                }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {pestanaOT === 'RECURSOS' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    <form
                      onSubmit={agregarRecursoCampo}
                      style={{
                        backgroundColor: '#ffffff',
                        borderRadius: '12px',
                        padding: '14px',
                        border: '1px solid #cbd5e1'
                      }}
                    >
                      <div
                        style={{
                          fontSize: '11px',
                          fontWeight: '900',
                          color: '#0f172a',
                          marginBottom: '8px',
                          textTransform: 'uppercase'
                        }}
                      >
                        Imputar Repuestos y Horas-Hombre (HH):
                      </div>

                      <input
                        type="text"
                        required
                        placeholder="Repuesto o insumo utilizado..."
                        value={nuevoRepuestoCampo.nombre}
                        onChange={(e) =>
                          setNuevoRepuestoCampo({
                            ...nuevoRepuestoCampo,
                            nombre: e.target.value
                          })
                        }
                        style={{ ...inputMovilStyle, marginBottom: '8px' }}
                      />

                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '1fr 1fr',
                          gap: '8px',
                          marginBottom: '10px'
                        }}
                      >
                        <div>
                          <label style={labelMiniStyle}>Cantidad Repuesto</label>
                          <input
                            type="number"
                            min="1"
                            value={nuevoRepuestoCampo.cantidad}
                            onChange={(e) =>
                              setNuevoRepuestoCampo({
                                ...nuevoRepuestoCampo,
                                cantidad: e.target.value
                              })
                            }
                            style={inputMovilStyle}
                          />
                        </div>
                        <div>
                          <label style={labelMiniStyle}>Horas-Hombre (HH)</label>
                          <input
                            type="number"
                            step="0.5"
                            value={nuevoRepuestoCampo.horasHombre}
                            onChange={(e) =>
                              setNuevoRepuestoCampo({
                                ...nuevoRepuestoCampo,
                                horasHombre: e.target.value
                              })
                            }
                            style={inputMovilStyle}
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        style={{
                          width: '100%',
                          padding: '11px',
                          backgroundColor: '#0284c7',
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: '8px',
                          fontWeight: '800',
                          fontSize: '12.5px',
                          cursor: 'pointer'
                        }}
                      >
                        + Registrar Recurso en OT
                      </button>
                    </form>

                    {/* REGISTRO FOTOGRÁFICO EN MÓVIL CON BOTÓN PARA ELIMINAR IMAGEN EQUIVOCADA */}
                    <div
                      style={{
                        backgroundColor: '#ffffff',
                        borderRadius: '12px',
                        padding: '14px',
                        border: '1px solid #cbd5e1'
                      }}
                    >
                      <label
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '8px',
                          padding: '11px',
                          backgroundColor: '#0f172a',
                          color: '#38bdf8',
                          borderRadius: '8px',
                          fontWeight: '800',
                          fontSize: '12.5px',
                          cursor: 'pointer'
                        }}
                      >
                        <Camera size={16} /> Tomar Fotografía de Evidencia
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={capturarFotoEvidenciaMovil}
                          style={{ display: 'none' }}
                        />
                      </label>

                      {Array.isArray(otActiva.fotosEvidencia) &&
                        otActiva.fotosEvidencia.length > 0 && (
                          <div
                            style={{
                              display: 'grid',
                              gridTemplateColumns: 'repeat(2, 1fr)',
                              gap: '10px',
                              marginTop: '12px'
                            }}
                          >
                            {otActiva.fotosEvidencia.map((f, idxFoto) => (
                              <div
                                key={f.id || idxFoto}
                                style={{
                                  border: '1px solid #cbd5e1',
                                  borderRadius: '8px',
                                  padding: '5px',
                                  backgroundColor: '#f8fafc',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: '5px'
                                }}
                              >
                                <img
                                  src={f.url}
                                  alt="Evidencia campo"
                                  style={{
                                    width: '100%',
                                    height: '85px',
                                    objectFit: 'cover',
                                    borderRadius: '6px'
                                  }}
                                />
                                <button
                                  type="button"
                                  onClick={() => eliminarFotoEvidenciaMovil(f.id, idxFoto)}
                                  style={{
                                    width: '100%',
                                    padding: '6px',
                                    backgroundColor: '#dc2626',
                                    color: '#ffffff',
                                    border: 'none',
                                    borderRadius: '6px',
                                    fontSize: '11px',
                                    fontWeight: '800',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: '4px'
                                  }}
                                >
                                  <Trash2 size={12} /> Eliminar Foto
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                    </div>
                  </div>
                )}

                {pestanaOT === 'FIRMAS' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div
                      style={{
                        backgroundColor: '#ffffff',
                        borderRadius: '12px',
                        padding: '14px',
                        border: '1px solid #cbd5e1'
                      }}
                    >
                      <label style={labelMiniStyle}>
                        Nombre y Apellido del Cliente / Receptor *
                      </label>
                      <input
                        type="text"
                        placeholder="Ej: Dr. Roberto Méndez"
                        value={clienteFirmante.nombre}
                        onChange={(e) =>
                          setClienteFirmante({ ...clienteFirmante, nombre: e.target.value })
                        }
                        style={{ ...inputMovilStyle, marginBottom: '8px' }}
                      />

                      <label style={labelMiniStyle}>Cargo / Servicio Clínico</label>
                      <input
                        type="text"
                        value={clienteFirmante.cargo}
                        onChange={(e) =>
                          setClienteFirmante({ ...clienteFirmante, cargo: e.target.value })
                        }
                        style={{ ...inputMovilStyle, marginBottom: '10px' }}
                      />

                      <div
                        style={{
                          border: '2px dashed #0284c7',
                          borderRadius: '10px',
                          backgroundColor: '#f8fafc',
                          overflow: 'hidden',
                          touchAction: 'none',
                          marginBottom: '10px'
                        }}
                      >
                        <canvas
                          ref={canvasRef}
                          width={400}
                          height={165}
                          onMouseDown={iniciarTrazoFirma}
                          onMouseMove={moverTrazoFirma}
                          onMouseUp={finalizarTrazoFirma}
                          onMouseLeave={finalizarTrazoFirma}
                          onTouchStart={iniciarTrazoFirma}
                          onTouchMove={moverTrazoFirma}
                          onTouchEnd={finalizarTrazoFirma}
                          style={{
                            width: '100%',
                            height: '165px',
                            display: 'block'
                          }}
                        />
                      </div>

                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button
                          type="button"
                          onClick={limpiarPizarraFirma}
                          style={{
                            padding: '11px',
                            backgroundColor: '#f1f5f9',
                            border: '1px solid #cbd5e1',
                            borderRadius: '8px',
                            fontWeight: '800',
                            fontSize: '12px',
                            cursor: 'pointer'
                          }}
                        >
                          Limpiar
                        </button>
                        <button
                          type="button"
                          onClick={guardarFirmaYCerrarActa}
                          style={{
                            flex: 1,
                            padding: '11px',
                            backgroundColor: '#059669',
                            color: '#ffffff',
                            border: 'none',
                            borderRadius: '8px',
                            fontWeight: '900',
                            fontSize: '12.5px',
                            cursor: 'pointer'
                          }}
                        >
                          Confirmar Firma y Cerrar Acta (100%)
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div style={{ padding: '40px 20px', textAlign: 'center', color: '#64748b' }}>
                No hay Órdenes de Trabajo activas en esta sede.
              </div>
            )}
          </div>
        )}

        {/* ====================================================================
            VISTA 2: CONSULTA MÓVIL DE ACTIVOS Y PARQUE TECNOLÓGICO EN CAMPO
           ==================================================================== */}
        {navInferior === 'ACTIVOS' && (
          <div style={{ flex: 1, padding: '14px 14px 64px 14px', overflowY: 'auto' }}>
            <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
              <input
                type="text"
                placeholder="Buscar activo por código QR, nombre o área..."
                value={busquedaActivos}
                onChange={(e) => setBusquedaActivos(e.target.value)}
                style={{ ...inputMovilStyle, flex: 1 }}
              />
              {busquedaActivos && (
                <button
                  type="button"
                  onClick={() => setBusquedaActivos('')}
                  style={{
                    padding: '9px 12px',
                    backgroundColor: '#e2e8f0',
                    border: 'none',
                    borderRadius: '8px',
                    fontWeight: '800',
                    fontSize: '11.5px',
                    cursor: 'pointer'
                  }}
                >
                  Ver Todos
                </button>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {equiposFiltradosMovil.length === 0 ? (
                <div
                  style={{
                    padding: '30px',
                    textAlign: 'center',
                    backgroundColor: '#ffffff',
                    borderRadius: '12px',
                    border: '1px solid #cbd5e1',
                    color: '#64748b',
                    fontSize: '12.5px'
                  }}
                >
                  No hay activos registrados en esta vista.
                </div>
              ) : (
                equiposFiltradosMovil.map((eq) => {
                  const esEscaneado = activoEscaneadoQR?.id === eq.id;
                  const otVinculada = ordenes.find(
                    (o) =>
                      o.equipoId === eq.id ||
                      (o.equipoCodigo &&
                        String(o.equipoCodigo).toUpperCase() === String(eq.codigo).toUpperCase())
                  );

                  return (
                    <div
                      key={eq.id}
                      style={{
                        backgroundColor: esEscaneado ? '#f0f9ff' : '#ffffff',
                        borderRadius: '12px',
                        padding: '13px 14px',
                        border: esEscaneado ? '2px solid #0284c7' : '1px solid #cbd5e1',
                        borderLeft: '5px solid #0284c7'
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center'
                        }}
                      >
                        <div style={{ fontWeight: '900', color: '#0369a1', fontSize: '13px' }}>
                          {eq.codigo} — {eq.estado}
                        </div>
                        <span
                          style={{
                            fontSize: '10px',
                            fontWeight: '800',
                            backgroundColor: '#f1f5f9',
                            padding: '2px 7px',
                            borderRadius: '999px',
                            color: '#334155'
                          }}
                        >
                          {eq.criticidad || 'NFPA 99'}
                        </span>
                      </div>

                      <div
                        style={{
                          fontWeight: '800',
                          fontSize: '13.5px',
                          color: '#0f172a',
                          marginTop: '2px'
                        }}
                      >
                        {eq.nombre}
                      </div>
                      <div style={{ fontSize: '11.5px', color: '#475569', marginTop: '3px' }}>
                        📍 {eq.ubicacion} • {eq.marca} ({eq.modelo})
                      </div>

                      {eq.especificaciones && (
                        <div
                          style={{
                            fontSize: '11px',
                            color: '#334155',
                            marginTop: '6px',
                            backgroundColor: '#f8fafc',
                            padding: '6px 8px',
                            borderRadius: '6px',
                            border: '1px solid #e2e8f0'
                          }}
                        >
                          ⚡ {eq.especificaciones.potencia || 'Nominal'} |{' '}
                          {eq.especificaciones.voltaje || '220V'} | Presión:{' '}
                          {eq.especificaciones.presionTrabajo || 'Estándar'}
                        </div>
                      )}

                      <div
                        style={{
                          display: 'flex',
                          gap: '6px',
                          flexWrap: 'wrap',
                          marginTop: '10px'
                        }}
                      >
                        {otVinculada ? (
                          <button
                            type="button"
                            onClick={() => {
                              setOtActiva(otVinculada);
                              setNavInferior('OTS');
                              setPestanaOT('ACTIVIDADES');
                            }}
                            style={{
                              padding: '7px 11px',
                              backgroundColor: '#059669',
                              color: '#ffffff',
                              border: 'none',
                              borderRadius: '7px',
                              fontSize: '11px',
                              fontWeight: '900',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '4px'
                            }}
                          >
                            <Wrench size={12} /> Abrir {otVinculada.folio}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setModalCrearOTDesdeQR({
                                abierto: true,
                                equipo: eq,
                                tituloFalla: '',
                                tipoOT: 'Correctivo Emergencia',
                                prioridad: 'Crítica NFPA 99'
                              })
                            }
                            style={{
                              padding: '7px 11px',
                              backgroundColor: '#0284c7',
                              color: '#ffffff',
                              border: 'none',
                              borderRadius: '7px',
                              fontSize: '11px',
                              fontWeight: '900',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '4px'
                            }}
                          >
                            <Wrench size={12} /> + Crear OT en Sitio
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            cambiarEstadoEquipoDesdeMovil(
                              eq,
                              eq.estado === 'En Servicio' ? 'En Mantenimiento' : 'En Servicio'
                            )
                          }
                          style={{
                            padding: '7px 10px',
                            backgroundColor: '#f1f5f9',
                            color: '#0f172a',
                            border: '1px solid #cbd5e1',
                            borderRadius: '7px',
                            fontSize: '11px',
                            fontWeight: '800',
                            cursor: 'pointer'
                          }}
                        >
                          Alternar Estado
                        </button>

                        {eq.manualUrl && (
                          <a
                            href={eq.manualUrl}
                            target="_blank"
                            rel="noreferrer"
                            style={{
                              padding: '7px 10px',
                              backgroundColor: '#eff6ff',
                              color: '#0369a1',
                              border: '1px solid #bae6fd',
                              borderRadius: '7px',
                              fontSize: '11px',
                              fontWeight: '800',
                              textDecoration: 'none',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px'
                            }}
                          >
                            <ExternalLink size={12} /> Manual PDF
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* ====================================================================
            VISTA 3: MÓDULO MÓVIL DE VENTAS DE EQUIPOS Y COTIZADOR WHATSAPP / PDF
           ==================================================================== */}
        {navInferior === 'VENTAS' && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', paddingBottom: '64px' }}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1.1fr 0.9fr',
                gap: '6px',
                padding: '10px 12px',
                backgroundColor: '#ffffff',
                borderBottom: '1px solid #cbd5e1'
              }}
            >
              <button
                type="button"
                onClick={() => setSubVistaVentasMovil('CATALOGO')}
                style={{
                  padding: '9px 6px',
                  borderRadius: '8px',
                  border:
                    subVistaVentasMovil === 'CATALOGO'
                      ? '1.5px solid #0284c7'
                      : '1px solid #cbd5e1',
                  backgroundColor:
                    subVistaVentasMovil === 'CATALOGO' ? '#e0f2fe' : '#f8fafc',
                  color: subVistaVentasMovil === 'CATALOGO' ? '#0369a1' : '#475569',
                  fontSize: '11.5px',
                  fontWeight: '900',
                  cursor: 'pointer'
                }}
              >
                📦 Catálogo ({catalogoVentas.length})
              </button>

              <button
                type="button"
                onClick={() => setSubVistaVentasMovil('COTIZACION_ACTIVA')}
                style={{
                  padding: '9px 6px',
                  borderRadius: '8px',
                  border:
                    subVistaVentasMovil === 'COTIZACION_ACTIVA'
                      ? '1.5px solid #059669'
                      : '1px solid #cbd5e1',
                  backgroundColor:
                    subVistaVentasMovil === 'COTIZACION_ACTIVA' ? '#dcfce7' : '#f8fafc',
                  color:
                    subVistaVentasMovil === 'COTIZACION_ACTIVA' ? '#166534' : '#475569',
                  fontSize: '11.5px',
                  fontWeight: '900',
                  cursor: 'pointer'
                }}
              >
                🛒 Cotización ({carritoMovil.length})
              </button>

              <button
                type="button"
                onClick={() => setSubVistaVentasMovil('CREAR_EQUIPO')}
                style={{
                  padding: '9px 6px',
                  borderRadius: '8px',
                  border:
                    subVistaVentasMovil === 'CREAR_EQUIPO'
                      ? '1.5px solid #0f172a'
                      : '1px solid #cbd5e1',
                  backgroundColor:
                    subVistaVentasMovil === 'CREAR_EQUIPO' ? '#0f172a' : '#f8fafc',
                  color: subVistaVentasMovil === 'CREAR_EQUIPO' ? '#38bdf8' : '#475569',
                  fontSize: '11.5px',
                  fontWeight: '900',
                  cursor: 'pointer'
                }}
              >
                + Crear Equipo
              </button>
            </div>

            {subVistaVentasMovil === 'CATALOGO' && (
              <div
                style={{
                  flex: 1,
                  padding: '12px',
                  overflowY: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}
              >
                <div style={{ display: 'flex', gap: '6px' }}>
                  <input
                    type="text"
                    placeholder="Buscar equipo en catálogo..."
                    value={busquedaVentasMovil}
                    onChange={(e) => setBusquedaVentasMovil(e.target.value)}
                    style={{ ...inputMovilStyle, flex: 1 }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const link = `${window.location.origin}/?catalogo=publico`;
                      const txt = `🏥 *CATÁLOGO OFICIAL DE EQUIPOS — IGC INTEGRA, C.A. (RIF: J-507899632)*\n\nRevisa nuestro catálogo digital actualizado en el siguiente enlace:\n👉 ${link}`;
                      abrirEnlaceWhatsAppDirecto('', txt);
                    }}
                    style={{
                      padding: '9px 11px',
                      backgroundColor: '#f59e0b',
                      color: '#0f172a',
                      border: 'none',
                      borderRadius: '8px',
                      fontSize: '11px',
                      fontWeight: '900',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}
                  >
                    <Share2 size={13} /> Enviar Catálogo
                  </button>
                </div>

                <div
                  style={{
                    display: 'flex',
                    gap: '6px',
                    overflowX: 'auto',
                    paddingBottom: '4px',
                    flexShrink: 0
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setCategoriaVentasMovil('TODAS')}
                    style={pillCatMovil(categoriaVentasMovil === 'TODAS')}
                  >
                    Todas ({catalogoVentas.length})
                  </button>
                  {CATEGORIAS_PRODUCTOS_MOVIL.map((cat, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setCategoriaVentasMovil(cat)}
                      style={pillCatMovil(categoriaVentasMovil === cat)}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                {productosVentasFiltradosMovil.map((p) => (
                  <div
                    key={p.id || p.codigo}
                    style={{
                      backgroundColor: '#ffffff',
                      borderRadius: '12px',
                      padding: '13px',
                      border: '1px solid #cbd5e1',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '12px'
                    }}
                  >
                    <div style={{ flex: 1 }}>
                      <span
                        style={{
                          fontFamily: 'monospace',
                          fontWeight: '900',
                          color: '#0369a1',
                          fontSize: '12px'
                        }}
                      >
                        {p.codigo}
                      </span>
                      <div style={{ fontWeight: '800', fontSize: '13px', color: '#0f172a' }}>
                        {p.nombre}
                      </div>
                      <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                        {p.marcaModelo} • {p.tiempoEntrega}
                      </div>
                    </div>

                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div style={{ fontWeight: '900', color: '#059669', fontSize: '14px' }}>
                        ${formatoMonedaPropuesta(p.precioVentaUSD)}
                      </div>
                      <button
                        type="button"
                        onClick={() => agregarEquipoACarritoMovil(p)}
                        style={{
                          marginTop: '5px',
                          padding: '7px 14px',
                          backgroundColor: '#0284c7',
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: '8px',
                          fontWeight: '900',
                          fontSize: '11.5px',
                          cursor: 'pointer'
                        }}
                      >
                        + Cotizar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {subVistaVentasMovil === 'COTIZACION_ACTIVA' && (
              <div
                style={{
                  flex: 1,
                  padding: '12px',
                  overflowY: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}
              >
                <div
                  style={{
                    backgroundColor: '#f0fdf4',
                    border: '1.5px solid #86efac',
                    borderRadius: '10px',
                    padding: '10px 12px',
                    fontSize: '11.5px'
                  }}
                >
                  <div style={{ fontWeight: '900', color: '#065f46' }}>
                    🔒 ESCUDO PRIVADO: Costo ${formatoMonedaPropuesta(costoTotalCarritoMovilUSD)} | Tu Ganancia: +$
                    {formatoMonedaPropuesta(gananciaNetaMovilUSD)} ({margenPorcentajeMovil}%)
                  </div>
                </div>

                {carritoMovil.map((it, idx) => (
                  <div
                    key={it.id || idx}
                    style={{
                      backgroundColor: '#ffffff',
                      borderRadius: '10px',
                      padding: '12px',
                      border: '1px solid #cbd5e1'
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: '12.5px',
                        fontWeight: '800',
                        marginBottom: '6px'
                      }}
                    >
                      <span>
                        {it.codigo} — {it.nombre.slice(0, 42)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setCarritoMovil((prev) => prev.filter((_, i) => i !== idx))
                        }
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: '#dc2626',
                          cursor: 'pointer'
                        }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '0.7fr 1.3fr 1fr',
                        gap: '8px',
                        alignItems: 'end'
                      }}
                    >
                      <div>
                        <label style={labelMiniStyle}>Cant.</label>
                        <input
                          type="number"
                          min="1"
                          value={it.cantidad}
                          onChange={(e) => {
                            const c = Math.max(1, Number(e.target.value) || 1);
                            setCarritoMovil((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, cantidad: c } : x))
                            );
                          }}
                          style={inputMovilStyle}
                        />
                      </div>

                      <div>
                        <label style={{ ...labelMiniStyle, color: '#0369a1' }}>
                          Precio Directo US$
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          value={it.precioUnitarioOfertaUSD}
                          onChange={(e) => {
                            const p = e.target.value === '' ? '' : Number(e.target.value);
                            setCarritoMovil((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, precioUnitarioOfertaUSD: p } : x
                              )
                            );
                          }}
                          style={{
                            ...inputMovilStyle,
                            fontWeight: '900',
                            backgroundColor: '#eff6ff',
                            borderColor: '#0284c7'
                          }}
                        />
                      </div>

                      <div style={{ textAlign: 'right', fontWeight: '900', fontSize: '13px' }}>
                        $
                        {formatoMonedaPropuesta(
                          (Number(it.cantidad) || 0) *
                            (Number(it.precioUnitarioOfertaUSD) || 0)
                        )}
                      </div>
                    </div>
                  </div>
                ))}

                <div
                  style={{
                    backgroundColor: '#ffffff',
                    borderRadius: '12px',
                    padding: '12px',
                    border: '1.5px solid #93c5fd',
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '8px'
                  }}
                >
                  <div
                    style={{
                      gridColumn: '1 / -1',
                      fontSize: '11px',
                      fontWeight: '900',
                      color: '#0369a1'
                    }}
                  >
                    DATOS DEL CLIENTE Y COLETILLAS DE PROPUESTA ({clienteVentaMovil.codigoOferta}):
                  </div>

                  {listaSedesParaSelector.length > 0 && (
                    <div style={{ gridColumn: '1 / -1' }}>
                      <select
                        value={clienteVentaMovil.sedeId}
                        onChange={(e) => seleccionarSedeClienteEnVentasMovil(e.target.value)}
                        style={{ ...inputMovilStyle, fontWeight: '800', backgroundColor: '#eff6ff' }}
                      >
                        <option value="">-- Seleccionar Sede Registrada (Opcional) --</option>
                        {listaSedesParaSelector.map((s) => (
                          <option key={s.id} value={s.id}>
                            🏥 Cargar Sede: {s.codigo} — {s.nombre}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div style={{ gridColumn: '1 / -1' }}>
                    <label style={labelMiniStyle}>Razón Social Cliente (Señores:) *</label>
                    <input
                      type="text"
                      placeholder="Nombre o Razón Social del Cliente"
                      value={clienteVentaMovil.clienteNombre}
                      onChange={(e) =>
                        setClienteVentaMovil({
                          ...clienteVentaMovil,
                          clienteNombre: e.target.value.toUpperCase()
                        })
                      }
                      style={inputMovilStyle}
                    />
                  </div>

                  <div>
                    <label style={labelMiniStyle}>RIF *</label>
                    <input
                      type="text"
                      value={clienteVentaMovil.clienteRif}
                      onChange={(e) =>
                        setClienteVentaMovil({
                          ...clienteVentaMovil,
                          clienteRif: e.target.value
                        })
                      }
                      style={inputMovilStyle}
                    />
                  </div>

                  <div>
                    <label style={labelMiniStyle}>Oferta N°</label>
                    <input
                      type="text"
                      value={clienteVentaMovil.codigoOferta}
                      onChange={(e) =>
                        setClienteVentaMovil({
                          ...clienteVentaMovil,
                          codigoOferta: e.target.value
                        })
                      }
                      style={inputMovilStyle}
                    />
                  </div>

                  <div>
                    <label style={labelMiniStyle}>Atención (At´n:) *</label>
                    <input
                      type="text"
                      value={clienteVentaMovil.atencionA}
                      onChange={(e) =>
                        setClienteVentaMovil({
                          ...clienteVentaMovil,
                          atencionA: e.target.value
                        })
                      }
                      style={inputMovilStyle}
                    />
                  </div>

                  <div>
                    <label style={labelMiniStyle}>Cargo / Dpto. Atención</label>
                    <input
                      type="text"
                      value={clienteVentaMovil.cargoAtencion || ''}
                      onChange={(e) =>
                        setClienteVentaMovil({
                          ...clienteVentaMovil,
                          cargoAtencion: e.target.value
                        })
                      }
                      style={inputMovilStyle}
                    />
                  </div>

                  <div>
                    <label style={labelMiniStyle}>Teléfonos Cliente *</label>
                    <input
                      type="text"
                      placeholder="0212-0000000 / 0414-0000000"
                      value={clienteVentaMovil.telefonoCliente}
                      onChange={(e) =>
                        setClienteVentaMovil({
                          ...clienteVentaMovil,
                          telefonoCliente: e.target.value
                        })
                      }
                      style={inputMovilStyle}
                    />
                  </div>

                  <div>
                    <label style={labelMiniStyle}>E-mail del Cliente</label>
                    <input
                      type="text"
                      placeholder="compras@clinica.com"
                      value={clienteVentaMovil.emailCliente || ''}
                      onChange={(e) =>
                        setClienteVentaMovil({
                          ...clienteVentaMovil,
                          emailCliente: e.target.value
                        })
                      }
                      style={inputMovilStyle}
                    />
                  </div>

                  <div style={{ gridColumn: '1 / -1' }}>
                    <label style={labelMiniStyle}>
                      Referencia en Saludo ("Nos complace presentarles nuestra oferta...")
                    </label>
                    <input
                      type="text"
                      value={clienteVentaMovil.tituloGeneralOferta || ''}
                      onChange={(e) =>
                        setClienteVentaMovil({
                          ...clienteVentaMovil,
                          tituloGeneralOferta: e.target.value
                        })
                      }
                      style={inputMovilStyle}
                    />
                  </div>

                  <div>
                    <label style={labelMiniStyle}>Procura / Tiempo Entrega</label>
                    <input
                      type="text"
                      value={clienteVentaMovil.tiempoProcura}
                      onChange={(e) =>
                        setClienteVentaMovil({
                          ...clienteVentaMovil,
                          tiempoProcura: e.target.value
                        })
                      }
                      style={inputMovilStyle}
                    />
                  </div>

                  <div>
                    <label style={labelMiniStyle}>Tiempo Ejecución y Puesta en Marcha</label>
                    <input
                      type="text"
                      value={clienteVentaMovil.tiempoEjecucion || ''}
                      onChange={(e) =>
                        setClienteVentaMovil({
                          ...clienteVentaMovil,
                          tiempoEjecucion: e.target.value
                        })
                      }
                      style={inputMovilStyle}
                    />
                  </div>

                  <div>
                    <label style={labelMiniStyle}>Garantía Comercial</label>
                    <input
                      type="text"
                      value={clienteVentaMovil.garantiaGeneral || ''}
                      onChange={(e) =>
                        setClienteVentaMovil({
                          ...clienteVentaMovil,
                          garantiaGeneral: e.target.value
                        })
                      }
                      style={inputMovilStyle}
                    />
                  </div>

                  <div>
                    <label style={labelMiniStyle}>Validez de la Oferta</label>
                    <input
                      type="text"
                      value={clienteVentaMovil.validezDias}
                      onChange={(e) =>
                        setClienteVentaMovil({
                          ...clienteVentaMovil,
                          validezDias: e.target.value
                        })
                      }
                      style={inputMovilStyle}
                    />
                  </div>

                  <div style={{ gridColumn: '1 / -1' }}>
                    <label style={labelMiniStyle}>Condiciones de Pago</label>
                    <input
                      type="text"
                      value={clienteVentaMovil.condicionPago}
                      onChange={(e) =>
                        setClienteVentaMovil({
                          ...clienteVentaMovil,
                          condicionPago: e.target.value
                        })
                      }
                      style={inputMovilStyle}
                    />
                  </div>

                  <div style={{ gridColumn: '1 / -1', marginTop: '4px' }}>
                    <label
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '10px 12px',
                        backgroundColor: clienteVentaMovil.aplicaIVA ? '#eff6ff' : '#f8fafc',
                        border: clienteVentaMovil.aplicaIVA
                          ? '1.5px solid #0284c7'
                          : '1px solid #cbd5e1',
                        borderRadius: '8px',
                        fontSize: '12px',
                        fontWeight: '900',
                        color: '#0f172a',
                        cursor: 'pointer'
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(clienteVentaMovil.aplicaIVA)}
                        onChange={(e) =>
                          setClienteVentaMovil({
                            ...clienteVentaMovil,
                            aplicaIVA: e.target.checked
                          })
                        }
                        style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                      />
                      <span>
                        {clienteVentaMovil.aplicaIVA
                          ? '✓ Sumar 16% IVA en la Propuesta (Sub-Total "a" + 16% IVA)'
                          : 'Sin IVA — Indicar en la Propuesta que NO incluye IVA'}
                      </span>
                    </label>
                  </div>
                </div>

                <div
                  style={{
                    backgroundColor: '#0f172a',
                    color: '#ffffff',
                    borderRadius: '12px',
                    padding: '13px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px'
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '11.5px',
                      color: '#cbd5e1'
                    }}
                  >
                    <span>Sub-Total "a":</span>
                    <strong>${formatoMonedaPropuesta(subtotalVentaMovilUSD)} US$</strong>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '11.5px',
                      color: '#cbd5e1'
                    }}
                  >
                    <span>{clienteVentaMovil.aplicaIVA ? '16% IVA:' : 'IVA:'}</span>
                    <strong>
                      {clienteVentaMovil.aplicaIVA
                        ? `$${formatoMonedaPropuesta(ivaVentaMovilUSD)} US$`
                        : 'No incluye IVA'}
                    </strong>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      borderTop: '1px solid rgba(255,255,255,0.15)',
                      paddingTop: '6px',
                      marginTop: '2px'
                    }}
                  >
                    <span style={{ fontSize: '12px', fontWeight: '800' }}>
                      TOTAL GENERAL DE LA OFERTA:
                    </span>
                    <span style={{ fontSize: '19px', fontWeight: '900', color: '#38bdf8' }}>
                      ${formatoMonedaPropuesta(totalGeneralVentaMovilUSD)} US$
                    </span>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => procesarCotizacionMovil('WHATSAPP')}
                    style={{
                      padding: '12px 10px',
                      backgroundColor: '#059669',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '10px',
                      fontWeight: '900',
                      fontSize: '12.5px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px'
                    }}
                  >
                    <MessageCircle size={15} /> Enviar a WhatsApp
                  </button>

                  <button
                    type="button"
                    onClick={() => procesarCotizacionMovil('IMPRIMIR_PDF')}
                    style={{
                      padding: '12px 10px',
                      backgroundColor: '#0284c7',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '10px',
                      fontWeight: '900',
                      fontSize: '12.5px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px'
                    }}
                  >
                    <Printer size={15} /> PDF Oficial
                  </button>
                </div>
              </div>
            )}

            {subVistaVentasMovil === 'CREAR_EQUIPO' && (
              <form
                onSubmit={guardarNuevoEquipoDesdeMovil}
                style={{
                  flex: 1,
                  padding: '14px',
                  overflowY: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}
              >
                <div
                  style={{
                    backgroundColor: '#ffffff',
                    borderRadius: '12px',
                    padding: '12px',
                    border: '1px solid #cbd5e1',
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '8px'
                  }}
                >
                  <div>
                    <label style={labelMiniStyle}>Código *</label>
                    <input
                      type="text"
                      required
                      value={nuevoEquipoVentaMovil.codigo}
                      onChange={(e) =>
                        setNuevoEquipoVentaMovil({
                          ...nuevoEquipoVentaMovil,
                          codigo: e.target.value
                        })
                      }
                      style={inputMovilStyle}
                    />
                  </div>
                  <div>
                    <label style={labelMiniStyle}>Marca / Modelo</label>
                    <input
                      type="text"
                      value={nuevoEquipoVentaMovil.marcaModelo}
                      onChange={(e) =>
                        setNuevoEquipoVentaMovil({
                          ...nuevoEquipoVentaMovil,
                          marcaModelo: e.target.value
                        })
                      }
                      style={inputMovilStyle}
                    />
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <label style={labelMiniStyle}>Categoría Comercial</label>
                    <select
                      value={nuevoEquipoVentaMovil.categoria}
                      onChange={(e) =>
                        setNuevoEquipoVentaMovil({
                          ...nuevoEquipoVentaMovil,
                          categoria: e.target.value
                        })
                      }
                      style={inputMovilStyle}
                    >
                      {CATEGORIAS_PRODUCTOS_MOVIL.map((cat, idx) => (
                        <option key={idx} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <label style={labelMiniStyle}>Nombre del Equipo / Producto *</label>
                    <input
                      type="text"
                      required
                      value={nuevoEquipoVentaMovil.nombre}
                      onChange={(e) =>
                        setNuevoEquipoVentaMovil({
                          ...nuevoEquipoVentaMovil,
                          nombre: e.target.value
                        })
                      }
                      style={inputMovilStyle}
                    />
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <label style={labelMiniStyle}>Qué Incluye / Especificación</label>
                    <input
                      type="text"
                      value={nuevoEquipoVentaMovil.incluyeEspecificaciones}
                      onChange={(e) =>
                        setNuevoEquipoVentaMovil({
                          ...nuevoEquipoVentaMovil,
                          incluyeEspecificaciones: e.target.value
                        })
                      }
                      style={inputMovilStyle}
                    />
                  </div>
                  <div>
                    <label style={labelMiniStyle}>Costo Compra ($)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={nuevoEquipoVentaMovil.costoCompraUSD}
                      onChange={(e) => {
                        const c = Number(e.target.value) || 0;
                        const m = Number(nuevoEquipoVentaMovil.porcentajeMargen) || 0;
                        setNuevoEquipoVentaMovil({
                          ...nuevoEquipoVentaMovil,
                          costoCompraUSD: c,
                          precioVentaUSD: Number((c * (1 + m / 100)).toFixed(2))
                        });
                      }}
                      style={inputMovilStyle}
                    />
                  </div>
                  <div>
                    <label style={labelMiniStyle}>% Ganancia</label>
                    <input
                      type="number"
                      value={nuevoEquipoVentaMovil.porcentajeMargen}
                      onChange={(e) => {
                        const m = Number(e.target.value) || 0;
                        const c = Number(nuevoEquipoVentaMovil.costoCompraUSD) || 0;
                        setNuevoEquipoVentaMovil({
                          ...nuevoEquipoVentaMovil,
                          porcentajeMargen: m,
                          precioVentaUSD: Number((c * (1 + m / 100)).toFixed(2))
                        });
                      }}
                      style={inputMovilStyle}
                    />
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <label style={labelMiniStyle}>Precio de Venta Calculado (US$)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={nuevoEquipoVentaMovil.precioVentaUSD}
                      onChange={(e) =>
                        setNuevoEquipoVentaMovil({
                          ...nuevoEquipoVentaMovil,
                          precioVentaUSD: e.target.value
                        })
                      }
                      style={{ ...inputMovilStyle, fontWeight: '900', color: '#059669' }}
                    />
                  </div>

                  <div style={{ gridColumn: '1 / -1' }}>
                    <label
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                        padding: '10px',
                        backgroundColor: '#f1f5f9',
                        border: '1px dashed #0284c7',
                        borderRadius: '8px',
                        fontSize: '11.5px',
                        fontWeight: '800',
                        color: '#0369a1',
                        cursor: 'pointer'
                      }}
                    >
                      <Camera size={15} /> Foto Opcional Ligera (~14 KB)
                      <input
                        type="file"
                        accept="image/*"
                        onChange={capturarFotoLigeraEquipoMovil}
                        style={{ display: 'none' }}
                      />
                    </label>
                  </div>
                </div>

                <button
                  type="submit"
                  style={{
                    padding: '12px',
                    backgroundColor: '#0284c7',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '10px',
                    fontWeight: '900',
                    fontSize: '13px',
                    cursor: 'pointer'
                  }}
                >
                  Guardar en Nube y Agregar a Cotización
                </button>
              </form>
            )}
          </div>
        )}

        {/* ====================================================================
            VISTA 4: CALCULADORA MÓVIL DE INGENIERÍA TÉRMICA HVAC (BTU/h Y TR)
           ==================================================================== */}
        {navInferior === 'CALC_BTU' && (
          <div
            style={{
              flex: 1,
              padding: '14px 14px 64px 14px',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px'
            }}
          >
            <div
              style={{
                background: 'linear-gradient(135deg, #0f172a 0%, #0284c7 100%)',
                borderRadius: '14px',
                padding: '14px 16px',
                color: '#ffffff'
              }}
            >
              <div style={{ fontSize: '10px', color: '#bae6fd', fontWeight: '900' }}>
                CAPACIDAD TÉRMICA HVAC CALCULADA EN CAMPO (ASHRAE)
              </div>
              <div style={{ fontSize: '26px', fontWeight: '900', margin: '3px 0' }}>
                {resBTUMovil.totalBTU.toLocaleString()} BTU/h
              </div>
              <div
                style={{
                  display: 'flex',
                  gap: '6px',
                  flexWrap: 'wrap',
                  fontSize: '11.5px',
                  fontWeight: '800'
                }}
              >
                <span style={{ backgroundColor: '#10b981', padding: '3px 8px', borderRadius: '6px' }}>
                  ❄️ {resBTUMovil.totalTR} TR
                </span>
                <span
                  style={{
                    backgroundColor: 'rgba(255,255,255,0.2)',
                    padding: '3px 8px',
                    borderRadius: '6px'
                  }}
                >
                  💨 {resBTUMovil.cfmDisenoFinal} CFM
                </span>
                <span
                  style={{
                    backgroundColor: 'rgba(255,255,255,0.2)',
                    padding: '3px 8px',
                    borderRadius: '6px'
                  }}
                >
                  📐 {resBTUMovil.areaM2} m² ({resBTUMovil.volumenM3} m³)
                </span>
              </div>
            </div>

            <div
              style={{
                backgroundColor: '#ffffff',
                borderRadius: '12px',
                padding: '12px',
                border: '1px solid #cbd5e1',
                display: 'grid',
                gridTemplateColumns: '1fr 1fr 1fr',
                gap: '8px'
              }}
            >
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={labelMiniStyle}>Nombre del Ambiente / Sala Evaluada</label>
                <input
                  type="text"
                  value={calcMovil.nombreArea}
                  onChange={(e) =>
                    setCalcMovil({ ...calcMovil, nombreArea: e.target.value })
                  }
                  style={inputMovilStyle}
                />
              </div>

              <div style={{ gridColumn: '1 / -1' }}>
                <label style={labelMiniStyle}>Preset de Ambiente (ASHRAE 170)</label>
                <select
                  value={calcMovil.tipoAmbienteId}
                  onChange={(e) => seleccionarPresetAmbienteMovil(e.target.value)}
                  style={{ ...inputMovilStyle, fontWeight: '800', backgroundColor: '#f0fdf4' }}
                >
                  {TIPOS_AMBIENTE_MOVIL.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nombre}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={labelMiniStyle}>Largo (m)</label>
                <input
                  type="number"
                  step="0.1"
                  value={calcMovil.largoM}
                  onChange={(e) => setCalcMovil({ ...calcMovil, largoM: e.target.value })}
                  style={inputMovilStyle}
                />
              </div>

              <div>
                <label style={labelMiniStyle}>Ancho (m)</label>
                <input
                  type="number"
                  step="0.1"
                  value={calcMovil.anchoM}
                  onChange={(e) => setCalcMovil({ ...calcMovil, anchoM: e.target.value })}
                  style={inputMovilStyle}
                />
              </div>

              <div>
                <label style={labelMiniStyle}>Altura (m)</label>
                <input
                  type="number"
                  step="0.1"
                  value={calcMovil.alturaM}
                  onChange={(e) => setCalcMovil({ ...calcMovil, alturaM: e.target.value })}
                  style={inputMovilStyle}
                />
              </div>

              <div>
                <label style={labelMiniStyle}>T. Ext (°C)</label>
                <input
                  type="number"
                  value={calcMovil.tempExteriorC}
                  onChange={(e) =>
                    setCalcMovil({ ...calcMovil, tempExteriorC: e.target.value })
                  }
                  style={inputMovilStyle}
                />
              </div>

              <div>
                <label style={labelMiniStyle}>T. Int (°C)</label>
                <input
                  type="number"
                  value={calcMovil.tempInteriorC}
                  onChange={(e) =>
                    setCalcMovil({ ...calcMovil, tempInteriorC: e.target.value })
                  }
                  style={inputMovilStyle}
                />
              </div>

              <div>
                <label style={labelMiniStyle}>Personas</label>
                <input
                  type="number"
                  value={calcMovil.personasCount}
                  onChange={(e) =>
                    setCalcMovil({ ...calcMovil, personasCount: e.target.value })
                  }
                  style={inputMovilStyle}
                />
              </div>

              <div style={{ gridColumn: '1 / -1' }}>
                <label style={labelMiniStyle}>Característica de Paredes (Coeficiente U)</label>
                <select
                  value={calcMovil.tipoParedId}
                  onChange={(e) =>
                    setCalcMovil({ ...calcMovil, tipoParedId: e.target.value })
                  }
                  style={inputMovilStyle}
                >
                  {TIPOS_PAREDES_MOVIL.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nombre}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <button
                type="button"
                onClick={guardarCalculoMovilEnSede}
                style={{
                  padding: '11px',
                  backgroundColor: '#059669',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '10px',
                  fontWeight: '900',
                  fontSize: '12px',
                  cursor: 'pointer'
                }}
              >
                Guardar en Módulo 11
              </button>

              <button
                type="button"
                onClick={enviarCalculoMovilAlChat}
                style={{
                  padding: '11px',
                  backgroundColor: '#0284c7',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '10px',
                  fontWeight: '900',
                  fontSize: '12px',
                  cursor: 'pointer'
                }}
              >
                Enviar al Chat
              </button>

              <button
                type="button"
                onClick={enviarCalculoMovilABaseDatosAPU}
                style={{
                  gridColumn: '1 / -1',
                  padding: '11px',
                  backgroundColor: '#0f172a',
                  color: '#38bdf8',
                  border: 'none',
                  borderRadius: '10px',
                  fontWeight: '900',
                  fontSize: '12px',
                  cursor: 'pointer'
                }}
              >
                Crear Partida en Base de Datos de Presupuestos (Módulo 6)
              </button>
            </div>
          </div>
        )}

        {/* ====================================================================
            VISTA 5: CHAT INTERNO DE CAMPO (CANALES GRUPALES + DMs PRIVADOS 1 A 1)
           ==================================================================== */}
        {navInferior === 'CHAT' && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', paddingBottom: '56px' }}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                backgroundColor: '#ffffff',
                borderBottom: '1px solid #cbd5e1',
                padding: '8px 12px',
                gap: '8px'
              }}
            >
              <button
                type="button"
                onClick={() => setModoChatMovil('GRUPAL')}
                style={{
                  padding: '9px',
                  borderRadius: '8px',
                  border:
                    modoChatMovil === 'GRUPAL' ? '1.5px solid #0284c7' : '1px solid #cbd5e1',
                  backgroundColor: modoChatMovil === 'GRUPAL' ? '#e0f2fe' : '#f8fafc',
                  color: modoChatMovil === 'GRUPAL' ? '#0369a1' : '#475569',
                  fontSize: '12px',
                  fontWeight: '900',
                  cursor: 'pointer'
                }}
              >
                👥 Canales Grupales
              </button>

              <button
                type="button"
                onClick={() => setModoChatMovil('PRIVADO_DM')}
                style={{
                  padding: '9px',
                  borderRadius: '8px',
                  border:
                    modoChatMovil === 'PRIVADO_DM'
                      ? '1.5px solid #7c3aed'
                      : '1px solid #cbd5e1',
                  backgroundColor: modoChatMovil === 'PRIVADO_DM' ? '#f3e8ff' : '#f8fafc',
                  color: modoChatMovil === 'PRIVADO_DM' ? '#6d28d9' : '#475569',
                  fontSize: '12px',
                  fontWeight: '900',
                  cursor: 'pointer'
                }}
              >
                🔒 Privado (1 a 1)
              </button>
            </div>

            <div
              style={{
                padding: '8px 12px',
                backgroundColor: '#f1f5f9',
                borderBottom: '1px solid #cbd5e1'
              }}
            >
              {modoChatMovil === 'GRUPAL' ? (
                <select
                  value={canalGrupalActivo}
                  onChange={(e) => setCanalGrupalActivo(e.target.value)}
                  style={inputMovilStyle}
                >
                  {CANALES_GRUPALES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  value={destinatarioDM?.email || ''}
                  onChange={(e) => {
                    const u = usuariosDirectorio.find(
                      (x) => x.email.toLowerCase() === e.target.value.toLowerCase()
                    );
                    if (u) setDestinatarioDM(u);
                  }}
                  style={inputMovilStyle}
                >
                  {usuariosDirectorio.map((u) => (
                    <option key={u.id || u.email} value={u.email}>
                      🔒 Chat 1 a 1 con: {u.nombre} ({u.cargo})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div
              ref={chatScrollRef}
              style={{
                flex: 1,
                minHeight: '280px',
                padding: '12px',
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                backgroundColor: '#f8fafc'
              }}
            >
              {mensajesVisiblesMovil.map((m) => {
                const esMio =
                  m.autor === miNombreActual ||
                  (m.autorEmail && m.autorEmail.toLowerCase() === miEmailActual);

                return (
                  <div
                    key={m.id}
                    style={{
                      alignSelf: esMio ? 'flex-end' : 'flex-start',
                      maxWidth: '85%',
                      backgroundColor: esMio ? '#0284c7' : '#ffffff',
                      color: esMio ? '#ffffff' : '#0f172a',
                      border: esMio ? 'none' : '1px solid #cbd5e1',
                      borderRadius: '14px',
                      padding: '10px 12px',
                      fontSize: '12.5px'
                    }}
                  >
                    <div style={{ fontSize: '10px', fontWeight: '800', marginBottom: '2px' }}>
                      {m.esPrivado ? '🔒 ' : ''}
                      {m.autor} • {m.fechaHora}
                    </div>
                    <div>{m.texto}</div>
                  </div>
                );
              })}
            </div>

            <div
              style={{
                backgroundColor: '#ffffff',
                borderTop: '1px solid #cbd5e1',
                padding: '8px 10px'
              }}
            >
              {otActiva && (
                <button
                  type="button"
                  onClick={adjuntarOTActivaAlMensaje}
                  style={{
                    width: '100%',
                    marginBottom: '6px',
                    padding: '6px',
                    backgroundColor: '#f0f9ff',
                    border: '1px dashed #0284c7',
                    borderRadius: '6px',
                    color: '#0369a1',
                    fontSize: '11px',
                    fontWeight: '800',
                    cursor: 'pointer'
                  }}
                >
                  📎 Adjuntar datos de {otActiva.folio}
                </button>
              )}

              <form onSubmit={enviarMensajeMovil} style={{ display: 'flex', gap: '6px' }}>
                <input
                  type="text"
                  placeholder="Escribe un mensaje..."
                  value={textoMensaje}
                  onChange={(e) => setTextoMensaje(e.target.value)}
                  style={{ ...inputMovilStyle, flex: 1 }}
                />
                <button
                  type="submit"
                  style={{
                    padding: '10px 14px',
                    backgroundColor: '#0284c7',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '10px',
                    cursor: 'pointer'
                  }}
                >
                  <Send size={16} />
                </button>
              </form>
            </div>
          </div>
        )}

        {/* ====================================================================
            MODAL ASISTENTE DE INSTALACIÓN EN TELÉFONO (ANDROID Y IPHONE / IPAD)
           ==================================================================== */}
        {modalInstalarAppAbierto && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              backgroundColor: 'rgba(15, 23, 42, 0.82)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 10000,
              padding: '18px'
            }}
          >
            <div
              style={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                width: '100%',
                maxWidth: '420px',
                overflow: 'hidden',
                boxShadow: '0 25px 50px rgba(0,0,0,0.45)'
              }}
            >
              <div
                style={{
                  background: 'linear-gradient(135deg, #0f172a 0%, #0284c7 100%)',
                  color: '#ffffff',
                  padding: '16px 18px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <Smartphone size={22} color="#38bdf8" />
                  <div>
                    <div style={{ fontSize: '10px', color: '#bae6fd', fontWeight: '800' }}>
                      INSTALACIÓN OFICIAL PWA • IGC INTEGRA
                    </div>
                    <div style={{ fontSize: '15px', fontWeight: '900' }}>
                      Instalar App en este Teléfono
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setModalInstalarAppAbierto(false)}
                  style={{
                    background: 'rgba(255,255,255,0.15)',
                    border: 'none',
                    color: '#ffffff',
                    padding: '5px',
                    borderRadius: '6px',
                    cursor: 'pointer'
                  }}
                >
                  <X size={16} />
                </button>
              </div>

              <div style={{ padding: '18px', fontSize: '12.5px', color: '#334155' }}>
                <div
                  style={{
                    backgroundColor: '#f0f9ff',
                    border: '1px solid #bae6fd',
                    borderRadius: '10px',
                    padding: '12px',
                    marginBottom: '12px'
                  }}
                >
                  <div style={{ fontWeight: '900', color: '#0369a1', marginBottom: '4px' }}>
                    🤖 En Teléfonos Android (Chrome):
                  </div>
                  <div>
                    1. Toca el botón de <strong>3 puntos (⋮)</strong> en la esquina superior derecha del navegador.
                  </div>
                  <div style={{ marginTop: '3px' }}>
                    2. Selecciona <strong>"Instalar aplicación"</strong> o{' '}
                    <strong>"Agregar a la pantalla principal"</strong>.
                  </div>
                </div>

                <div
                  style={{
                    backgroundColor: '#f8fafc',
                    border: '1px solid #cbd5e1',
                    borderRadius: '10px',
                    padding: '12px',
                    marginBottom: '16px'
                  }}
                >
                  <div style={{ fontWeight: '900', color: '#0f172a', marginBottom: '4px' }}>
                    🍎 En iPhone y iPad (Safari / Chrome):
                  </div>
                  <div>
                    1. Toca el ícono de <strong>Compartir [↑]</strong> en la barra inferior de Safari.
                  </div>
                  <div style={{ marginTop: '3px' }}>
                    2. Desliza hacia abajo y toca <strong>"Agregar a inicio"</strong> y luego{' '}
                    <strong>"Agregar"</strong>.
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setModalInstalarAppAbierto(false)}
                  style={{
                    width: '100%',
                    padding: '11px',
                    backgroundColor: '#0284c7',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '10px',
                    fontWeight: '900',
                    fontSize: '13px',
                    cursor: 'pointer'
                  }}
                >
                  Entendido
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ====================================================================
            MODAL MÓVIL RÁPIDO PARA ABRIR ORDEN DE TRABAJO EN SITIO DESDE QR
           ==================================================================== */}
        {modalCrearOTDesdeQR.abierto && modalCrearOTDesdeQR.equipo && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              backgroundColor: 'rgba(15, 23, 42, 0.78)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 9999,
              padding: '16px'
            }}
          >
            <div
              style={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                width: '100%',
                maxWidth: '420px',
                overflow: 'hidden',
                boxShadow: '0 20px 40px rgba(0,0,0,0.4)'
              }}
            >
              <div
                style={{
                  background: 'linear-gradient(135deg, #0f172a 0%, #0284c7 100%)',
                  color: '#ffffff',
                  padding: '14px 16px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}
              >
                <div>
                  <div style={{ fontSize: '10px', color: '#bae6fd', fontWeight: '800' }}>
                    APERTURA DE OT EN CAMPO VÍA QR
                  </div>
                  <div style={{ fontSize: '14px', fontWeight: '900' }}>
                    {modalCrearOTDesdeQR.equipo.codigo} — {modalCrearOTDesdeQR.equipo.nombre}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setModalCrearOTDesdeQR({ ...modalCrearOTDesdeQR, abierto: false })
                  }
                  style={{
                    background: 'rgba(255,255,255,0.15)',
                    border: 'none',
                    color: '#ffffff',
                    padding: '5px',
                    borderRadius: '6px',
                    cursor: 'pointer'
                  }}
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={crearOrdenEnSitioDesdeMovil} style={{ padding: '16px' }}>
                <div style={{ marginBottom: '10px' }}>
                  <label style={labelMiniStyle}>Falla Detectada o Trabajo a Realizar *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: Alarma de alta presión / Mantenimiento en sitio..."
                    value={modalCrearOTDesdeQR.tituloFalla}
                    onChange={(e) =>
                      setModalCrearOTDesdeQR({
                        ...modalCrearOTDesdeQR,
                        tituloFalla: e.target.value
                      })
                    }
                    style={inputMovilStyle}
                  />
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '8px',
                    marginBottom: '14px'
                  }}
                >
                  <div>
                    <label style={labelMiniStyle}>Tipo de Intervención</label>
                    <select
                      value={modalCrearOTDesdeQR.tipoOT}
                      onChange={(e) =>
                        setModalCrearOTDesdeQR({
                          ...modalCrearOTDesdeQR,
                          tipoOT: e.target.value
                        })
                      }
                      style={inputMovilStyle}
                    >
                      <option value="Correctivo Emergencia">Correctivo Emergencia</option>
                      <option value="Preventivo Programado">Preventivo en Sitio</option>
                      <option value="Certificación NFPA 99">Certificación NFPA 99</option>
                    </select>
                  </div>

                  <div>
                    <label style={labelMiniStyle}>Prioridad</label>
                    <select
                      value={modalCrearOTDesdeQR.prioridad}
                      onChange={(e) =>
                        setModalCrearOTDesdeQR({
                          ...modalCrearOTDesdeQR,
                          prioridad: e.target.value
                        })
                      }
                      style={inputMovilStyle}
                    >
                      <option value="Crítica NFPA 99">🔴 Crítica NFPA 99</option>
                      <option value="Alta">🟠 Alta</option>
                      <option value="Media">🔵 Media</option>
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  style={{
                    width: '100%',
                    padding: '12px',
                    backgroundColor: '#059669',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '10px',
                    fontWeight: '900',
                    fontSize: '13px',
                    cursor: 'pointer'
                  }}
                >
                  Confirmar y Abrir Orden Ahora
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const tdColetillaStyle = {
  padding: '5px 10px',
  borderBottom: '1px solid #cbd5e1',
  borderRight: '1px solid #cbd5e1',
  color: '#0f172a'
};

const pillCatMovil = (activo) => ({
  padding: '6px 12px',
  borderRadius: '999px',
  border: activo ? '1.5px solid #0284c7' : '1px solid #cbd5e1',
  backgroundColor: activo ? '#0284c7' : '#ffffff',
  color: activo ? '#ffffff' : '#334155',
  fontSize: '11px',
  fontWeight: '800',
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  flexShrink: 0
});

const labelMiniStyle = {
  display: 'block',
  fontSize: '10.5px',
  fontWeight: '800',
  color: '#475569',
  marginBottom: '3px',
  textTransform: 'uppercase'
};

const inputMovilStyle = {
  width: '100%',
  padding: '9px 11px',
  borderRadius: '8px',
  border: '1px solid #cbd5e1',
  fontSize: '13px',
  boxSizing: 'border-box',
  backgroundColor: '#ffffff'
};