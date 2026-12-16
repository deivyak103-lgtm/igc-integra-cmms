import React, { useState, useEffect } from 'react';
import { db } from '../../config/firebase';
import {
  collection,
  getDocs,
  deleteDoc,
  setDoc,
  doc
} from 'firebase/firestore';
import * as XLSX from 'xlsx';

import CorporateLogo from '../../components/CorporateLogo';
import { saveMasterBudgetV3 } from '../../services/treasuryV3Service';
import { getZones, createZone, updateZone } from '../../services/assetsService';
import { createBudget } from '../../services/financeService';

import {
  ShoppingBag,
  PackagePlus,
  Upload,
  Download,
  Search,
  Plus,
  Minus,
  Trash2,
  Edit3,
  Printer,
  Share2,
  MessageCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Camera,
  Copy,
  X,
  Layers,
  Landmark,
  LayoutGrid,
  List,
  Phone,
  ShoppingCart,
  RefreshCw,
  FileSpreadsheet
} from 'lucide-react';

const STORAGE_KEYS = {
  SALES_CATALOG: 'igc_sales_catalog_v1',
  SALES_QUOTES: 'igc_sales_quotes_v1',
  PUBLIC_CONFIG: 'igc_public_catalog_config_v1'
};

const CATEGORIAS_PRODUCTOS = [
  'Gases Medicinales y Vacío Clínico (NFPA 99)',
  'Equipos de Climatización, Chillers y UMAs (HVAC)',
  'Electromedicina, Monitores y Soporte de Vida',
  'Esterilización, Autoclaves y Vapor Clínico',
  'Filtros Absolutos HEPA, Prefiltros y Calidad de Aire',
  'Potencia Eléctrica, UPS Clínicos y Tableros Aislados',
  'Señalética en Acero Inoxidable y Mobiliario Clínico',
  'Kits de Repuestos, Sellos Mecánicos y Consumibles'
];

// Formateador de números estilo venezolano/europeo para la Propuesta (Ej: 2.876,02)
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

// ============================================================================
// DISPARADOR NATIVO DE WHATSAPP MEDIANTE ETIQUETA <a> (SIN BLOQUEO EN SAFARI iOS)
// ============================================================================
const abrirEnlaceWhatsAppUniversal = (telefonoDestino, textoMensaje) => {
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

// ============================================================================
// SEMILLA INICIAL DE EQUIPOS Y PRODUCTOS PREESTABLECIDOS PARA LA VENTA
// ============================================================================
export const INITIAL_SALES_CATALOG_SEED = [
  {
    id: 'prod-nfpa-001',
    codigo: 'EQ-VAC-10HP',
    nombre: 'SISTEMA DE VACÍO MÉDICO DÚPLEX LIBRE DE ACEITE 10 HP (NORMA NFPA 99)',
    marcaModelo: 'BeaconMedæs / LHV-10D-NFPA99',
    categoria: 'Gases Medicinales y Vacío Clínico (NFPA 99)',
    incluyeEspecificaciones:
      '2 CABEZALES ROTATIVOS 10 HP, TANQUE PULMÓN 400 GALONES ASME, TABLERO DE ALTERNANCIA AUTOMÁTICA NEMA 12 Y FILTROS BACTERIOLÓGICOS DÚPLEX',
    unidad: 'SIST',
    garantia: '12 Meses contra defectos de fábrica',
    tiempoEntrega: '15 días hábiles',
    stockDisponible: 2,
    costoCompraUSD: 6200.0,
    costoFleteUSD: 450.0,
    porcentajeMargen: 35,
    precioVentaUSD: 8977.5,
    fotoUrl: ''
  },
  {
    id: 'prod-nfpa-002',
    codigo: 'EQ-MAN-2X6',
    nombre: 'MANIFOLD AUTOMÁTICO DIGITAL PARA OXÍGENO MEDICINAL 2X6 CILINDROS',
    marcaModelo: 'Amico / Alert-2 Digital NFPA 99',
    categoria: 'Gases Medicinales y Vacío Clínico (NFPA 99)',
    incluyeEspecificaciones:
      'CABEZAL DIGITAL CON CAMBIO AUTOMÁTICO DE BANCADA, BANCADAS DE LATÓN FORJADO PARA 12 CILINDROS, PIGTAILS DE COBRE RÍGIDO Y VÁLVULAS DE ALIVIO',
    unidad: 'SIST',
    garantia: '12 Meses certificada',
    tiempoEntrega: 'Entrega Inmediata (En Stock)',
    stockDisponible: 4,
    costoCompraUSD: 2100.0,
    costoFleteUSD: 180.0,
    porcentajeMargen: 40,
    precioVentaUSD: 3192.0,
    fotoUrl: ''
  },
  {
    id: 'prod-nfpa-003',
    codigo: 'TOM-CHEM-O2',
    nombre: 'TOMA MURAL PARA GASES MEDICINALES (O2 / VAC / AIRE) CONEXIÓN CHEMETRON / DISS',
    marcaModelo: 'Ohio Medical / Grado Hospitalario UL',
    categoria: 'Gases Medicinales y Vacío Clínico (NFPA 99)',
    incluyeEspecificaciones:
      'CUERPO BASE DE EMPOTRAR CON TUBO DE COBRE TIPO K SOLDADO DE FÁBRICA, PLACA FRONTAL CROMADA, DOBLE VÁLVULA CHECK E IDENTIFICACIÓN DE COLOR NFPA 99',
    unidad: 'UND',
    garantia: '12 Meses',
    tiempoEntrega: 'Entrega Inmediata (En Stock)',
    stockDisponible: 45,
    costoCompraUSD: 42.0,
    costoFleteUSD: 3.0,
    porcentajeMargen: 55,
    precioVentaUSD: 69.75,
    fotoUrl: ''
  },
  {
    id: 'prod-hvac-004',
    codigo: 'UMA-QX-5TR',
    nombre: 'UNIDAD MANEJADORA DE AIRE (UMA) HIGIÉNICA QUIRÚRGICA 5.0 TR (60,000 BTU/H)',
    marcaModelo: 'Carrier / Línea Hospitalaria ASHRAE 170',
    categoria: 'Equipos de Climatización, Chillers y UMAs (HVAC)',
    incluyeEspecificaciones:
      'GABINETE DOBLE PARED TERMOACÚSTICO, BANDEJA DE CONDENSADO EN ACERO INOXIDABLE, ETAPAS DE FILTRACIÓN G4 + F8 + MÓDULO TERMINAL HEPA H14 99.97%',
    unidad: 'UND',
    garantia: '18 Meses en compresor y serpentín',
    tiempoEntrega: '20 días calendario',
    stockDisponible: 1,
    costoCompraUSD: 4500.0,
    costoFleteUSD: 400.0,
    porcentajeMargen: 35,
    precioVentaUSD: 6615.0,
    fotoUrl: ''
  },
  {
    id: 'prod-hvac-005',
    codigo: 'FIL-HEPA-H14',
    nombre: 'FILTRO ABSOLUTO HEPA H14 ANTIBACTERIANO 99.97% (24" X 24" X 12") QUIRÓFANO',
    marcaModelo: 'Camfil / AAF International',
    categoria: 'Filtros Absolutos HEPA, Prefiltros y Calidad de Aire',
    incluyeEspecificaciones:
      'MARCO DE ACERO GALVANIZADO DE ALTA CAPACIDAD, SELLO DE POLIURETANO CONTINUO Y CERTIFICADO INDIVIDUAL DE PRUEBA DOP/PAO',
    unidad: 'UND',
    garantia: 'Certificación de Eficiencia 99.97%',
    tiempoEntrega: 'Entrega Inmediata (En Stock)',
    stockDisponible: 12,
    costoCompraUSD: 165.0,
    costoFleteUSD: 15.0,
    porcentajeMargen: 45,
    precioVentaUSD: 261.0,
    fotoUrl: ''
  },
  {
    id: 'prod-elec-006',
    codigo: 'MON-UCI-12',
    nombre: 'MONITOR MULTIPARÁMETROS DE SIGNOS VITALES 12.1" TÁCTIL (UCI / QUIRÓFANO)',
    marcaModelo: 'Mindray / uMEC12 Grado Médico',
    categoria: 'Electromedicina, Monitores y Soporte de Vida',
    incluyeEspecificaciones:
      'PANTALLA LED 12.1 PULGADAS, MONITOREO ECG 5 DERIVACIONES, SpO2, PRESIÓN NO INVASIVA (NIBP), 2 CANALES DE TEMPERATURA, BATERÍA DE LITIO Y CABLES PACIENTE',
    unidad: 'UND',
    garantia: '12 Meses con soporte electromédico IGC INTEGRA',
    tiempoEntrega: 'Entrega Inmediata (En Stock)',
    stockDisponible: 6,
    costoCompraUSD: 980.0,
    costoFleteUSD: 60.0,
    porcentajeMargen: 42,
    precioVentaUSD: 1476.8,
    fotoUrl: ''
  },
  {
    id: 'prod-est-007',
    codigo: 'AUT-CLASEB-45L',
    nombre: 'AUTOCLAVE HORIZONTAL DE VAPOR DE MESA 45 LITROS CLASE B CON BOMBA DE VACÍO',
    marcaModelo: 'Tuttnauer / Serie Elara',
    categoria: 'Esterilización, Autoclaves y Vapor Clínico',
    incluyeEspecificaciones:
      'CÁMARA DE ACERO INOXIDABLE 316L, GENERADOR DE VAPOR INDEPENDIENTE, SECADO POR VACÍO FRACCIONADO E IMPRESORA DE CICLOS INTEGRADA',
    unidad: 'UND',
    garantia: '12 Meses',
    tiempoEntrega: '7 días hábiles',
    stockDisponible: 2,
    costoCompraUSD: 2450.0,
    costoFleteUSD: 200.0,
    porcentajeMargen: 38,
    precioVentaUSD: 3657.0,
    fotoUrl: ''
  }
];

const sanitizarProductoPublico = (p) => ({
  id: p.id || String(p.codigo || '').replace(/[^a-zA-Z0-9_-]/g, '_'),
  codigo: String(p.codigo || '').trim().toUpperCase(),
  nombre: String(p.nombre || '').trim().toUpperCase(),
  marcaModelo: String(p.marcaModelo || '').trim(),
  categoria: String(p.categoria || 'General').trim(),
  incluyeEspecificaciones: String(p.incluyeEspecificaciones || '').trim().toUpperCase(),
  unidad: String(p.unidad || 'UND').trim().toUpperCase(),
  garantia: String(p.garantia || '12 Meses').trim(),
  tiempoEntrega: String(p.tiempoEntrega || 'Consultar').trim(),
  stockDisponible: Number(p.stockDisponible) || 0,
  precioVentaUSD: Number(p.precioVentaUSD) || 0,
  fotoUrl: String(p.fotoUrl || '').trim(),
  publicado: Number(p.precioVentaUSD) > 0,
  updatedAt: p.updatedAt || new Date().toISOString()
});

const sincronizarProductoCatalogoPublico = async (prod) => {
  try {
    const idDoc = prod.id || String(prod.codigo || '').replace(/[^a-zA-Z0-9_-]/g, '_');
    if (!idDoc) return;
    if (Number(prod.precioVentaUSD) > 0) {
      await setDoc(doc(db, 'catalogo_publico', idDoc), sanitizarProductoPublico(prod), { merge: true });
    } else {
      await deleteDoc(doc(db, 'catalogo_publico', idDoc)).catch(() => {});
    }
  } catch {
    // Silencioso si no hay red o permisos
  }
};

export default function SalesCatalogPortal({
  sedeActivaId = 'TODAS',
  sedeActivaNombre = 'Todas las Sedes Consolidado',
  usuarioActivo,
  esRolContable = false,
  modoVistaPublicaInicial = false
}) {
  // 4 Pestañas del Módulo 12:
  // 'COTIZADOR_RAPIDO' | 'BASE_DATOS_EQUIPOS' | 'CATALOGO_PUBLICO' | 'HISTORIAL_COTIZACIONES'
  const [pestanaActiva, setPestanaActiva] = useState(
    modoVistaPublicaInicial
      ? 'CATALOGO_PUBLICO'
      : esRolContable
      ? 'HISTORIAL_COTIZACIONES'
      : 'COTIZADOR_RAPIDO'
  );

  const [catalogoProductos, setCatalogoProductos] = useState([]);
  const [cotizacionesEmitidas, setCotizacionesEmitidas] = useState([]);
  const [sedes, setSedes] = useState([]);
  const [notificacion, setNotificacion] = useState('');
  const [sincronizandoNube, setSincronizandoNube] = useState(false);

  // Filtros y modo de visualización del Catálogo (Cuadrícula vs Lista)
  const [busquedaProducto, setBusquedaProducto] = useState('');
  const [filtroCategoria, setFiltroCategoria] = useState('TODAS');
  const [modoDisenoCatalogo, setModoDisenoCatalogo] = useState('CUADRICULA');

  // Configuración del Catálogo Público (Sincronizada con Firebase)
  const [mostrarPreciosEnCatalogoPublico, setMostrarPreciosEnCatalogoPublico] = useState(() => {
    try {
      const conf = localStorage.getItem(STORAGE_KEYS.PUBLIC_CONFIG);
      return conf ? JSON.parse(conf).mostrarPrecios !== false : true;
    } catch {
      return true;
    }
  });

  const [telefonoWhatsAppCorporativo, setTelefonoWhatsAppCorporativo] = useState(() => {
    try {
      const conf = localStorage.getItem(STORAGE_KEYS.PUBLIC_CONFIG);
      return conf ? JSON.parse(conf).telefonoWhatsApp || '04120000000' : '04120000000';
    } catch {
      return '04120000000';
    }
  });

  // ============================================================================
  // CARRITO DE SOLICITUD B2B PARA CLIENTES EXTERNOS (EN EL LINK DEL CATÁLOGO)
  // ============================================================================
  const [carritoClientePublico, setCarritoClientePublico] = useState([]);
  const [modalPedidoPublicoAbierto, setModalPedidoPublicoAbierto] = useState(false);
  const [datosClientePublico, setDatosClientePublico] = useState({
    nombreContacto: '',
    clinicaEmpresa: '',
    rifCliente: '',
    telefonoContacto: '',
    observaciones: ''
  });

  // ============================================================================
  // ESTADOS DEL COTIZADOR INTERNO B2B (CON PRECIOS DE ÚLTIMA HORA)
  // ============================================================================
  const [carritoItems, setCarritoItems] = useState([
    {
      id: 'prod-nfpa-003',
      codigo: 'TOM-CHEM-O2',
      nombre: 'TOMA MURAL PARA GASES MEDICINALES (O2 / VAC / AIRE) CONEXIÓN CHEMETRON / DISS',
      marcaModelo: 'Ohio Medical / Grado Hospitalario UL',
      incluyeEspecificaciones:
        'CUERPO BASE DE EMPOTRAR CON TUBO DE COBRE TIPO K SOLDADO DE FÁBRICA, PLACA FRONTAL CROMADA, DOBLE VÁLVULA CHECK E IDENTIFICACIÓN DE COLOR NFPA 99',
      tiempoEntrega: 'Entrega Inmediata (En Stock)',
      garantia: '12 Meses',
      unidad: 'UND',
      cantidad: 10,
      costoBaseUnitarioUSD: 45.0,
      precioCatalogoUSD: 69.75,
      precioUnitarioOfertaUSD: 69.75,
      fotoUrl: ''
    }
  ]);

  const [descuentoEspecialGlobalUSD, setDescuentoEspecialGlobalUSD] = useState(0);
  const [aplicaIVACotizacion, setAplicaIVACotizacion] = useState(true);
  const [incluirFotosEnPDF, setIncluirFotosEnPDF] = useState(false);

  // Modal Previo de Personalización de Datos del Cliente (Antes de Generar la Cotización)
  const [modalDatosClienteAbierto, setModalDatosClienteAbierto] = useState(false);
  const [modoEdicionCotizacionId, setModoEdicionCotizacionId] = useState(null);

  const [formClienteCotizacion, setFormClienteCotizacion] = useState({
    codigoOferta: 'P001-HCC-112026',
    sedeId: 'sede-hcc-caracas',
    codigoCliente: 'HCC',
    clienteNombre: 'HOSPITAL DE CLINICAS CARACAS',
    clienteRif: 'J 00107494-5',
    direccionFiscal:
      'Av. Panteón con calle Alameda, Urbanización San Bernardino, Caracas 1010, Distrito Capital',
    telefonoCliente: '02125086111',
    emailCliente: 'ingenieria@clinicascaracas.com',
    atencionA: 'Ing. Eddy Perez',
    cargoAtencion: 'Mantenimiento Técnico / Ingeniería',
    fechaEmision: new Date().toISOString().slice(0, 10),
    tituloGeneralOferta: 'SUMINISTRO COMERCIAL DE EQUIPAMIENTO E INSUMOS HOSPITALARIOS',
    monedaOferta: 'Dolares, Tasa BCV.',
    ordenCompraANombreDe: 'IGC INTEGRA, C.A',
    validezDias: '5 Dias.',
    tiempoProcura: 'Entrega Inmediata',
    tiempoEjecucion: '2 dias',
    garantiaGeneral: '12 Meses contra defectos de fábrica',
    condicionPago: '50% Anticipo con la Orden de compra',
    guardarClienteEnSedes: true
  });

  // Cotización seleccionada actualmente para Imprimir PDF
  const [cotizacionActivaParaImprimir, setCotizacionActivaParaImprimir] = useState(null);

  // ============================================================================
  // ESTADOS DE LA BASE DE DATOS DE EQUIPOS (COSTO + % GANANCIA + FOTOS LIGERAS)
  // ============================================================================
  const [modalProductoAbierto, setModalProductoAbierto] = useState(false);
  const [modoEdicionProducto, setModoEdicionProducto] = useState(false);

  const [formProducto, setFormProducto] = useState({
    id: '',
    codigo: 'EQ-IGC-001',
    nombre: '',
    marcaModelo: '',
    categoria: CATEGORIAS_PRODUCTOS[0],
    incluyeEspecificaciones: '',
    unidad: 'UND',
    garantia: '12 Meses de Garantía Certificada',
    tiempoEntrega: 'Entrega Inmediata (En Stock)',
    stockDisponible: 5,
    costoCompraUSD: 100,
    costoFleteUSD: 0,
    porcentajeMargen: 35,
    precioVentaUSD: 135,
    fotoUrl: ''
  });

  useEffect(() => {
    cargarCatalogoYSedesDesdeNube();
  }, [sedeActivaId]);

  const mostrarAlerta = (texto) => {
    setNotificacion(texto);
    setTimeout(() => setNotificacion(''), 4400);
  };

  // ============================================================================
  // CARGA Y SINCRONIZACIÓN EN TIEMPO REAL CON CLOUD FIRESTORE (PC Y MÓVIL)
  // ============================================================================
  const cargarCatalogoYSedesDesdeNube = async () => {
    setSincronizandoNube(true);
    try {
      const listaZonas = await getZones();
      const sedesRaiz = listaZonas.filter(
        (z) => !z.parentId || z.parentId === 'ROOT' || z.tipo === 'SEDE'
      );
      setSedes(sedesRaiz);

      // 1. Leer configuración pública del catálogo desde Firestore
      try {
        const snapConf = await getDocs(collection(db, 'igc_public_config'));
        snapConf.forEach((d) => {
          if (d.id === 'catalogo_settings') {
            const dataConf = d.data();
            if (typeof dataConf.mostrarPrecios === 'boolean') {
              setMostrarPreciosEnCatalogoPublico(dataConf.mostrarPrecios);
            }
            if (dataConf.telefonoWhatsApp) {
              setTelefonoWhatsAppCorporativo(dataConf.telefonoWhatsApp);
            }
            localStorage.setItem(STORAGE_KEYS.PUBLIC_CONFIG, JSON.stringify(dataConf));
          }
        });
      } catch {
        // Fallback local
      }

      // 2. Cargar Catálogo de Equipos de Venta desde Firestore + LocalStorage
      if (modoVistaPublicaInicial) {
        const listaPublica = [];
        try {
          const snapPub = await getDocs(collection(db, 'catalogo_publico'));
          snapPub.forEach((d) => {
            const itemPub = { id: d.id, ...d.data() };
            if (Number(itemPub.precioVentaUSD) > 0 && itemPub.publicado !== false) {
              listaPublica.push(itemPub);
            }
          });
        } catch {
          // Sin conexion
        }
        setCatalogoProductos(listaPublica);
        setCotizacionesEmitidas([]);
        return;
      }

      const listaProd = [];
      try {
        const snapP = await getDocs(collection(db, 'salesCatalog'));
        snapP.forEach((d) => listaProd.push({ id: d.id, ...d.data() }));
      } catch {
        // Fallback local
      }

      const localesProd = JSON.parse(localStorage.getItem(STORAGE_KEYS.SALES_CATALOG) || '[]');
      localesProd.forEach((loc) => {
        if (!listaProd.some((x) => x.codigo === loc.codigo)) {
          listaProd.push(loc);
        }
      });

      const baseCatalogo =
        listaProd.length > 0 ? listaProd : INITIAL_SALES_CATALOG_SEED;

      setCatalogoProductos(baseCatalogo);
      localStorage.setItem(STORAGE_KEYS.SALES_CATALOG, JSON.stringify(baseCatalogo));

      if (listaProd.length === 0) {
        INITIAL_SALES_CATALOG_SEED.forEach((itemSemilla) => {
          const idDoc = itemSemilla.codigo.replace(/[^a-zA-Z0-9_-]/g, '_');
          setDoc(doc(db, 'salesCatalog', idDoc), itemSemilla, { merge: true }).catch(() => {});
          sincronizarProductoCatalogoPublico({ ...itemSemilla, id: idDoc });
        });
      } else {
        try {
          const snapCheckPub = await getDocs(collection(db, 'catalogo_publico'));
          if (snapCheckPub.empty) {
            baseCatalogo
              .filter((p) => Number(p.precioVentaUSD) > 0)
              .forEach((p) => sincronizarProductoCatalogoPublico(p));
          }
        } catch {
          // Ignorar
        }
      }

      const listaQuotes = [];
      try {
        const [snapQ, snapWeb] = await Promise.all([
          getDocs(collection(db, 'salesQuotes')).catch(() => null),
          getDocs(collection(db, 'solicitudes_catalogo_publico')).catch(() => null)
        ]);
        if (snapQ) snapQ.forEach((d) => listaQuotes.push({ id: d.id, ...d.data() }));
        if (snapWeb) {
          snapWeb.forEach((d) => {
            const dataWeb = { id: d.id, origenWebPublica: true, ...d.data() };
            if (!listaQuotes.some((x) => x.id === dataWeb.id || x.codigoOferta === dataWeb.codigoOferta)) {
              listaQuotes.push(dataWeb);
            }
          });
        }
      } catch {
        // Fallback local
      }

      const localesQuotes = JSON.parse(localStorage.getItem(STORAGE_KEYS.SALES_QUOTES) || '[]');
      localesQuotes.forEach((loc) => {
        if (!listaQuotes.some((x) => x.id === loc.id || x.codigoOferta === loc.codigoOferta)) {
          listaQuotes.push(loc);
        }
      });

      setCotizacionesEmitidas(listaQuotes);
      localStorage.setItem(STORAGE_KEYS.SALES_QUOTES, JSON.stringify(listaQuotes));

      const sedeDefault =
        sedeActivaId !== 'TODAS'
          ? sedesRaiz.find((s) => s.id === sedeActivaId) || sedesRaiz[0]
          : sedesRaiz[0];

      if (sedeDefault) {
        autocompletarClienteDesdeSede(sedeDefault.id, sedesRaiz, listaQuotes);
      }
    } catch (error) {
      console.error('Error cargando Módulo 12 de Ventas:', error);
    } finally {
      setSincronizandoNube(false);
    }
  };

  const guardarConfiguracionPublicaEnNube = async (nuevoMostrarPrecios, nuevoTelefono) => {
    const payload = {
      mostrarPrecios: nuevoMostrarPrecios,
      telefonoWhatsApp: nuevoTelefono,
      updatedAt: new Date().toISOString()
    };
    localStorage.setItem(STORAGE_KEYS.PUBLIC_CONFIG, JSON.stringify(payload));
    try {
      await setDoc(doc(db, 'igc_public_config', 'catalogo_settings'), payload, {
        merge: true
      });
    } catch {
      // Guardado local
    }
  };

  // Generar código oficial de Propuesta Comercial: P001-HCC-112026
  const generarCodigoCotizacionVenta = (
    codigoCli = 'HCC',
    fechaISO = '',
    listaActual = cotizacionesEmitidas
  ) => {
    const f = fechaISO ? new Date(`${fechaISO}T12:00:00`) : new Date();
    const mes = String(f.getMonth() + 1).padStart(2, '0');
    const anio = f.getFullYear();
    const corr = String(listaActual.length + 1).padStart(3, '0');
    const abrev = String(codigoCli || 'IGC').trim().toUpperCase();
    return `P${corr}-${abrev}-${mes}${anio}`;
  };

  const autocompletarClienteDesdeSede = (
    idSede,
    listaSedesRef = sedes,
    listaQuotesRef = cotizacionesEmitidas
  ) => {
    const sObj = listaSedesRef.find((s) => s.id === idSede);
    if (!sObj) return;

    const codCli = (sObj.codigo || 'CLI').toUpperCase();
    const nuevoCod = generarCodigoCotizacionVenta(
      codCli,
      formClienteCotizacion.fechaEmision,
      listaQuotesRef
    );

    setFormClienteCotizacion((prev) => ({
      ...prev,
      sedeId: sObj.id,
      codigoCliente: codCli,
      codigoOferta: modoEdicionCotizacionId ? prev.codigoOferta : nuevoCod,
      clienteNombre: (sObj.nombre || '').toUpperCase(),
      clienteRif: sObj.rifCliente || 'J-00000000-0',
      direccionFiscal:
        sObj.direccionFiscal ||
        'Av. Panteón con calle Alameda, Urbanización San Bernardino, Caracas 1010, Distrito Capital',
      telefonoCliente: sObj.telefonoCliente || '0212-0000000',
      emailCliente: sObj.emailCliente || 'serviciosgenerales@clinica.com',
      atencionA: sObj.atencionContacto || 'Ing. Jefe de Mantenimiento',
      cargoAtencion: sObj.cargoContacto || 'Mantenimiento Técnico'
    }));
  };

  // ============================================================================
  // 1. GESTIÓN DEL CARRITO DE COTIZACIÓN INTERNA Y PRECIOS DE ÚLTIMA HORA
  // ============================================================================
  const agregarProductoACotizacion = (prod) => {
    const costoBase =
      (Number(prod.costoCompraUSD) || 0) + (Number(prod.costoFleteUSD) || 0);
    const precioPreset = Number(prod.precioVentaUSD) || 0;

    setCarritoItems((prev) => {
      const existeIdx = prev.findIndex((item) => item.codigo === prod.codigo);
      if (existeIdx >= 0) {
        return prev.map((item, idx) =>
          idx === existeIdx
            ? { ...item, cantidad: Number(item.cantidad) + 1 }
            : item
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
          precioUnitarioOfertaUSD: precioPreset,
          fotoUrl: prod.fotoUrl || ''
        }
      ];
    });

    mostrarAlerta(`🛒 "${prod.codigo} — ${prod.nombre}" añadido a la cotización.`);
  };

  const cambiarCantidadItemCarrito = (idx, nuevaCant) => {
    const val = Math.max(1, Number(nuevaCant) || 1);
    setCarritoItems((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, cantidad: val } : item))
    );
  };

  const cambiarPrecioDirectoUltimaHora = (idx, nuevoPrecioDirecto) => {
    setCarritoItems((prev) =>
      prev.map((item, i) =>
        i === idx
          ? {
              ...item,
              precioUnitarioOfertaUSD:
                nuevoPrecioDirecto === '' ? '' : Number(nuevoPrecioDirecto)
            }
          : item
      )
    );
  };

  const restaurarPreciosDeCatalogoEnCarrito = () => {
    setCarritoItems((prev) =>
      prev.map((item) => ({
        ...item,
        precioUnitarioOfertaUSD: item.precioCatalogoUSD
      }))
    );
    setDescuentoEspecialGlobalUSD(0);
    mostrarAlerta('Precios de la cotización restaurados al valor oficial del catálogo.');
  };

  // Cálculos Financieros en Tiempo Real del Carrito + Escudo Privado de Ganancia
  const costoTotalRealCarritoUSD = carritoItems.reduce(
    (acc, it) =>
      acc + (Number(it.cantidad) || 0) * (Number(it.costoBaseUnitarioUSD) || 0),
    0
  );

  const subtotalBrutoCarritoUSD = carritoItems.reduce(
    (acc, it) =>
      acc + (Number(it.cantidad) || 0) * (Number(it.precioUnitarioOfertaUSD) || 0),
    0
  );

  const subtotalNetoOfertaUSD = Math.max(
    0,
    subtotalBrutoCarritoUSD - (Number(descuentoEspecialGlobalUSD) || 0)
  );

  const ivaOfertaUSD = aplicaIVACotizacion
    ? Number((subtotalNetoOfertaUSD * 0.16).toFixed(2))
    : 0;

  const totalGeneralOfertaUSD = Number(
    (subtotalNetoOfertaUSD + ivaOfertaUSD).toFixed(2)
  );

  const gananciaNetaRealUSD = Number(
    (subtotalNetoOfertaUSD - costoTotalRealCarritoUSD).toFixed(2)
  );

  const margenRealPorcentaje =
    costoTotalRealCarritoUSD > 0
      ? Number(((gananciaNetaRealUSD / costoTotalRealCarritoUSD) * 100).toFixed(1))
      : 100;

  const hayItemBajoCosto = carritoItems.some(
    (it) => Number(it.precioUnitarioOfertaUSD) < Number(it.costoBaseUnitarioUSD)
  );

  // ============================================================================
  // 2. PERSONALIZAR DATOS DEL CLIENTE Y GENERAR LA PROPUESTA OFICIAL
  // ============================================================================
  const abrirPasoPrevioDatosCliente = () => {
    if (carritoItems.length === 0) {
      alert('Selecciona al menos un (1) equipo o producto del listado para generar la cotización.');
      return;
    }
    setModalDatosClienteAbierto(true);
  };

  const confirmarClienteYGenerarCotizacion = (
    e,
    accionPosterior = 'IMPRIMIR_PDF'
  ) => {
    if (e) e.preventDefault();

    if (!formClienteCotizacion.clienteNombre.trim()) {
      alert('Por favor ingresa el nombre o Razón Social del Cliente.');
      return;
    }

    const nuevaCotizacion = {
      ...formClienteCotizacion,
      items: carritoItems,
      descuentoEspecialGlobalUSD: Number(descuentoEspecialGlobalUSD) || 0,
      aplicaIVA: aplicaIVACotizacion,
      incluirFotosEnPDF,
      costoTotalRealUSD: Number(costoTotalRealCarritoUSD.toFixed(2)),
      subtotalUSD: Number(subtotalNetoOfertaUSD.toFixed(2)),
      ivaUSD: Number(ivaOfertaUSD.toFixed(2)),
      totalUSD: Number(totalGeneralOfertaUSD.toFixed(2)),
      gananciaNetaEstimadaUSD: gananciaNetaRealUSD,
      margenPorcentaje: margenRealPorcentaje,
      estadoCotizacion: 'Emitida',
      vendedorResponsable: usuarioActivo?.nombre || 'Ing. Deivy Meléndez',
      createdAt: new Date().toISOString()
    };

    const docId = modoEdicionCotizacionId || 'vta-' + Date.now();
    const cotizacionFinal = { ...nuevaCotizacion, id: docId };

    const nuevaListaQuotes = [
      cotizacionFinal,
      ...cotizacionesEmitidas.filter((q) => q.id !== docId)
    ];

    setCotizacionesEmitidas(nuevaListaQuotes);
    localStorage.setItem(STORAGE_KEYS.SALES_QUOTES, JSON.stringify(nuevaListaQuotes));
    saveMasterBudgetV3({
      legacySourceId: docId,
      origen: 'VENTA_EQUIPOS',
      codigo: cotizacionFinal.codigoOferta || docId,
      fechaEmision: cotizacionFinal.fechaEmision,
      clienteNombre: cotizacionFinal.clienteNombre || 'Cliente Ventas',
      clienteRif: cotizacionFinal.rifCliente || '',
      titulo: cotizacionFinal.tituloGeneralOferta || 'Cotización Venta de Equipos',
      subtotalUsd: Number(cotizacionFinal.subtotalUSD || 0),
      aplicaIva: Boolean(cotizacionFinal.aplicaIVA),
      ivaUsd: Number(cotizacionFinal.ivaUSD || 0),
      totalUsd: Number(cotizacionFinal.totalUSD || 0),
      estado: 'EMITIDO',
      esHistorico: false,
      sinDesgloseHistorico: false,
      costoHistoricoEstimadoUsd: Math.max(0, Number(cotizacionFinal.subtotalUSD || 0) - Number(cotizacionFinal.gananciaNetaEstimadaUSD || 0))
    }, usuarioActivo).then(() => window.dispatchEvent(new CustomEvent('igc-treasury-v3-updated'))).catch(() => {});
    setCotizacionActivaParaImprimir(cotizacionFinal);
    setModalDatosClienteAbierto(false);
    setModoEdicionCotizacionId(null);

    // Guardar en Firebase en segundo plano
    setDoc(doc(db, 'salesQuotes', docId), cotizacionFinal, { merge: true }).catch(
      () => {}
    );

    if (formClienteCotizacion.guardarClienteEnSedes) {
      const sedeExistente = sedes.find(
        (s) =>
          s.id === formClienteCotizacion.sedeId ||
          s.codigo?.toUpperCase() === formClienteCotizacion.codigoCliente.toUpperCase()
      );
      if (sedeExistente) {
        updateZone(sedeExistente.id, {
          nombre: formClienteCotizacion.clienteNombre.toUpperCase(),
          codigo: formClienteCotizacion.codigoCliente.toUpperCase(),
          rifCliente: formClienteCotizacion.clienteRif,
          direccionFiscal: formClienteCotizacion.direccionFiscal,
          telefonoCliente: formClienteCotizacion.telefonoCliente,
          emailCliente: formClienteCotizacion.emailCliente,
          atencionContacto: formClienteCotizacion.atencionA,
          cargoContacto: formClienteCotizacion.cargoAtencion
        }).catch(() => {});
      } else {
        createZone({
          nombre: formClienteCotizacion.clienteNombre.toUpperCase(),
          codigo: formClienteCotizacion.codigoCliente.toUpperCase(),
          rifCliente: formClienteCotizacion.clienteRif,
          direccionFiscal: formClienteCotizacion.direccionFiscal,
          telefonoCliente: formClienteCotizacion.telefonoCliente,
          emailCliente: formClienteCotizacion.emailCliente,
          atencionContacto: formClienteCotizacion.atencionA,
          cargoContacto: formClienteCotizacion.cargoAtencion,
          tipo: 'SEDE',
          parentId: null
        }).catch(() => {});
      }
    }

    if (accionPosterior === 'ENVIAR_WHATSAPP') {
      enviarCotizacionPorWhatsApp(cotizacionFinal, false);
    } else if (accionPosterior === 'IMPRIMIR_PDF') {
      mostrarAlerta(
        `✅ Propuesta ${cotizacionFinal.codigoOferta} generada. Abriendo vista de impresión PDF...`
      );
      setTimeout(() => {
        window.print();
      }, 240);
    } else {
      mostrarAlerta(`✅ Propuesta ${cotizacionFinal.codigoOferta} guardada.`);
      setPestanaActiva('HISTORIAL_COTIZACIONES');
    }
  };

  // ============================================================================
  // 3. ENVÍO DIRECTO A WHATSAPP CON TODAS LAS COLETILLAS COMERCIALES
  // ============================================================================
  const enviarCotizacionPorWhatsApp = (cotizacion, dispararImpresionPDF = false) => {
    setCotizacionActivaParaImprimir(cotizacion);

    const detalleEquiposTexto = (cotizacion.items || [])
      .map(
        (it, idx) =>
          `• *${idx + 1}. [${it.codigo}] ${it.nombre}*\n   Cant: ${it.cantidad} ${
            it.unidad || 'UND'
          } × $${formatoMonedaPropuesta(it.precioUnitarioOfertaUSD)} = *$${formatoMonedaPropuesta(
            Number(it.cantidad) * Number(it.precioUnitarioOfertaUSD)
          )} US$*`
      )
      .join('\n');

    const desgloseTotalesWA = cotizacion.aplicaIVA
      ? `💵 *Sub-Total "a":* $${formatoMonedaPropuesta(cotizacion.subtotalUSD)} US$\n` +
        `🧾 *16% IVA:* $${formatoMonedaPropuesta(cotizacion.ivaUSD)} US$\n` +
        `💰 *TOTAL GENERAL DE LA OFERTA:* *$${formatoMonedaPropuesta(cotizacion.totalUSD)} US$*`
      : `💰 *TOTAL GENERAL DE LA OFERTA:* *$${formatoMonedaPropuesta(
          cotizacion.totalUSD
        )} US$* _(Precios no incluyen IVA)_`;

    const mensajeWhatsApp =
      `*IGC INTEGRA, C.A. • RIF: J-507899632*\n` +
      `*PROPUESTA COMERCIAL N°: ${cotizacion.codigoOferta}*\n` +
      `📅 Fecha: ${formatearFechaDDMMYYYY(cotizacion.fechaEmision)}\n\n` +
      `🏥 *Señores:* ${cotizacion.clienteNombre}\n` +
      `🆔 *RIF:* ${cotizacion.clienteRif}\n` +
      `👤 *At´n:* ${cotizacion.atencionA} (${cotizacion.cargoAtencion || 'Ingeniería'})\n\n` +
      `Estimados Señores,\nNos complace presentarles nuestra oferta (${cotizacion.tituloGeneralOferta}):\n\n` +
      `${detalleEquiposTexto}\n\n` +
      `${desgloseTotalesWA}\n\n` +
      `*CONDICIONES COMERCIALES:*\n` +
      `• *Los precios ofertados son:* ${cotizacion.monedaOferta || 'Dolares, Tasa BCV.'}\n` +
      `• *Colocar Orden de Compra a nombre de:* ${cotizacion.ordenCompraANombreDe || 'IGC INTEGRA, C.A'}\n` +
      `• *Validez de la oferta:* ${cotizacion.validezDias || '5 Dias.'}\n` +
      `• *Procura:* ${cotizacion.tiempoProcura || 'Inmediata'}\n` +
      `• *Tiempo Ejecución y puesta en marcha:* ${cotizacion.tiempoEjecucion || '2 dias'}\n` +
      `• *Garantía:* ${cotizacion.garantiaGeneral || '12 Meses'}\n` +
      `• *Condiciones de Pago:* ${cotizacion.condicionPago}\n\n` +
      `_Emitido por Presidencia: Ing. Deivy Meléndez (deivy.melendez@igcintegra.com)_`;

    const esMovil = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
    if (dispararImpresionPDF && !esMovil) {
      window.print();
    }

    abrirEnlaceWhatsAppUniversal(cotizacion.telefonoCliente, mensajeWhatsApp);
  };

  // Exportar relación de Propuestas y Cotizaciones en Excel para la Contadora
  const exportarCotizacionesExcelContadora = () => {
    if (cotizacionesEmitidas.length === 0) {
      alert('No hay ofertas registradas para exportar.');
      return;
    }

    const filasContables = cotizacionesEmitidas.map((q) => ({
      Oferta_Numero: q.codigoOferta,
      Fecha_Emision: formatearFechaDDMMYYYY(q.fechaEmision),
      Razon_Social_Cliente: q.clienteNombre,
      RIF_Cliente: q.clienteRif,
      Atencion: q.atencionA,
      Concepto_Oferta: q.tituloGeneralOferta,
      SubTotal_USD: Number(q.subtotalUSD || 0),
      Aplica_IVA_16: q.aplicaIVA ? 'SI (16%)' : 'NO INCLUYE IVA',
      Monto_IVA_16_USD: Number(q.ivaUSD || 0),
      Total_General_Oferta_USD: Number(q.totalUSD || 0),
      Condicion_Pago: q.condicionPago,
      Validez: q.validezDias,
      Procura: q.tiempoProcura,
      Tiempo_Ejecucion: q.tiempoEjecucion || '2 dias',
      Estado: q.estadoCotizacion || 'Emitida'
    }));

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(filasContables);
    XLSX.utils.book_append_sheet(wb, ws, 'Propuestas_Ventas_SENIAT');
    XLSX.writeFile(
      wb,
      `RELACION_PROPUESTAS_VENTAS_IGC_INTEGRA_${new Date().toISOString().slice(0, 10)}.xlsx`
    );
  };

  // ============================================================================
  // 4. CARRITO Y PEDIDOS DE CLIENTES DESDE EL CATÁLOGO PÚBLICO WEB
  // ============================================================================
  const agregarAlCarritoPublicoCliente = (prod) => {
    setCarritoClientePublico((prev) => {
      const idx = prev.findIndex((p) => p.codigo === prod.codigo);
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
          unidad: prod.unidad || 'UND',
          cantidad: 1,
          costoBaseUnitarioUSD:
            (Number(prod.costoCompraUSD) || 0) + (Number(prod.costoFleteUSD) || 0),
          precioCatalogoUSD: Number(prod.precioVentaUSD) || 0,
          precioUnitarioOfertaUSD: Number(prod.precioVentaUSD) || 0,
          tiempoEntrega: prod.tiempoEntrega || 'Inmediata',
          garantia: prod.garantia || '12 Meses'
        }
      ];
    });
    mostrarAlerta(`✅ "${prod.nombre}" agregado a tu solicitud de cotización.`);
  };

  const cambiarCantidadCarritoPublico = (codigoProd, delta) => {
    setCarritoClientePublico((prev) =>
      prev
        .map((item) =>
          item.codigo === codigoProd
            ? { ...item, cantidad: Math.max(0, Number(item.cantidad) + delta) }
            : item
        )
        .filter((item) => item.cantidad > 0)
    );
  };

  const enviarSolicitudCompletaClientePublico = (e) => {
    e.preventDefault();
    if (carritoClientePublico.length === 0) return;

    const hoyISO = new Date().toISOString().slice(0, 10);
    const corr = String(cotizacionesEmitidas.length + 1).padStart(3, '0');
    const codigoGenerado = `WEB-${corr}-112026`;

    const totalRef = carritoClientePublico.reduce(
      (acc, it) => acc + Number(it.cantidad) * Number(it.precioUnitarioOfertaUSD),
      0
    );

    const costoRef = carritoClientePublico.reduce(
      (acc, it) => acc + Number(it.cantidad) * Number(it.costoBaseUnitarioUSD || 0),
      0
    );

    const registroSolicitudWeb = {
      id: 'web-req-' + Date.now(),
      codigoOferta: codigoGenerado,
      codigoCliente: 'WEB',
      clienteNombre: (
        datosClientePublico.clinicaEmpresa ||
        datosClientePublico.nombreContacto ||
        'CLIENTE CATÁLOGO WEB'
      ).toUpperCase(),
      clienteRif: datosClientePublico.rifCliente || 'Por confirmar',
      direccionFiscal: 'Solicitud recibida desde Catálogo Digital IGC INTEGRA',
      telefonoCliente: datosClientePublico.telefonoContacto || '',
      atencionA: datosClientePublico.nombreContacto || 'Gerencia de Compras',
      cargoAtencion: 'Compras / Ingeniería',
      fechaEmision: hoyISO,
      tituloGeneralOferta: 'SOLICITUD DE COTIZACIÓN RECIBIDA DESDE CATÁLOGO WEB',
      condicionPago: '50% Anticipo con la Orden de compra',
      validezDias: '5 Dias.',
      tiempoProcura: 'Inmediata',
      tiempoEjecucion: '2 dias',
      garantiaGeneral: '12 Meses',
      aplicaIVA: false,
      items: carritoClientePublico,
      subtotalUSD: Number(totalRef.toFixed(2)),
      ivaUSD: 0,
      totalUSD: Number(totalRef.toFixed(2)),
      gananciaNetaEstimadaUSD: Number((totalRef - costoRef).toFixed(2)),
      margenPorcentaje:
        costoRef > 0 ? Number((((totalRef - costoRef) / costoRef) * 100).toFixed(1)) : 35,
      estadoCotizacion: 'Solicitud Web Cliente',
      createdAt: new Date().toISOString()
    };

    const payloadSolicitudPublica = {
      ...registroSolicitudWeb,
      items: (registroSolicitudWeb.items || []).map((it) => ({
        codigo: it.codigo || '',
        nombre: it.nombre || '',
        marcaModelo: it.marcaModelo || '',
        unidad: it.unidad || 'UND',
        cantidad: Number(it.cantidad) || 1,
        precioUnitarioOfertaUSD: Number(it.precioUnitarioOfertaUSD) || 0
      }))
    };
    delete payloadSolicitudPublica.gananciaNetaEstimadaUSD;
    delete payloadSolicitudPublica.margenPorcentaje;
    delete payloadSolicitudPublica.costoCompraUSD;
    delete payloadSolicitudPublica.costoFleteUSD;
    delete payloadSolicitudPublica.costoBaseUnitarioUSD;
    delete payloadSolicitudPublica.margen;
    delete payloadSolicitudPublica.utilidad;

    if (!modoVistaPublicaInicial) {
      const nuevaLista = [payloadSolicitudPublica, ...cotizacionesEmitidas];
      setCotizacionesEmitidas(nuevaLista);
      localStorage.setItem(STORAGE_KEYS.SALES_QUOTES, JSON.stringify(nuevaLista));
    }

    setDoc(
      doc(db, 'solicitudes_catalogo_publico', payloadSolicitudPublica.id),
      payloadSolicitudPublica,
      { merge: true }
    ).catch(() => {});

    const desglosePedido = carritoClientePublico
      .map(
        (it, i) =>
          `• *${i + 1}. [${it.codigo}] ${it.nombre}*\n   Cantidad solicitada: *${
            it.cantidad
          } ${it.unidad || 'UND'}*${
            mostrarPreciosEnCatalogoPublico
              ? ` (Ref: $${formatoMonedaPropuesta(
                  Number(it.cantidad) * Number(it.precioUnitarioOfertaUSD)
                )} US$)`
              : ''
          }`
      )
      .join('\n');

    const textoWhatsAppPedido =
      `🏥 *SOLICITUD DE COTIZACIÓN DESDE CATÁLOGO WEB — IGC INTEGRA, C.A.*\n` +
      `📋 *Ref. Solicitud:* ${codigoGenerado}\n\n` +
      `👤 *Solicitante:* ${datosClientePublico.nombreContacto}\n` +
      `🏢 *Clínica / Empresa:* ${datosClientePublico.clinicaEmpresa}\n` +
      `🆔 *RIF:* ${datosClientePublico.rifCliente || 'N/A'}\n` +
      `📞 *Teléfono:* ${datosClientePublico.telefonoContacto}\n\n` +
      `*EQUIPOS Y PRODUCTOS SOLICITADOS:*\n` +
      `${desglosePedido}\n\n` +
      (mostrarPreciosEnCatalogoPublico
        ? `💰 *Total Referencial:* *$${formatoMonedaPropuesta(totalRef)} US$*\n`
        : '') +
      (datosClientePublico.observaciones
        ? `📝 *Nota:* ${datosClientePublico.observaciones}\n\n`
        : '\n') +
      `_Solicito formalizar propuesta oficial de IGC INTEGRA, C.A._`;

    setModalPedidoPublicoAbierto(false);
    abrirEnlaceWhatsAppUniversal(telefonoWhatsAppCorporativo, textoWhatsAppPedido);
  };

  // Pasar una Cotización de Venta Aprobada al Módulo 7 (Facturación SENIAT)
  const enviarVentaAFacturacionSENIAT = async (cotizacion) => {
    const itemsParaSENIAT = (cotizacion.items || []).map((it) => ({
      id: it.id,
      capitulo: 'SUMINISTRO Y VENTA DE EQUIPOS',
      subCapitulo: cotizacion.tituloGeneralOferta || 'EQUIPAMIENTO HOSPITALARIO E INDUSTRIAL',
      codigo: it.codigo,
      tituloPartida: `${it.nombre} ${it.marcaModelo ? `(${it.marcaModelo})` : ''}`,
      descripcion: it.incluyeEspecificaciones || it.nombre,
      incluye: `GARANTÍA: ${it.garantia || '12 Meses'} • ENTREGA: ${
        it.tiempoEntrega || 'Inmediata'
      }`,
      unidad: it.unidad || 'UND',
      cantidad: Number(it.cantidad) || 1,
      precioUnitarioUSD: Number(it.precioUnitarioOfertaUSD) || 0,
      totalUSD: (Number(it.cantidad) || 1) * (Number(it.precioUnitarioOfertaUSD) || 0)
    }));

    await createBudget({
      codigo: cotizacion.codigoOferta,
      code: cotizacion.codigoOferta,
      codigoCliente: cotizacion.codigoCliente,
      titulo: cotizacion.tituloGeneralOferta,
      title: cotizacion.tituloGeneralOferta,
      sedeId: cotizacion.sedeId,
      zoneId: cotizacion.sedeId,
      clienteNombre: cotizacion.clienteNombre,
      clientName: cotizacion.clienteNombre,
      clienteRif: cotizacion.clienteRif,
      direccionFiscal: cotizacion.direccionFiscal,
      telefonoCliente: cotizacion.telefonoCliente,
      emailCliente: cotizacion.emailCliente,
      atencionA: cotizacion.atencionA,
      cargoAtencion: cotizacion.cargoAtencion,
      fechaEmision: cotizacion.fechaEmision,
      condicionPago: cotizacion.condicionPago,
      validezDias: cotizacion.validezDias,
      tiempoProcura: cotizacion.tiempoProcura,
      tiempoEjecucion: cotizacion.tiempoEjecucion,
      garantiaGeneral: cotizacion.garantiaGeneral,
      aplicaIVA: cotizacion.aplicaIVA,
      subtotalUSD: cotizacion.subtotalUSD,
      ivaUSD: cotizacion.ivaUSD,
      totalUSD: cotizacion.totalUSD,
      totalAmount: cotizacion.totalUSD,
      estadoComercial: 'Aprobado',
      status: 'Aprobado',
      estadoOT: 'Ejecutado (Con Acta)',
      items: itemsParaSENIAT
    });

    mostrarAlerta(
      `🧾 Propuesta ${cotizacion.codigoOferta} sincronizada con los Módulos 6 y 7 (Contabilidad y Tributos SENIAT).`
    );
  };

  // ============================================================================
  // 5. BASE DE DATOS DE EQUIPOS, COSTO + % MARGEN Y SÁBANA EXCEL EN FIREBASE
  // ============================================================================
  const recalcularPrecioVentaDesdeCostoYMargen = (
    costoCompra,
    costoFlete,
    pctMargen
  ) => {
    const base = (Number(costoCompra) || 0) + (Number(costoFlete) || 0);
    const margen = Number(pctMargen) || 0;
    return Number((base * (1 + margen / 100)).toFixed(2));
  };

  const manejarSubidaFotoLigeraProducto = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 260;
        const scale =
          img.width > img.height
            ? img.width > maxDim
              ? maxDim / img.width
              : 1
            : img.height > maxDim
            ? maxDim / img.height
            : 1;
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const fotoComprimida = canvas.toDataURL('image/jpeg', 0.65);

        setFormProducto((prev) => ({
          ...prev,
          fotoUrl: fotoComprimida
        }));
        mostrarAlerta('📸 Foto optimizada en miniatura ligera (~15 KB) para no saturar memoria.');
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };

  const guardarProductoEnCatalogo = async (e) => {
    e.preventDefault();
    if (!formProducto.nombre.trim() || !formProducto.codigo.trim()) {
      alert('El Código y el Nombre del Equipo/Producto son obligatorios.');
      return;
    }

    const codigoLimpio = formProducto.codigo.trim().toUpperCase();
    const idDocSeguro = codigoLimpio.replace(/[^a-zA-Z0-9_-]/g, '_');

    const payload = {
      ...formProducto,
      id: idDocSeguro,
      codigo: codigoLimpio,
      nombre: formProducto.nombre.trim().toUpperCase(),
      marcaModelo: formProducto.marcaModelo.trim(),
      incluyeEspecificaciones: formProducto.incluyeEspecificaciones.trim().toUpperCase(),
      costoCompraUSD: Number(formProducto.costoCompraUSD) || 0,
      costoFleteUSD: Number(formProducto.costoFleteUSD) || 0,
      porcentajeMargen: Number(formProducto.porcentajeMargen) || 0,
      precioVentaUSD: Number(formProducto.precioVentaUSD) || 0,
      stockDisponible: Number(formProducto.stockDisponible) || 0,
      updatedAt: new Date().toISOString()
    };

    const nuevaLista = [
      payload,
      ...catalogoProductos.filter((p) => p.codigo !== codigoLimpio)
    ];

    setCatalogoProductos(nuevaLista);
    localStorage.setItem(STORAGE_KEYS.SALES_CATALOG, JSON.stringify(nuevaLista));
    setModalProductoAbierto(false);

    try {
      await setDoc(doc(db, 'salesCatalog', idDocSeguro), payload, { merge: true });
      await sincronizarProductoCatalogoPublico(payload);
    } catch {
      // Guardado local
    }

    mostrarAlerta(
      `✅ Equipo "${payload.codigo} — ${payload.nombre}" guardado y sincronizado en el Catálogo Web.`
    );
  };

  const descargarPlantillaSabanaExcel = () => {
    const filasPlantilla = catalogoProductos.map((p) => ({
      Codigo: p.codigo,
      Nombre_Equipo: p.nombre,
      Marca_Modelo: p.marcaModelo || '',
      Categoria: p.categoria || CATEGORIAS_PRODUCTOS[0],
      Incluye_Especificaciones: p.incluyeEspecificaciones || '',
      Unidad: p.unidad || 'UND',
      Garantia: p.garantia || '12 Meses',
      Tiempo_Entrega: p.tiempoEntrega || 'Entrega Inmediata',
      Stock_Disponible: Number(p.stockDisponible) || 0,
      Costo_Compra_USD: Number(p.costoCompraUSD) || 0,
      Costo_Flete_USD: Number(p.costoFleteUSD) || 0,
      Porcentaje_Ganancia: Number(p.porcentajeMargen) || 35,
      Precio_Venta_Preestablecido_USD: Number(p.precioVentaUSD) || 0,
      URL_Foto_Opcional: p.fotoUrl && !p.fotoUrl.startsWith('data:') ? p.fotoUrl : ''
    }));

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(filasPlantilla);
    XLSX.utils.book_append_sheet(wb, ws, 'Sabana_Equipos_IGC');
    XLSX.writeFile(
      wb,
      `SABANA_CATALOGO_VENTAS_IGC_INTEGRA_${new Date().toISOString().slice(0, 10)}.xlsx`
    );
  };

  const extractExcelCellValue = (val) => {
    if (val === null || val === undefined) return '';
    if (val instanceof Date) {
      return Number.isNaN(val.getTime()) ? '' : val.toISOString().slice(0, 10);
    }
    if (typeof val === 'object') {
      if (Array.isArray(val.richText)) {
        return val.richText.map((part) => part?.text ?? '').join('');
      }
      if ('formula' in val || 'sharedFormula' in val) {
        return extractExcelCellValue(val.result);
      }
      if ('text' in val && val.text !== undefined) {
        return typeof val.text === 'object'
          ? extractExcelCellValue(val.text)
          : String(val.text);
      }
      if ('error' in val) return '';
      return String(val);
    }
    return val;
  };

  const importarSabanaDesdeExcel = (e) => {
    const inputEl = e.target;
    const file = inputEl?.files?.[0];
    if (!file) return;

    const nombreArchivo = String(file.name || '').trim().toLowerCase();
    if (nombreArchivo.endsWith('.xls') && !nombreArchivo.endsWith('.xlsx')) {
      alert(
        'Por seguridad no se admite el formato antiguo .xls. Abre el archivo en Excel, guárdalo como .xlsx e inténtalo nuevamente.'
      );
      inputEl.value = '';
      return;
    }

    const MAX_EXCEL_SIZE_BYTES = 10 * 1024 * 1024;
    if (file.size > MAX_EXCEL_SIZE_BYTES) {
      alert('El archivo supera el tamaño máximo permitido de 10 MB.');
      inputEl.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => {
      alert('No se pudo leer el archivo seleccionado.');
      inputEl.value = '';
    };
    reader.onload = async (ev) => {
      try {
        const excelMod = await import('exceljs');
        const ExcelJS = excelMod.default || excelMod;
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.load(ev.target.result);

        const primeraHoja = workbook.worksheets[0];
        if (!primeraHoja || primeraHoja.rowCount < 2) {
          alert('El archivo Excel está vacío o no contiene filas válidas.');
          return;
        }

        const encabezados = {};
        primeraHoja.getRow(1).eachCell({ includeEmpty: false }, (cell, colNumber) => {
          const headerTxt = String(extractExcelCellValue(cell.value) ?? '').trim();
          if (headerTxt) {
            encabezados[colNumber] = headerTxt;
          }
        });

        const columnasIndices = Object.keys(encabezados).map(Number);
        const filasJSON = [];

        for (let rowIdx = 2; rowIdx <= primeraHoja.rowCount; rowIdx += 1) {
          const row = primeraHoja.getRow(rowIdx);
          if (!row || !row.hasValues) continue;
          const objFila = {};
          let tieneDatos = false;

          for (const colIdx of columnasIndices) {
            const rawVal = row.getCell(colIdx).value;
            if (rawVal === null || rawVal === undefined) continue;
            const valLimpio = extractExcelCellValue(rawVal);
            if (typeof valLimpio === 'string' && valLimpio.trim() === '') continue;
            objFila[encabezados[colIdx]] = valLimpio;
            tieneDatos = true;
          }

          if (tieneDatos) {
            filasJSON.push(objFila);
          }
        }

        if (filasJSON.length === 0) {
          alert('El archivo Excel está vacío o no contiene filas válidas.');
          return;
        }

        const nuevosImportados = filasJSON.map((fila, idx) => {
          const costo = Number(fila.Costo_Compra_USD ?? fila.Costo ?? 0);
          const flete = Number(fila.Costo_Flete_USD ?? fila.Flete ?? 0);
          const margen = Number(fila.Porcentaje_Ganancia ?? fila.Margen ?? 35);
          const precioDirectoExcel = Number(
            fila.Precio_Venta_Preestablecido_USD ?? fila.Precio_Venta ?? 0
          );

          const precioCalculado =
            precioDirectoExcel > 0
              ? precioDirectoExcel
              : Number(((costo + flete) * (1 + margen / 100)).toFixed(2));

          const cod = String(
            fila.Codigo || `EQ-XLS-${String(idx + 1).padStart(3, '0')}`
          )
            .trim()
            .toUpperCase();

          return {
            id: cod.replace(/[^a-zA-Z0-9_-]/g, '_'),
            codigo: cod,
            nombre: String(fila.Nombre_Equipo || fila.Nombre || 'EQUIPO IMPORTADO')
              .trim()
              .toUpperCase(),
            marcaModelo: String(fila.Marca_Modelo || fila.Marca || '').trim(),
            categoria: String(fila.Categoria || CATEGORIAS_PRODUCTOS[0]).trim(),
            incluyeEspecificaciones: String(
              fila.Incluye_Especificaciones || fila.Descripcion || ''
            )
              .trim()
              .toUpperCase(),
            unidad: String(fila.Unidad || 'UND').trim().toUpperCase(),
            garantia: String(fila.Garantia || '12 Meses').trim(),
            tiempoEntrega: String(fila.Tiempo_Entrega || 'Entrega Inmediata').trim(),
            stockDisponible: Number(fila.Stock_Disponible ?? fila.Stock ?? 1),
            costoCompraUSD: costo,
            costoFleteUSD: flete,
            porcentajeMargen: margen,
            precioVentaUSD: precioCalculado,
            fotoUrl: String(fila.URL_Foto_Opcional || '').trim(),
            updatedAt: new Date().toISOString()
          };
        });

        const mapa = new Map();
        catalogoProductos.forEach((p) => mapa.set(p.codigo, p));
        nuevosImportados.forEach((n) => mapa.set(n.codigo, n));

        const fusionados = Array.from(mapa.values());
        setCatalogoProductos(fusionados);
        localStorage.setItem(STORAGE_KEYS.SALES_CATALOG, JSON.stringify(fusionados));

        nuevosImportados.forEach((item) => {
          setDoc(doc(db, 'salesCatalog', item.id), item, { merge: true }).catch(() => {});
          sincronizarProductoCatalogoPublico(item);
        });

        mostrarAlerta(
          `📊 ¡Sábana Excel importada y sincronizada en la nube! (${nuevosImportados.length} equipos actualizados para PC y Móvil).`
        );
      } catch (err) {
        console.error('Error importando sábana Excel:', err);
        alert('Error al leer el archivo Excel. Verifica que sea un archivo .xlsx válido.');
      } finally {
        inputEl.value = '';
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const productosFiltrados = catalogoProductos.filter((p) => {
    if (filtroCategoria !== 'TODAS' && p.categoria !== filtroCategoria) return false;
    if (busquedaProducto.trim() !== '') {
      const txt = `${p.codigo} ${p.nombre} ${p.marcaModelo || ''} ${
        p.incluyeEspecificaciones || ''
      }`.toLowerCase();
      return txt.includes(busquedaProducto.toLowerCase());
    }
    return true;
  });

  const urlCatalogoPublicoCompartible = `${window.location.origin}/?catalogo=publico`;

  const copiarLinkCatalogoPublico = () => {
    navigator.clipboard.writeText(urlCatalogoPublicoCompartible);
    mostrarAlerta(
      `🔗 Link del Catálogo Digital copiado: ${urlCatalogoPublicoCompartible}`
    );
  };

  const totalUnidadesCarritoPublico = carritoClientePublico.reduce(
    (acc, it) => acc + Number(it.cantidad),
    0
  );

  const montoTotalCarritoPublicoUSD = carritoClientePublico.reduce(
    (acc, it) => acc + Number(it.cantidad) * Number(it.precioUnitarioOfertaUSD),
    0
  );

  const firmaCEOImagen = localStorage.getItem('igc_firma_ceo_base64') || '';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* ========================================================================
          ESTILOS RESPONSIVOS (PC + MÓVIL) Y MOTOR DE IMPRESIÓN PDF LIMPIO
         ======================================================================== */}
      <style>{`
        .sales-cotizador-layout {
          display: grid;
          grid-template-columns: minmax(420px, 1.15fr) minmax(380px, 1fr);
          gap: 18px;
          align-items: start;
        }
        .public-catalog-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(270px, 1fr));
          gap: 16px;
        }
        .category-pills-bar {
          display: flex;
          gap: 8px;
          overflow-x: auto;
          padding-bottom: 6px;
          scrollbar-width: thin;
        }
        @media (max-width: 900px) {
          .sales-cotizador-layout {
            grid-template-columns: 1fr !important;
          }
          .public-catalog-grid {
            grid-template-columns: 1fr !important;
          }
        }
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
          .no-print {
            display: none !important;
          }
          .only-print-sales {
            display: block !important;
            width: 100% !important;
            padding: 12mm 14mm !important;
            box-sizing: border-box !important;
            background: #ffffff !important;
            font-family: Calibri, 'Segoe UI', Arial, sans-serif !important;
            color: #000000 !important;
          }
        }
        .only-print-sales {
          display: none;
        }
      `}</style>

      {/* ========================================================================
          PLANTILLA OFICIAL DE IMPRESIÓN PDF DE PROPUESTA IGC INTEGRA (IDÉNTICA A EXCEL)
         ======================================================================== */}
      {cotizacionActivaParaImprimir && (
        <div className="only-print-sales">
          {/* 1. CABECERA SUPERIOR: LOGO + PROPUESTA + CAJA REDONDEADA DERECHA */}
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
              <div
                style={{
                  fontSize: '12px',
                  fontWeight: '600',
                  color: '#000000',
                  marginTop: '4px',
                  paddingLeft: '2px'
                }}
              >
                Rif: J-507899632
              </div>
            </div>

            <div
              style={{
                fontSize: '22px',
                fontWeight: '900',
                letterSpacing: '0.6px',
                color: '#000000',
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
                minWidth: '230px',
                fontSize: '12px',
                lineHeight: '1.45',
                color: '#000000'
              }}
            >
              <div style={{ fontWeight: '800', textDecoration: 'underline' }}>
                Fecha: {formatearFechaDDMMYYYY(cotizacionActivaParaImprimir.fechaEmision)}
              </div>
              <div style={{ fontWeight: '800' }}>
                At´n: {cotizacionActivaParaImprimir.atencionA || 'Gerencia de Compras'}
              </div>
              <div style={{ fontWeight: '500', color: '#1e293b' }}>
                {cotizacionActivaParaImprimir.cargoAtencion || 'Mantenimiento Técnico'}
              </div>
              <div style={{ fontWeight: '800', marginTop: '4px' }}>
                Oferta N°: {cotizacionActivaParaImprimir.codigoOferta}
              </div>
            </div>
          </div>

          {/* 2. CAJA AZUL REDONDEADA DE DATOS DEL CLIENTE CON TELÉFONOS Y E-MAIL SUBRAYADOS */}
          <div
            style={{
              border: '1.5px solid #5b9bd5',
              borderRadius: '18px',
              padding: '12px 18px',
              width: '76%',
              marginBottom: '12px',
              fontSize: '12.5px',
              lineHeight: '1.42',
              color: '#000000'
            }}
          >
            <div style={{ fontWeight: '800' }}>Señores:</div>
            <div style={{ fontWeight: '900', textTransform: 'uppercase', fontSize: '13.5px' }}>
              {cotizacionActivaParaImprimir.clienteNombre}
            </div>
            <div>Rif: {cotizacionActivaParaImprimir.clienteRif}</div>
            <div>{cotizacionActivaParaImprimir.direccionFiscal}</div>
            <div style={{ marginTop: '5px', textDecoration: 'underline' }}>
              <strong>Telefonos:</strong> {cotizacionActivaParaImprimir.telefonoCliente}
            </div>
            <div style={{ marginTop: '2px', textDecoration: 'underline' }}>
              <strong>E-mail:</strong>{' '}
              {cotizacionActivaParaImprimir.emailCliente || 'serviciosgenerales@clinica.com'}
            </div>
          </div>

          {/* 3. SALUDO FORMAL DE APERTURA */}
          <div style={{ fontSize: '12.5px', marginBottom: '10px', color: '#000000' }}>
            <div style={{ marginBottom: '2px' }}>Estimados Señores,</div>
            <div>
              Nos complace presentarles nuestra oferta (
              <strong>
                {cotizacionActivaParaImprimir.tituloGeneralOferta ||
                  'Suministro de Equipamiento e Insumos Hospitalarios'}
              </strong>
              ):
            </div>
          </div>

          {/* 4. TABLA DE PARTIDAS + 3 FRANJAS AZULES (SUB-TOTAL "a", 16% IVA, TOTAL GENERAL) */}
          <table
            style={{
              width: '100%',
              tableLayout: 'fixed',
              borderCollapse: 'collapse',
              fontSize: '11.5px',
              marginBottom: '14px'
            }}
          >
            <thead>
              <tr
                style={{
                  backgroundColor: '#dce6f1',
                  borderTop: '1.5px solid #8ea9db',
                  borderBottom: '1.5px solid #8ea9db',
                  color: '#000000'
                }}
              >
                <th style={{ ...thOfficialPrint, width: '6%' }}>N°</th>
                <th style={{ ...thOfficialPrint, width: '14%' }}>Cod.</th>
                <th style={{ ...thOfficialPrint, width: '8%' }}>Cant.</th>
                <th style={{ ...thOfficialPrint, width: '44%' }}>Descripcion</th>
                <th style={{ ...thOfficialPrint, width: '14%' }}>P.Unitario US$</th>
                <th style={{ ...thOfficialPrint, width: '14%' }}>Total US$</th>
              </tr>
            </thead>
            <tbody>
              <tr style={{ backgroundColor: '#d9d9d9' }}>
                <td colSpan={3} />
                <td
                  style={{
                    padding: '6px 8px',
                    fontWeight: '800',
                    fontSize: '11.5px',
                    textTransform: 'uppercase'
                  }}
                >
                  {cotizacionActivaParaImprimir.tituloGeneralOferta ||
                    'SUMINISTRO DE EQUIPAMIENTO HOSPITALARIO E INDUSTRIAL'}
                </td>
                <td colSpan={2} />
              </tr>

              {(cotizacionActivaParaImprimir.items || []).map((it, idx) => {
                const totalLinea =
                  (Number(it.cantidad) || 0) * (Number(it.precioUnitarioOfertaUSD) || 0);
                return (
                  <tr key={it.id || idx}>
                    <td style={{ ...tdOfficialBox, textAlign: 'center', fontWeight: '600' }}>
                      {idx + 1}
                    </td>
                    <td style={{ ...tdOfficialBox, textAlign: 'center', fontWeight: '700' }}>
                      {it.codigo}
                    </td>
                    <td style={{ ...tdOfficialBox, textAlign: 'center', fontWeight: '700' }}>
                      {it.cantidad}
                    </td>
                    <td style={{ ...tdOfficialBox, padding: '8px 10px' }}>
                      <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                        {cotizacionActivaParaImprimir.incluirFotosEnPDF && it.fotoUrl && (
                          <img
                            src={it.fotoUrl}
                            alt={it.nombre}
                            style={{
                              width: '54px',
                              height: '54px',
                              objectFit: 'contain',
                              border: '1px solid #cbd5e1',
                              borderRadius: '4px',
                              flexShrink: 0
                            }}
                          />
                        )}
                        <div>
                          <div style={{ fontWeight: '800', textTransform: 'uppercase' }}>
                            {it.nombre}
                          </div>
                          {it.marcaModelo && (
                            <div style={{ fontSize: '11px', fontWeight: '700' }}>
                              MARCA / MODELO: {it.marcaModelo.toUpperCase()}
                            </div>
                          )}
                          {it.incluyeEspecificaciones && (
                            <div style={{ marginTop: '2px', lineHeight: '1.35' }}>
                              <strong>INCLUYE:</strong> {it.incluyeEspecificaciones}
                            </div>
                          )}
                          <div style={{ marginTop: '3px', fontSize: '10.5px', fontWeight: '700' }}>
                            GARANTÍA: {it.garantia || '12 Meses'} | ENTREGA:{' '}
                            {it.tiempoEntrega || 'Inmediata'}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td style={tdOfficialBox}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>$</span>
                        <span>{formatoMonedaPropuesta(it.precioUnitarioOfertaUSD)}</span>
                      </div>
                    </td>
                    <td style={tdOfficialBox}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontWeight: '700'
                        }}
                      >
                        <span>$</span>
                        <span>{formatoMonedaPropuesta(totalLinea)}</span>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {/* FRANJAS AZULES DE SUB-TOTAL "a", 16% IVA Y TOTAL GENERAL DE LA OFERTA */}
              <tr style={{ backgroundColor: '#dce6f1' }}>
                <td
                  colSpan={5}
                  style={{
                    textAlign: 'right',
                    padding: '5px 12px',
                    fontWeight: '600',
                    border: '1px solid #8ea9db'
                  }}
                >
                  Sub-Total "a":
                </td>
                <td
                  style={{
                    textAlign: 'right',
                    padding: '5px 12px',
                    fontWeight: '700',
                    border: '1px solid #8ea9db'
                  }}
                >
                  ${formatoMonedaPropuesta(cotizacionActivaParaImprimir.subtotalUSD)}
                </td>
              </tr>

              {cotizacionActivaParaImprimir.aplicaIVA ? (
                <tr style={{ backgroundColor: '#dce6f1' }}>
                  <td
                    colSpan={5}
                    style={{
                      textAlign: 'right',
                      padding: '5px 12px',
                      fontWeight: '600',
                      border: '1px solid #8ea9db'
                    }}
                  >
                    16% IVA
                  </td>
                  <td
                    style={{
                      textAlign: 'right',
                      padding: '5px 12px',
                      fontWeight: '700',
                      border: '1px solid #8ea9db'
                    }}
                  >
                    ${formatoMonedaPropuesta(cotizacionActivaParaImprimir.ivaUSD)}
                  </td>
                </tr>
              ) : (
                <tr style={{ backgroundColor: '#dce6f1' }}>
                  <td
                    colSpan={5}
                    style={{
                      textAlign: 'right',
                      padding: '5px 12px',
                      fontWeight: '700',
                      color: '#334155',
                      border: '1px solid #8ea9db'
                    }}
                  >
                    IVA (Precios ofertados NO incluyen IVA):
                  </td>
                  <td
                    style={{
                      textAlign: 'right',
                      padding: '5px 12px',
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
                    textAlign: 'right',
                    padding: '6px 12px',
                    fontWeight: '900',
                    textDecoration: 'underline',
                    border: '1px solid #8ea9db'
                  }}
                >
                  Total General de la Oferta
                </td>
                <td
                  style={{
                    textAlign: 'right',
                    padding: '6px 12px',
                    fontWeight: '900',
                    textDecoration: 'underline',
                    border: '1px solid #8ea9db'
                  }}
                >
                  ${formatoMonedaPropuesta(cotizacionActivaParaImprimir.totalUSD)}
                </td>
              </tr>
            </tbody>
          </table>

          {/* 5. CUADRO DE COLETILLAS COMERCIALES OFICIALES (IDÉNTICO AL EXCEL) */}
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontSize: '12px',
              marginBottom: '26px',
              border: '1px solid #cbd5e1'
            }}
          >
            <tbody>
              <tr>
                <td colSpan={2} style={tdColetillaPrint}>
                  Los precios ofertados son:{' '}
                  <strong>
                    {cotizacionActivaParaImprimir.monedaOferta || 'Dolares, Tasa BCV.'}
                  </strong>{' '}
                  {cotizacionActivaParaImprimir.aplicaIVA
                    ? '(Incluye 16% IVA)'
                    : '(Los precios NO incluyen IVA)'}
                </td>
              </tr>
              <tr>
                <td colSpan={2} style={tdColetillaPrint}>
                  Colocar la Orden de Compra a nombre de:{' '}
                  <strong>
                    {cotizacionActivaParaImprimir.ordenCompraANombreDe || 'IGC INTEGRA, C.A'}
                  </strong>
                </td>
              </tr>
              <tr>
                <td colSpan={2} style={tdColetillaPrint}>
                  Validez de la oferta:{' '}
                  <strong>{cotizacionActivaParaImprimir.validezDias || '5 Dias.'}</strong>
                </td>
              </tr>
              <tr>
                <td style={{ ...tdColetillaPrint, width: '45%' }}>
                  Procura:{' '}
                  <strong>{cotizacionActivaParaImprimir.tiempoProcura || 'Inmediata'}</strong>
                </td>
                <td style={tdColetillaPrint}>
                  Tiempo Ejecucion y puesta en marcha:{' '}
                  <strong>{cotizacionActivaParaImprimir.tiempoEjecucion || '2 dias'}</strong>
                </td>
              </tr>
              <tr>
                <td colSpan={2} style={tdColetillaPrint}>
                  Garantía Comercial:{' '}
                  <strong>
                    {cotizacionActivaParaImprimir.garantiaGeneral ||
                      '12 Meses contra defectos de fábrica'}
                  </strong>
                </td>
              </tr>
              <tr>
                <td colSpan={2} style={tdColetillaPrint}>
                  Condiciones de Pago:{' '}
                  <strong>{cotizacionActivaParaImprimir.condicionPago}</strong>
                </td>
              </tr>
            </tbody>
          </table>

          {/* 6. FIRMA DE PRESIDENCIA / CEO */}
          <div style={{ marginTop: '28px', display: 'flex', justifyContent: 'center' }}>
            <div style={{ textAlign: 'center', width: '285px' }}>
              {firmaCEOImagen ? (
                <img
                  src={firmaCEOImagen}
                  alt="Firma CEO"
                  style={{
                    maxHeight: '58px',
                    maxWidth: '210px',
                    objectFit: 'contain',
                    margin: '0 auto -4px auto',
                    display: 'block'
                  }}
                />
              ) : (
                <svg
                  width="185"
                  height="50"
                  viewBox="0 0 220 60"
                  style={{ margin: '0 auto -6px auto', display: 'block' }}
                >
                  <path
                    d="M18,45 C35,12 52,52 68,20 C78,5 85,48 102,26 C118,8 128,42 148,18 C165,4 175,38 205,22"
                    fill="none"
                    stroke="#0f172a"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                  <path
                    d="M32,49 L195,38"
                    fill="none"
                    stroke="#0284c7"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                </svg>
              )}
              <div
                style={{
                  borderTop: '1.5px solid #000000',
                  paddingTop: '5px',
                  fontWeight: '900',
                  fontSize: '12.5px'
                }}
              >
                Ing. Deivy Meléndez
              </div>
              <div style={{ fontSize: '11.5px', fontWeight: '700' }}>
                Presidente / CEO — IGC INTEGRA, C.A.
              </div>
              <div style={{ fontSize: '11px', color: '#334155' }}>
                Rif: J-507899632 • deivy.melendez@igcintegra.com
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================
          CABECERA PRINCIPAL DEL MÓDULO 12 (OCULTA CUANDO EL CLIENTE ABRE EL LINK PÚBLICO)
         ======================================================================== */}
      {!modoVistaPublicaInicial && (
        <div
          className="no-print"
          style={{
            background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
            borderRadius: '16px',
            padding: '18px 22px',
            color: '#ffffff',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '14px',
            boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.3)'
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
              <span
                style={{
                  backgroundColor: '#10b981',
                  color: '#ffffff',
                  padding: '4px 10px',
                  borderRadius: '999px',
                  fontSize: '11px',
                  fontWeight: '900'
                }}
              >
                MÓDULO 12 • VENTAS DE EQUIPOS, CATÁLOGO WEB Y PROPUESTAS OFICIALES
              </span>
            </div>
            <h1 style={{ margin: 0, fontSize: '19px', fontWeight: '800' }}>
              Cotizador Rápido B2B, Sábana Excel en la Nube y Extracción Contable
            </h1>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <div
              style={{
                display: 'flex',
                backgroundColor: 'rgba(255,255,255,0.12)',
                padding: '4px',
                borderRadius: '10px',
                gap: '4px',
                flexWrap: 'wrap'
              }}
            >
              <button
                onClick={() => setPestanaActiva('COTIZADOR_RAPIDO')}
                style={btnTabStyle(pestanaActiva === 'COTIZADOR_RAPIDO')}
              >
                <ShoppingBag size={14} /> 1. Cotizador ({carritoItems.length})
              </button>

              <button
                onClick={() => setPestanaActiva('BASE_DATOS_EQUIPOS')}
                style={btnTabStyle(pestanaActiva === 'BASE_DATOS_EQUIPOS')}
              >
                <PackagePlus size={14} /> 2. Sábana y Costos ({catalogoProductos.length})
              </button>

              <button
                onClick={() => setPestanaActiva('CATALOGO_PUBLICO')}
                style={btnTabStyle(pestanaActiva === 'CATALOGO_PUBLICO')}
              >
                <Share2 size={14} /> 3. Catálogo Web Cliente
              </button>

              <button
                onClick={() => setPestanaActiva('HISTORIAL_COTIZACIONES')}
                style={btnTabStyle(pestanaActiva === 'HISTORIAL_COTIZACIONES')}
              >
                <Layers size={14} /> 4. Ofertas y Contadora ({cotizacionesEmitidas.length})
              </button>
            </div>

            <button
              onClick={copiarLinkCatalogoPublico}
              style={{
                padding: '9px 14px',
                backgroundColor: '#f59e0b',
                color: '#0f172a',
                border: 'none',
                borderRadius: '10px',
                fontSize: '12px',
                fontWeight: '900',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <Copy size={14} /> Copiar Link Catálogo
            </button>
          </div>
        </div>
      )}

      {notificacion && (
        <div
          className="no-print"
          style={{
            backgroundColor: '#ecfdf5',
            border: '1px solid #10b981',
            color: '#065f46',
            padding: '11px 16px',
            borderRadius: '10px',
            fontSize: '13px',
            fontWeight: '700',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          <CheckCircle2 size={18} />
          {notificacion}
        </div>
      )}

      {/* ========================================================================
          PESTAÑA 1: COTIZADOR RÁPIDO DE EQUIPOS Y PRECIOS DIRECTOS DE ÚLTIMA HORA
         ======================================================================== */}
      {pestanaActiva === 'COTIZADOR_RAPIDO' && (
        <div className="sales-cotizador-layout no-print">
          {/* COLUMNA IZQUIERDA: SELECCIÓN DE EQUIPOS PREESTABLECIDOS */}
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              border: '1px solid #cbd5e1',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px'
            }}
          >
            <div style={{ fontWeight: '900', fontSize: '14.5px', color: '#0f172a' }}>
              1. Selecciona los Equipos y Productos Preestablecidos
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <div style={{ position: 'relative', flex: '1 1 200px' }}>
                <Search
                  size={15}
                  style={{
                    position: 'absolute',
                    left: '10px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: '#64748b'
                  }}
                />
                <input
                  type="text"
                  placeholder="Buscar equipo por código, nombre o marca..."
                  value={busquedaProducto}
                  onChange={(e) => setBusquedaProducto(e.target.value)}
                  style={{ ...inputStyle, paddingLeft: '32px' }}
                />
              </div>

              <select
                value={filtroCategoria}
                onChange={(e) => setFiltroCategoria(e.target.value)}
                style={{ ...inputStyle, width: 'auto', fontWeight: '700' }}
              >
                <option value="TODAS">Todas las Categorías ({catalogoProductos.length})</option>
                {CATEGORIAS_PRODUCTOS.map((c, i) => (
                  <option key={i} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div
              style={{
                maxHeight: '540px',
                overflowY: 'auto',
                display: 'grid',
                gap: '10px',
                paddingRight: '4px'
              }}
            >
              {productosFiltrados.map((prod) => (
                <div
                  key={prod.id || prod.codigo}
                  style={{
                    border: '1px solid #cbd5e1',
                    borderRadius: '12px',
                    padding: '12px 14px',
                    backgroundColor: '#f8fafc',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '12px',
                    flexWrap: 'wrap'
                  }}
                >
                  <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flex: '1 1 220px' }}>
                    {prod.fotoUrl && (
                      <img
                        src={prod.fotoUrl}
                        alt={prod.nombre}
                        style={{
                          width: '50px',
                          height: '50px',
                          objectFit: 'contain',
                          backgroundColor: '#ffffff',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          flexShrink: 0
                        }}
                      />
                    )}
                    <div>
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <span
                          style={{
                            fontFamily: 'monospace',
                            fontWeight: '900',
                            color: '#0369a1',
                            fontSize: '12px'
                          }}
                        >
                          {prod.codigo}
                        </span>
                        <span style={{ fontSize: '11px', color: '#64748b', fontWeight: '700' }}>
                          {prod.marcaModelo}
                        </span>
                      </div>
                      <div style={{ fontWeight: '800', fontSize: '12.5px', color: '#0f172a' }}>
                        {prod.nombre}
                      </div>
                      <div style={{ fontSize: '10.5px', color: '#0f766e', fontWeight: '700' }}>
                        📦 {prod.tiempoEntrega} • Garantía: {prod.garantia}
                      </div>
                    </div>
                  </div>

                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div style={{ fontWeight: '900', fontSize: '14px', color: '#059669' }}>
                      ${formatoMonedaPropuesta(prod.precioVentaUSD)} US$
                    </div>
                    <div style={{ fontSize: '10px', color: '#64748b', marginBottom: '6px' }}>
                      Costo Base: $
                      {formatoMonedaPropuesta(
                        Number(prod.costoCompraUSD) + Number(prod.costoFleteUSD || 0)
                      )}{' '}
                      (+{prod.porcentajeMargen}%)
                    </div>
                    <button
                      type="button"
                      onClick={() => agregarProductoACotizacion(prod)}
                      style={{
                        padding: '6px 12px',
                        backgroundColor: '#0284c7',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: '8px',
                        fontWeight: '900',
                        fontSize: '11.5px',
                        cursor: 'pointer'
                      }}
                    >
                      + Seleccionar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* COLUMNA DERECHA: COTIZACIÓN ACTIVA + EDICIÓN DE PRECIOS DE ÚLTIMA HORA */}
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              border: '2px solid #0284c7',
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              boxShadow: '0 8px 25px rgba(2, 132, 199, 0.1)'
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                borderBottom: '1px solid #e2e8f0',
                paddingBottom: '10px',
                flexWrap: 'wrap',
                gap: '8px'
              }}
            >
              <div>
                <div style={{ fontSize: '11px', fontWeight: '900', color: '#0284c7' }}>
                  ARMADOR DE PROPUESTA DE VENTA
                </div>
                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '900' }}>
                  2. Equipos Seleccionados y Ajuste de Precios en Vivo
                </h3>
              </div>

              <button
                type="button"
                onClick={restaurarPreciosDeCatalogoEnCarrito}
                style={{
                  padding: '6px 10px',
                  backgroundColor: '#f1f5f9',
                  border: '1px solid #cbd5e1',
                  borderRadius: '6px',
                  fontSize: '11px',
                  fontWeight: '800',
                  cursor: 'pointer'
                }}
              >
                Restaurar Precios Catálogo
              </button>
            </div>

            <div
              style={{
                backgroundColor: hayItemBajoCosto ? '#fef2f2' : '#f0fdf4',
                border: `1.5px solid ${hayItemBajoCosto ? '#ef4444' : '#86efac'}`,
                borderRadius: '10px',
                padding: '10px 14px',
                fontSize: '11.5px'
              }}
            >
              <div
                style={{
                  fontWeight: '900',
                  color: hayItemBajoCosto ? '#991b1b' : '#065f46',
                  display: 'flex',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap'
                }}
              >
                <span>🔒 ESCUDO PRIVADO DE RENTABILIDAD (SOLO INTERNO):</span>
                <span>Margen Real: {margenRealPorcentaje}%</span>
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  marginTop: '4px',
                  color: '#1e293b',
                  flexWrap: 'wrap'
                }}
              >
                <span>
                  Costo Compra + Flete:{' '}
                  <strong>${formatoMonedaPropuesta(costoTotalRealCarritoUSD)}</strong>
                </span>
                <span style={{ color: '#059669', fontWeight: '900' }}>
                  Tu Ganancia Neta: +${formatoMonedaPropuesta(gananciaNetaRealUSD)} US$
                </span>
              </div>
              {hayItemBajoCosto && (
                <div style={{ color: '#dc2626', fontWeight: '800', marginTop: '4px' }}>
                  ⚠️ Atención: Colocaste un precio directo inferior a tu costo de compra.
                </div>
              )}
            </div>

            <div style={{ display: 'grid', gap: '10px', maxHeight: '320px', overflowY: 'auto' }}>
              {carritoItems.map((it, idx) => (
                <div
                  key={it.id || idx}
                  style={{
                    border: '1px solid #cbd5e1',
                    borderRadius: '10px',
                    padding: '10px 12px',
                    backgroundColor: '#f8fafc'
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: '8px',
                      marginBottom: '8px'
                    }}
                  >
                    <div>
                      <span
                        style={{
                          fontFamily: 'monospace',
                          fontWeight: '900',
                          color: '#0369a1',
                          fontSize: '11.5px'
                        }}
                      >
                        {it.codigo}
                      </span>{' '}
                      — <strong style={{ fontSize: '12px' }}>{it.nombre}</strong>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setCarritoItems((prev) => prev.filter((_, i) => i !== idx))
                      }
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: '#dc2626',
                        cursor: 'pointer'
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '0.8fr 1.3fr 1.2fr',
                      gap: '8px',
                      alignItems: 'end'
                    }}
                  >
                    <div>
                      <label style={labelMiniStyle}>Cantidad</label>
                      <input
                        type="number"
                        min="1"
                        value={it.cantidad}
                        onChange={(e) => cambiarCantidadItemCarrito(idx, e.target.value)}
                        style={{ ...inputStyle, fontWeight: '800' }}
                      />
                    </div>

                    <div>
                      <label style={{ ...labelMiniStyle, color: '#0369a1' }}>
                        Precio Directo Oferta (US$) *
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={it.precioUnitarioOfertaUSD}
                        onChange={(e) =>
                          cambiarPrecioDirectoUltimaHora(idx, e.target.value)
                        }
                        style={{
                          ...inputStyle,
                          fontWeight: '900',
                          borderColor: '#0284c7',
                          backgroundColor: '#eff6ff'
                        }}
                      />
                    </div>

                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '10px', color: '#64748b' }}>Total Partida:</div>
                      <div style={{ fontWeight: '900', fontSize: '13.5px', color: '#0f172a' }}>
                        $
                        {formatoMonedaPropuesta(
                          (Number(it.cantidad) || 0) *
                            (Number(it.precioUnitarioOfertaUSD) || 0)
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div
              style={{
                borderTop: '1px solid #cbd5e1',
                paddingTop: '12px',
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '10px',
                alignItems: 'center'
              }}
            >
              <div>
                <label style={labelMiniStyle}>Descuento Especial Global (US$)</label>
                <input
                  type="number"
                  step="1"
                  min="0"
                  value={descuentoEspecialGlobalUSD}
                  onChange={(e) => setDescuentoEspecialGlobalUSD(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div
                style={{
                  backgroundColor: '#0f172a',
                  color: '#ffffff',
                  borderRadius: '10px',
                  padding: '8px 12px',
                  textAlign: 'right'
                }}
              >
                <div style={{ fontSize: '10.5px', color: '#cbd5e1' }}>
                  Sub-Total "a": ${formatoMonedaPropuesta(subtotalNetoOfertaUSD)} |{' '}
                  {aplicaIVACotizacion
                    ? `16% IVA: $${formatoMonedaPropuesta(ivaOfertaUSD)}`
                    : 'Sin IVA'}
                </div>
                <div style={{ fontSize: '18px', fontWeight: '900', color: '#38bdf8' }}>
                  Total: ${formatoMonedaPropuesta(totalGeneralOfertaUSD)} US$
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', fontSize: '12px' }}>
              <label style={{ fontWeight: '800', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={aplicaIVACotizacion}
                  onChange={(e) => setAplicaIVACotizacion(e.target.checked)}
                />{' '}
                Sumar 16% IVA (Sub-Total "a" + 16% IVA)
              </label>

              <label style={{ fontWeight: '800', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={incluirFotosEnPDF}
                  onChange={(e) => setIncluirFotosEnPDF(e.target.checked)}
                />{' '}
                Mostrar fotos en el PDF
              </label>
            </div>

            <button
              type="button"
              onClick={abrirPasoPrevioDatosCliente}
              style={{
                width: '100%',
                padding: '14px',
                backgroundColor: '#059669',
                color: '#ffffff',
                border: 'none',
                borderRadius: '12px',
                fontSize: '14px',
                fontWeight: '900',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                boxShadow: '0 6px 16px rgba(5, 150, 105, 0.35)'
              }}
            >
              <Printer size={18} /> Personalizar Datos del Cliente y Generar Propuesta
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================
          PESTAÑA 2: BASE DE DATOS DE EQUIPOS, SÁBANA EXCEL (.XLSX) Y COSTO + % MARGEN
         ======================================================================== */}
      {pestanaActiva === 'BASE_DATOS_EQUIPOS' && (
        <div className="no-print" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '14px',
              border: '1px solid #cbd5e1',
              padding: '16px',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px'
            }}
          >
            <div>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '900', color: '#0f172a' }}>
                Inventario Maestro de Equipos y Productos para la Venta (Sincronizado en Cloud Firestore)
              </h3>
              <span style={{ fontSize: '12px', color: '#64748b' }}>
                Sube tu sábana organizada en Excel (.xlsx) y se actualizará automáticamente en PC, App Móvil y Link Público
              </span>
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => {
                  setModoEdicionProducto(false);
                  setFormProducto({
                    id: '',
                    codigo: `EQ-IGC-${String(catalogoProductos.length + 1).padStart(3, '0')}`,
                    nombre: '',
                    marcaModelo: '',
                    categoria: CATEGORIAS_PRODUCTOS[0],
                    incluyeEspecificaciones: '',
                    unidad: 'UND',
                    garantia: '12 Meses de Garantía Certificada',
                    tiempoEntrega: 'Entrega Inmediata (En Stock)',
                    stockDisponible: 5,
                    costoCompraUSD: 100,
                    costoFleteUSD: 0,
                    porcentajeMargen: 35,
                    precioVentaUSD: 135,
                    fotoUrl: ''
                  });
                  setModalProductoAbierto(true);
                }}
                style={{
                  padding: '9px 15px',
                  backgroundColor: '#0284c7',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontWeight: '900',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <Plus size={15} /> + Crear Nuevo Equipo / Producto
              </button>

              <label
                style={{
                  padding: '9px 14px',
                  backgroundColor: '#059669',
                  color: '#ffffff',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontWeight: '900',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <Upload size={15} /> Subir Sábana Excel (.xlsx)
                <input
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={importarSabanaDesdeExcel}
                  style={{ display: 'none' }}
                />
              </label>

              <button
                type="button"
                onClick={descargarPlantillaSabanaExcel}
                style={{
                  padding: '9px 14px',
                  backgroundColor: '#0f172a',
                  color: '#38bdf8',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontWeight: '800',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <Download size={15} /> Descargar Sábana / Plantilla (.xlsx)
              </button>
            </div>
          </div>

          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '14px',
              border: '1px solid #cbd5e1',
              overflow: 'hidden'
            }}
          >
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f1f5f9', textAlign: 'left' }}>
                    <th style={thStyle}>Foto / Código</th>
                    <th style={thStyle}>Equipo / Marca / Especificaciones</th>
                    <th style={thStyle}>Costo Compra + Flete</th>
                    <th style={thStyle}>% Margen Ganancia</th>
                    <th style={thStyle}>Precio Venta Preestablecido</th>
                    <th style={thStyle}>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {catalogoProductos.map((p) => {
                    const costoTotal =
                      (Number(p.costoCompraUSD) || 0) + (Number(p.costoFleteUSD) || 0);
                    return (
                      <tr key={p.id || p.codigo} style={{ borderBottom: '1px solid #e2e8f0' }}>
                        <td style={tdStyle}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            {p.fotoUrl ? (
                              <img
                                src={p.fotoUrl}
                                alt={p.codigo}
                                style={{
                                  width: '38px',
                                  height: '38px',
                                  objectFit: 'contain',
                                  borderRadius: '6px',
                                  border: '1px solid #cbd5e1'
                                }}
                              />
                            ) : (
                              <div
                                style={{
                                  width: '38px',
                                  height: '38px',
                                  borderRadius: '6px',
                                  backgroundColor: '#f1f5f9',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  fontSize: '9px',
                                  color: '#64748b',
                                  fontWeight: '700'
                                }}
                              >
                                S/Foto
                              </div>
                            )}
                            <span
                              style={{
                                fontFamily: 'monospace',
                                fontWeight: '900',
                                color: '#0369a1'
                              }}
                            >
                              {p.codigo}
                            </span>
                          </div>
                        </td>

                        <td style={tdStyle}>
                          <div style={{ fontWeight: '800', color: '#0f172a' }}>{p.nombre}</div>
                          <div style={{ fontSize: '11px', color: '#0284c7', fontWeight: '700' }}>
                            {p.marcaModelo} • {p.categoria}
                          </div>
                          <div style={{ fontSize: '10.5px', color: '#64748b' }}>
                            {p.incluyeEspecificaciones}
                          </div>
                        </td>

                        <td style={tdStyle}>
                          <div style={{ fontWeight: '800', color: '#334155' }}>
                            Compra: ${formatoMonedaPropuesta(p.costoCompraUSD)}
                          </div>
                          {Number(p.costoFleteUSD) > 0 && (
                            <div style={{ fontSize: '10.5px', color: '#64748b' }}>
                              + Flete: ${formatoMonedaPropuesta(p.costoFleteUSD)}
                            </div>
                          )}
                        </td>

                        <td style={tdStyle}>
                          <span
                            style={{
                              padding: '4px 8px',
                              borderRadius: '6px',
                              backgroundColor: '#dcfce7',
                              color: '#166534',
                              fontWeight: '900',
                              fontSize: '11.5px'
                            }}
                          >
                            +{p.porcentajeMargen}% Utilidad
                          </span>
                          <div style={{ fontSize: '10.5px', color: '#059669', marginTop: '2px' }}>
                            Ganancia: +$
                            {formatoMonedaPropuesta(Number(p.precioVentaUSD) - costoTotal)}
                          </div>
                        </td>

                        <td
                          style={{
                            ...tdStyle,
                            fontWeight: '900',
                            fontSize: '14px',
                            color: '#0f172a'
                          }}
                        >
                          ${formatoMonedaPropuesta(p.precioVentaUSD)} US$
                        </td>

                        <td style={tdStyle}>
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <button
                              type="button"
                              onClick={() => agregarProductoACotizacion(p)}
                              style={btnActionSmall('#0284c7', '#ffffff')}
                            >
                              + Cotizar
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setModoEdicionProducto(true);
                                setFormProducto(p);
                                setModalProductoAbierto(true);
                              }}
                              style={btnActionSmall('#e0f2fe', '#0369a1')}
                            >
                              <Edit3 size={13} />
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`¿Eliminar ${p.nombre} del catálogo?`)) {
                                  const filt = catalogoProductos.filter(
                                    (x) => x.codigo !== p.codigo
                                  );
                                  setCatalogoProductos(filt);
                                  localStorage.setItem(
                                    STORAGE_KEYS.SALES_CATALOG,
                                    JSON.stringify(filt)
                                  );
                                  deleteDoc(
                                    doc(
                                      db,
                                      'salesCatalog',
                                      p.codigo.replace(/[^a-zA-Z0-9_-]/g, '_')
                                    )
                                  ).catch(() => {});
                                  deleteDoc(doc(db, 'catalogo_publico', p.codigo.replace(/[^a-zA-Z0-9_-]/g, '_'))).catch(() => {});
                                }
                              }}
                              style={btnActionSmall('#fee2e2', '#991b1b')}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================
          PESTAÑA 3: CATÁLOGO DIGITAL COMPARTIBLE (OPTIMIZADO PARA PC Y MÓVIL)
         ======================================================================== */}
      {pestanaActiva === 'CATALOGO_PUBLICO' && (
        <div
          className="no-print"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
            paddingBottom: totalUnidadesCarritoPublico > 0 ? '85px' : '10px'
          }}
        >
          {!modoVistaPublicaInicial && (
            <div
              style={{
                backgroundColor: '#ffffff',
                borderRadius: '14px',
                border: '1.5px solid #0284c7',
                padding: '14px 18px',
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px'
              }}
            >
              <div style={{ flex: '1 1 280px' }}>
                <div style={{ fontSize: '10.5px', fontWeight: '900', color: '#0284c7' }}>
                  ENLACE COMPARTIBLE DEL CATÁLOGO DIGITAL (PC Y TELÉFONOS)
                </div>
                <div
                  style={{
                    fontSize: '13px',
                    fontWeight: '800',
                    color: '#0f172a',
                    wordBreak: 'break-all'
                  }}
                >
                  {urlCatalogoPublicoCompartible}
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <Phone size={13} color="#059669" />
                  <input
                    type="text"
                    placeholder="WhatsApp receptor (Ej: 04120000000)"
                    value={telefonoWhatsAppCorporativo}
                    onChange={(e) => {
                      setTelefonoWhatsAppCorporativo(e.target.value);
                      guardarConfiguracionPublicaEnNube(
                        mostrarPreciosEnCatalogoPublico,
                        e.target.value
                      );
                    }}
                    style={{
                      padding: '6px 9px',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      fontSize: '11.5px',
                      fontWeight: '800',
                      width: '135px'
                    }}
                    title="Número de WhatsApp donde recibirás los pedidos de los clientes"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const nuevoEstado = !mostrarPreciosEnCatalogoPublico;
                    setMostrarPreciosEnCatalogoPublico(nuevoEstado);
                    guardarConfiguracionPublicaEnNube(
                      nuevoEstado,
                      telefonoWhatsAppCorporativo
                    );
                  }}
                  style={btnActionSmall('#f1f5f9', '#0f172a')}
                >
                  {mostrarPreciosEnCatalogoPublico ? (
                    <>
                      <Eye size={14} /> Precios Visibles
                    </>
                  ) : (
                    <>
                      <EyeOff size={14} /> Precios Ocultos
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={copiarLinkCatalogoPublico}
                  style={btnActionSmall('#0f172a', '#38bdf8')}
                >
                  <Copy size={14} /> Copiar Link
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const txt = `🏥 *CATÁLOGO OFICIAL DE EQUIPOS E INSUMOS — IGC INTEGRA, C.A. (RIF: J-507899632)*\n\nExplora nuestro catálogo digital interactivo de equipamiento hospitalario, gases medicinales NFPA 99, climatización quirúrgica y electromedicina en el siguiente enlace:\n👉 ${urlCatalogoPublicoCompartible}`;
                    abrirEnlaceWhatsAppUniversal('', txt);
                  }}
                  style={btnActionSmall('#059669', '#ffffff')}
                >
                  <MessageCircle size={14} /> Compartir por WhatsApp
                </button>
              </div>
            </div>
          )}

          {/* VITRINA DIGITAL RESPONSIVA */}
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '18px',
              border: '1px solid #cbd5e1',
              overflow: 'hidden',
              boxShadow: '0 10px 30px rgba(15, 23, 42, 0.08)'
            }}
          >
            <div
              style={{
                background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
                color: '#ffffff',
                padding: '18px 20px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <CorporateLogo height={46} />
                <div>
                  <h2 style={{ margin: 0, fontSize: '17px', fontWeight: '900' }}>
                    CATÁLOGO COMERCIAL — IGC INTEGRA, C.A.
                  </h2>
                  <div style={{ fontSize: '11.5px', color: '#38bdf8', fontWeight: '700' }}>
                    RIF: J-507899632 • Equipamiento Hospitalario NFPA 99, HVAC y Electromedicina
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  onClick={cargarCatalogoYSedesDesdeNube}
                  style={{
                    padding: '7px 10px',
                    backgroundColor: 'rgba(255,255,255,0.14)',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    fontSize: '11px',
                    fontWeight: '800',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px'
                  }}
                >
                  <RefreshCw size={13} /> {sincronizandoNube ? 'Sincronizando...' : 'Actualizar'}
                </button>

                {totalUnidadesCarritoPublico > 0 && (
                  <button
                    type="button"
                    onClick={() => setModalPedidoPublicoAbierto(true)}
                    style={{
                      padding: '8px 14px',
                      backgroundColor: '#10b981',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '999px',
                      fontSize: '12px',
                      fontWeight: '900',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    <ShoppingCart size={15} /> Mi Solicitud ({totalUnidadesCarritoPublico})
                  </button>
                )}
              </div>
            </div>

            <div
              style={{
                padding: '14px 18px',
                backgroundColor: '#f8fafc',
                borderBottom: '1px solid #e2e8f0',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px'
              }}
            >
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                <div style={{ position: 'relative', flex: '1 1 240px' }}>
                  <Search
                    size={16}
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
                    placeholder="Buscar equipo, repuesto, código o marca..."
                    value={busquedaProducto}
                    onChange={(e) => setBusquedaProducto(e.target.value)}
                    style={{ ...inputStyle, paddingLeft: '36px', fontSize: '13px' }}
                  />
                </div>

                <div
                  style={{
                    display: 'flex',
                    backgroundColor: '#e2e8f0',
                    padding: '3px',
                    borderRadius: '8px',
                    gap: '3px'
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setModoDisenoCatalogo('CUADRICULA')}
                    style={{
                      padding: '6px 10px',
                      borderRadius: '6px',
                      border: 'none',
                      backgroundColor:
                        modoDisenoCatalogo === 'CUADRICULA' ? '#ffffff' : 'transparent',
                      color: '#0f172a',
                      fontSize: '11.5px',
                      fontWeight: '800',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}
                  >
                    <LayoutGrid size={14} /> Tarjetas
                  </button>
                  <button
                    type="button"
                    onClick={() => setModoDisenoCatalogo('LISTA')}
                    style={{
                      padding: '6px 10px',
                      borderRadius: '6px',
                      border: 'none',
                      backgroundColor:
                        modoDisenoCatalogo === 'LISTA' ? '#ffffff' : 'transparent',
                      color: '#0f172a',
                      fontSize: '11.5px',
                      fontWeight: '800',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}
                  >
                    <List size={14} /> Lista
                  </button>
                </div>
              </div>

              <div className="category-pills-bar">
                <button
                  type="button"
                  onClick={() => setFiltroCategoria('TODAS')}
                  style={pillCategoriaStyle(filtroCategoria === 'TODAS')}
                >
                  Todas ({catalogoProductos.length})
                </button>
                {CATEGORIAS_PRODUCTOS.map((cat, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setFiltroCategoria(cat)}
                    style={pillCategoriaStyle(filtroCategoria === cat)}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ padding: '18px' }}>
              {modoDisenoCatalogo === 'CUADRICULA' ? (
                <div className="public-catalog-grid">
                  {productosFiltrados.map((prod) => {
                    const itemEnCarrito = carritoClientePublico.find(
                      (x) => x.codigo === prod.codigo
                    );
                    return (
                      <div
                        key={prod.id || prod.codigo}
                        style={{
                          border: itemEnCarrito
                            ? '2px solid #059669'
                            : '1px solid #cbd5e1',
                          borderRadius: '14px',
                          padding: '15px',
                          backgroundColor: itemEnCarrito ? '#f0fdf4' : '#ffffff',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          gap: '10px',
                          boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
                        }}
                      >
                        <div>
                          {prod.fotoUrl && (
                            <div
                              style={{
                                width: '100%',
                                height: '145px',
                                backgroundColor: '#f8fafc',
                                borderRadius: '10px',
                                border: '1px solid #e2e8f0',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                marginBottom: '10px',
                                overflow: 'hidden'
                              }}
                            >
                              <img
                                src={prod.fotoUrl}
                                alt={prod.nombre}
                                style={{
                                  maxHeight: '135px',
                                  maxWidth: '92%',
                                  objectFit: 'contain'
                                }}
                              />
                            </div>
                          )}

                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: '6px'
                            }}
                          >
                            <span
                              style={{
                                fontFamily: 'monospace',
                                fontWeight: '900',
                                fontSize: '11.5px',
                                backgroundColor: '#e0f2fe',
                                color: '#0369a1',
                                padding: '3px 8px',
                                borderRadius: '6px'
                              }}
                            >
                              {prod.codigo}
                            </span>
                            <span
                              style={{
                                fontSize: '10.5px',
                                fontWeight: '800',
                                color: '#0f766e'
                              }}
                            >
                              ✓ {prod.tiempoEntrega}
                            </span>
                          </div>

                          <h4
                            style={{
                              margin: '8px 0 4px 0',
                              fontSize: '13.5px',
                              fontWeight: '900',
                              color: '#0f172a',
                              lineHeight: '1.3'
                            }}
                          >
                            {prod.nombre}
                          </h4>

                          {prod.marcaModelo && (
                            <div
                              style={{
                                fontSize: '11.5px',
                                fontWeight: '800',
                                color: '#0284c7',
                                marginBottom: '4px'
                              }}
                            >
                              {prod.marcaModelo}
                            </div>
                          )}

                          <p
                            style={{
                              margin: 0,
                              fontSize: '11px',
                              color: '#475569',
                              lineHeight: '1.4'
                            }}
                          >
                            {prod.incluyeEspecificaciones}
                          </p>
                        </div>

                        <div
                          style={{
                            borderTop: '1px solid #e2e8f0',
                            paddingTop: '10px',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '8px'
                          }}
                        >
                          {mostrarPreciosEnCatalogoPublico ? (
                            <div>
                              <span
                                style={{
                                  fontSize: '10px',
                                  color: '#64748b',
                                  display: 'block'
                                }}
                              >
                                Precio Ref. BCV:
                              </span>
                              <strong style={{ fontSize: '15px', color: '#059669' }}>
                                ${formatoMonedaPropuesta(prod.precioVentaUSD)} US$
                              </strong>
                            </div>
                          ) : (
                            <span
                              style={{
                                fontSize: '11px',
                                fontWeight: '800',
                                color: '#0369a1'
                              }}
                            >
                              Precio bajo cotización
                            </span>
                          )}

                          {itemEnCarrito ? (
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px',
                                backgroundColor: '#ffffff',
                                border: '1.5px solid #059669',
                                borderRadius: '8px',
                                padding: '3px 6px'
                              }}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  cambiarCantidadCarritoPublico(prod.codigo, -1)
                                }
                                style={btnCounterMini}
                              >
                                <Minus size={12} />
                              </button>
                              <span
                                style={{
                                  fontWeight: '900',
                                  fontSize: '12.5px',
                                  minWidth: '20px',
                                  textAlign: 'center'
                                }}
                              >
                                {itemEnCarrito.cantidad}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  cambiarCantidadCarritoPublico(prod.codigo, 1)
                                }
                                style={btnCounterMini}
                              >
                                <Plus size={12} />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => agregarAlCarritoPublicoCliente(prod)}
                              style={{
                                padding: '8px 12px',
                                backgroundColor: '#0284c7',
                                color: '#ffffff',
                                border: 'none',
                                borderRadius: '8px',
                                fontSize: '11.5px',
                                fontWeight: '900',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '5px'
                              }}
                            >
                              <Plus size={14} /> Agregar a Pedido
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div style={{ display: 'grid', gap: '8px' }}>
                  {productosFiltrados.map((prod) => {
                    const itemEnCarrito = carritoClientePublico.find(
                      (x) => x.codigo === prod.codigo
                    );
                    return (
                      <div
                        key={prod.id || prod.codigo}
                        style={{
                          border: itemEnCarrito
                            ? '2px solid #059669'
                            : '1px solid #cbd5e1',
                          borderRadius: '10px',
                          padding: '10px 14px',
                          backgroundColor: itemEnCarrito ? '#f0fdf4' : '#ffffff',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: '10px'
                        }}
                      >
                        <div style={{ flex: '1 1 260px' }}>
                          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                            <span
                              style={{
                                fontFamily: 'monospace',
                                fontWeight: '900',
                                color: '#0369a1',
                                fontSize: '12px'
                              }}
                            >
                              {prod.codigo}
                            </span>
                            <strong style={{ fontSize: '13px', color: '#0f172a' }}>
                              {prod.nombre}
                            </strong>
                          </div>
                          <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                            {prod.marcaModelo} • {prod.incluyeEspecificaciones}
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          {mostrarPreciosEnCatalogoPublico && (
                            <strong style={{ fontSize: '14px', color: '#059669' }}>
                              ${formatoMonedaPropuesta(prod.precioVentaUSD)} US$
                            </strong>
                          )}
                          <button
                            type="button"
                            onClick={() => agregarAlCarritoPublicoCliente(prod)}
                            style={btnActionSmall('#0284c7', '#ffffff')}
                          >
                            <Plus size={13} />{' '}
                            {itemEnCarrito
                              ? `En Pedido (${itemEnCarrito.cantidad})`
                              : 'Solicitar'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {totalUnidadesCarritoPublico > 0 && (
            <div
              style={{
                position: 'fixed',
                left: '50%',
                bottom: '16px',
                transform: 'translateX(-50%)',
                width: 'calc(100% - 28px)',
                maxWidth: '680px',
                backgroundColor: '#0f172a',
                color: '#ffffff',
                borderRadius: '16px',
                padding: '12px 18px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px',
                boxShadow: '0 20px 40px rgba(0, 0, 0, 0.45)',
                border: '2px solid #10b981',
                zIndex: 9990
              }}
            >
              <div>
                <div style={{ fontSize: '11px', color: '#6ee7b7', fontWeight: '900' }}>
                  🛒 SOLICITUD DE COTIZACIÓN ACTIVA ({totalUnidadesCarritoPublico} UNIDADES)
                </div>
                <div style={{ fontSize: '14px', fontWeight: '900' }}>
                  {mostrarPreciosEnCatalogoPublico
                    ? `Total Referencial: $${formatoMonedaPropuesta(
                        montoTotalCarritoPublicoUSD
                      )} US$`
                    : `${carritoClientePublico.length} equipo(s) seleccionados`}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setModalPedidoPublicoAbierto(true)}
                style={{
                  padding: '10px 16px',
                  backgroundColor: '#10b981',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '10px',
                  fontSize: '12.5px',
                  fontWeight: '900',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  whiteSpace: 'nowrap'
                }}
              >
                <MessageCircle size={16} /> Enviar Pedido por WhatsApp
              </button>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================
          PESTAÑA 4: HISTORIAL DE OFERTAS EMITIDAS Y EXTRACCIÓN PARA CONTADORA
         ======================================================================== */}
      {pestanaActiva === 'HISTORIAL_COTIZACIONES' && (
        <div
          className="no-print"
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '14px',
            border: '1px solid #cbd5e1',
            overflow: 'hidden'
          }}
        >
          <div
            style={{
              padding: '14px 18px',
              backgroundColor: '#f8fafc',
              borderBottom: '1px solid #cbd5e1',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '10px'
            }}
          >
            <div>
              <div style={{ fontWeight: '900', fontSize: '14px', color: '#0f172a' }}>
                Bandeja Histórica de Propuestas Comerciales y Auditoría Contable
              </div>
              <div style={{ fontSize: '11.5px', color: '#64748b' }}>
                Descarga el reporte consolidado en Excel (.xlsx) o imprime el PDF oficial de cualquier propuesta
              </div>
            </div>

            <button
              type="button"
              onClick={exportarCotizacionesExcelContadora}
              style={{
                padding: '9px 14px',
                backgroundColor: '#059669',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                fontSize: '12px',
                fontWeight: '900',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <FileSpreadsheet size={15} /> Descargar Relación Contable (.xlsx)
            </button>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead>
                <tr style={{ backgroundColor: '#f1f5f9', textAlign: 'left' }}>
                  <th style={thStyle}>Oferta N° / Fecha</th>
                  <th style={thStyle}>Cliente / RIF / At´n</th>
                  <th style={thStyle}>Equipos Cotizados</th>
                  <th style={thStyle}>Sub-Total / IVA 16%</th>
                  <th style={thStyle}>Total General Oferta</th>
                  {!esRolContable && <th style={thStyle}>Tu Ganancia Neta</th>}
                  <th style={thStyle}>Acciones (PDF / WhatsApp / SENIAT)</th>
                </tr>
              </thead>
              <tbody>
                {cotizacionesEmitidas.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ padding: '30px', textAlign: 'center', color: '#64748b' }}>
                      Aún no has emitido cotizaciones en esta sección.
                    </td>
                  </tr>
                ) : (
                  cotizacionesEmitidas.map((q) => (
                    <tr key={q.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                      <td style={tdStyle}>
                        <div style={{ fontFamily: 'monospace', fontWeight: '900', color: '#0369a1' }}>
                          {q.codigoOferta}
                        </div>
                        <div style={{ fontSize: '11px', color: '#64748b' }}>
                          {formatearFechaDDMMYYYY(q.fechaEmision)} •{' '}
                          <strong>{q.estadoCotizacion || 'Emitida'}</strong>
                        </div>
                      </td>

                      <td style={tdStyle}>
                        <div style={{ fontWeight: '800', color: '#0f172a' }}>
                          {q.clienteNombre}
                        </div>
                        <div style={{ fontSize: '11px', color: '#475569' }}>
                          RIF: {q.clienteRif} • At´n: {q.atencionA}
                        </div>
                      </td>

                      <td style={tdStyle}>
                        <strong>{(q.items || []).length} ítem(s)</strong>
                        <div style={{ fontSize: '10.5px', color: '#64748b' }}>
                          {(q.items || [])
                            .map((i) => `${i.codigo} (x${i.cantidad})`)
                            .slice(0, 3)
                            .join(', ')}
                        </div>
                      </td>

                      <td style={tdStyle}>
                        <div>Sub: ${formatoMonedaPropuesta(q.subtotalUSD)}</div>
                        <div style={{ fontSize: '11px', color: '#0369a1', fontWeight: '700' }}>
                          {q.aplicaIVA
                            ? `16% IVA: $${formatoMonedaPropuesta(q.ivaUSD)}`
                            : 'No incluye IVA'}
                        </div>
                      </td>

                      <td style={{ ...tdStyle, fontWeight: '900', fontSize: '13.5px' }}>
                        ${formatoMonedaPropuesta(q.totalUSD)} US$
                      </td>

                      {!esRolContable && (
                        <td style={{ ...tdStyle, fontWeight: '900', color: '#059669' }}>
                          +${formatoMonedaPropuesta(q.gananciaNetaEstimadaUSD)} ({q.margenPorcentaje}%)
                        </td>
                      )}

                      <td style={tdStyle}>
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            onClick={() => {
                              setCotizacionActivaParaImprimir(q);
                              setTimeout(() => window.print(), 220);
                            }}
                            style={btnActionSmall('#0f172a', '#ffffff')}
                          >
                            <Printer size={13} /> PDF Oficial
                          </button>

                          <button
                            type="button"
                            onClick={() => enviarCotizacionPorWhatsApp(q, false)}
                            style={btnActionSmall('#059669', '#ffffff')}
                          >
                            <MessageCircle size={13} /> Enviar WhatsApp
                          </button>

                          <button
                            type="button"
                            onClick={() => enviarVentaAFacturacionSENIAT(q)}
                            style={btnActionSmall('#e0f2fe', '#0369a1')}
                          >
                            <Landmark size={13} /> Enviar a SENIAT
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================================
          MODAL 1: PASO PREVIO DE PERSONALIZACIÓN DE DATOS Y COLETILLAS DEL CLIENTE
         ======================================================================== */}
      {modalDatosClienteAbierto && (
        <div style={modalOverlayStyle} className="no-print">
          <div
            style={{
              ...modalCardStyle,
              maxWidth: '800px',
              maxHeight: '92vh',
              display: 'flex',
              flexDirection: 'column'
            }}
          >
            <div
              style={{
                background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
                color: '#ffffff',
                padding: '16px 22px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <div>
                <span style={{ fontSize: '10.5px', color: '#38bdf8', fontWeight: '800' }}>
                  PASO PREVIO OBLIGATORIO • PERSONALIZACIÓN Y COLETILLAS DE PROPUESTA
                </span>
                <h3 style={{ margin: '2px 0 0 0', fontSize: '16px', fontWeight: '800' }}>
                  Confirmar Datos Fiscales y Condiciones — Oferta N° {formClienteCotizacion.codigoOferta}
                </h3>
              </div>
              <button
                onClick={() => setModalDatosClienteAbierto(false)}
                style={btnCloseModalStyle}
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={(e) => confirmarClienteYGenerarCotizacion(e, 'IMPRIMIR_PDF')}
              style={{ padding: '20px 24px', overflowY: 'auto', flex: 1 }}
            >
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                  gap: '12px',
                  marginBottom: '16px'
                }}
              >
                <div>
                  <label style={labelMiniStyle}>Cargar Cliente / Sede Registrada</label>
                  <select
                    value={formClienteCotizacion.sedeId}
                    onChange={(e) => autocompletarClienteDesdeSede(e.target.value)}
                    style={{ ...inputStyle, fontWeight: '800', backgroundColor: '#eff6ff' }}
                  >
                    {sedes.map((s) => (
                      <option key={s.id} value={s.id}>
                        🏥 {s.codigo} — {s.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={labelMiniStyle}>Código de Cliente *</label>
                  <input
                    type="text"
                    required
                    value={formClienteCotizacion.codigoCliente}
                    onChange={(e) => {
                      const abrev = e.target.value.toUpperCase();
                      setFormClienteCotizacion((prev) => ({
                        ...prev,
                        codigoCliente: abrev,
                        codigoOferta: generarCodigoCotizacionVenta(abrev, prev.fechaEmision)
                      }));
                    }}
                    style={{ ...inputStyle, fontWeight: '900' }}
                  />
                </div>

                <div>
                  <label style={labelMiniStyle}>Oferta N° *</label>
                  <input
                    type="text"
                    required
                    value={formClienteCotizacion.codigoOferta}
                    onChange={(e) =>
                      setFormClienteCotizacion({
                        ...formClienteCotizacion,
                        codigoOferta: e.target.value
                      })
                    }
                    style={{ ...inputStyle, fontWeight: '900', color: '#0369a1' }}
                  />
                </div>

                <div style={{ gridColumn: 'span 2' }}>
                  <label style={labelMiniStyle}>Señores (Razón Social del Cliente) *</label>
                  <input
                    type="text"
                    required
                    value={formClienteCotizacion.clienteNombre}
                    onChange={(e) =>
                      setFormClienteCotizacion({
                        ...formClienteCotizacion,
                        clienteNombre: e.target.value.toUpperCase()
                      })
                    }
                    style={{ ...inputStyle, fontWeight: '800' }}
                  />
                </div>

                <div>
                  <label style={labelMiniStyle}>RIF del Cliente *</label>
                  <input
                    type="text"
                    required
                    value={formClienteCotizacion.clienteRif}
                    onChange={(e) =>
                      setFormClienteCotizacion({
                        ...formClienteCotizacion,
                        clienteRif: e.target.value
                      })
                    }
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelMiniStyle}>Atención a (At´n:) *</label>
                  <input
                    type="text"
                    required
                    value={formClienteCotizacion.atencionA}
                    onChange={(e) =>
                      setFormClienteCotizacion({
                        ...formClienteCotizacion,
                        atencionA: e.target.value
                      })
                    }
                    style={{ ...inputStyle, fontWeight: '800' }}
                  />
                </div>

                <div>
                  <label style={labelMiniStyle}>Cargo / Departamento debajo de At´n</label>
                  <input
                    type="text"
                    placeholder="Ej: Mantenimiento Técnico"
                    value={formClienteCotizacion.cargoAtencion || ''}
                    onChange={(e) =>
                      setFormClienteCotizacion({
                        ...formClienteCotizacion,
                        cargoAtencion: e.target.value
                      })
                    }
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelMiniStyle}>Teléfonos del Cliente *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: 0212-2564622 / 0414-1512167"
                    value={formClienteCotizacion.telefonoCliente}
                    onChange={(e) =>
                      setFormClienteCotizacion({
                        ...formClienteCotizacion,
                        telefonoCliente: e.target.value
                      })
                    }
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelMiniStyle}>E-mail del Cliente *</label>
                  <input
                    type="text"
                    value={formClienteCotizacion.emailCliente}
                    onChange={(e) =>
                      setFormClienteCotizacion({
                        ...formClienteCotizacion,
                        emailCliente: e.target.value
                      })
                    }
                    style={inputStyle}
                  />
                </div>

                <div style={{ gridColumn: 'span 2' }}>
                  <label style={labelMiniStyle}>Dirección Fiscal Completa *</label>
                  <input
                    type="text"
                    required
                    value={formClienteCotizacion.direccionFiscal}
                    onChange={(e) =>
                      setFormClienteCotizacion({
                        ...formClienteCotizacion,
                        direccionFiscal: e.target.value
                      })
                    }
                    style={inputStyle}
                  />
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={labelMiniStyle}>
                    Título de la Oferta ("Nos complace presentarles nuestra oferta...")
                  </label>
                  <input
                    type="text"
                    value={formClienteCotizacion.tituloGeneralOferta}
                    onChange={(e) =>
                      setFormClienteCotizacion({
                        ...formClienteCotizacion,
                        tituloGeneralOferta: e.target.value
                      })
                    }
                    style={{ ...inputStyle, fontWeight: '800' }}
                  />
                </div>

                {/* COLETILLAS COMERCIALES OFICIALES */}
                <div>
                  <label style={labelMiniStyle}>Procura / Disponibilidad</label>
                  <input
                    type="text"
                    value={formClienteCotizacion.tiempoProcura}
                    onChange={(e) =>
                      setFormClienteCotizacion({
                        ...formClienteCotizacion,
                        tiempoProcura: e.target.value
                      })
                    }
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelMiniStyle}>Tiempo Ejecución y Puesta en Marcha</label>
                  <input
                    type="text"
                    value={formClienteCotizacion.tiempoEjecucion}
                    onChange={(e) =>
                      setFormClienteCotizacion({
                        ...formClienteCotizacion,
                        tiempoEjecucion: e.target.value
                      })
                    }
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelMiniStyle}>Garantía Comercial</label>
                  <input
                    type="text"
                    value={formClienteCotizacion.garantiaGeneral || ''}
                    onChange={(e) =>
                      setFormClienteCotizacion({
                        ...formClienteCotizacion,
                        garantiaGeneral: e.target.value
                      })
                    }
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelMiniStyle}>Validez de la Oferta</label>
                  <input
                    type="text"
                    value={formClienteCotizacion.validezDias}
                    onChange={(e) =>
                      setFormClienteCotizacion({
                        ...formClienteCotizacion,
                        validezDias: e.target.value
                      })
                    }
                    style={inputStyle}
                  />
                </div>

                <div style={{ gridColumn: 'span 2' }}>
                  <label style={labelMiniStyle}>Condiciones de Pago</label>
                  <input
                    type="text"
                    value={formClienteCotizacion.condicionPago}
                    onChange={(e) =>
                      setFormClienteCotizacion({
                        ...formClienteCotizacion,
                        condicionPago: e.target.value
                      })
                    }
                    style={inputStyle}
                  />
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '10px 12px',
                      backgroundColor: aplicaIVACotizacion ? '#eff6ff' : '#f8fafc',
                      border: aplicaIVACotizacion
                        ? '1.5px solid #0284c7'
                        : '1px solid #cbd5e1',
                      borderRadius: '8px',
                      fontSize: '12.5px',
                      fontWeight: '900',
                      color: '#0f172a',
                      cursor: 'pointer'
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={aplicaIVACotizacion}
                      onChange={(e) => setAplicaIVACotizacion(e.target.checked)}
                      style={{ width: '16px', height: '16px' }}
                    />
                    <span>
                      {aplicaIVACotizacion
                        ? `✓ Incluir 16% IVA en la Propuesta (Sub-Total "a": $${formatoMonedaPropuesta(
                            subtotalNetoOfertaUSD
                          )} + 16% IVA: $${formatoMonedaPropuesta(
                            ivaOfertaUSD
                          )} = Total: $${formatoMonedaPropuesta(totalGeneralOfertaUSD)})`
                        : `Sin IVA — Indicar en la Propuesta que los precios NO incluyen IVA (Total: $${formatoMonedaPropuesta(
                            totalGeneralOfertaUSD
                          )})`}
                    </span>
                  </label>
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: '10px',
                  flexWrap: 'wrap'
                }}
              >
                <button
                  type="button"
                  onClick={() => setModalDatosClienteAbierto(false)}
                  style={btnSecondaryStyle}
                >
                  Volver
                </button>

                <button
                  type="button"
                  onClick={(e) => confirmarClienteYGenerarCotizacion(e, 'ENVIAR_WHATSAPP')}
                  style={{
                    padding: '10px 18px',
                    backgroundColor: '#059669',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    fontWeight: '900',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <MessageCircle size={16} /> Enviar Resumen Directo a WhatsApp
                </button>

                <button
                  type="submit"
                  style={{
                    padding: '10px 20px',
                    backgroundColor: '#0284c7',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    fontWeight: '900',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <Printer size={16} /> Generar e Imprimir Propuesta PDF
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================
          MODAL 2: FORMALIZAR PEDIDO DEL CLIENTE DESDE EL CATÁLOGO PÚBLICO WEB
         ======================================================================== */}
      {modalPedidoPublicoAbierto && (
        <div style={modalOverlayStyle} className="no-print">
          <div
            style={{
              ...modalCardStyle,
              maxWidth: '560px',
              maxHeight: '92vh',
              display: 'flex',
              flexDirection: 'column'
            }}
          >
            <div
              style={{
                background: 'linear-gradient(135deg, #0f172a 0%, #059669 100%)',
                color: '#ffffff',
                padding: '16px 20px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <div>
                <span style={{ fontSize: '10.5px', color: '#a7f3d0', fontWeight: '900' }}>
                  SOLICITUD DE COTIZACIÓN FORMAL • IGC INTEGRA, C.A.
                </span>
                <h3 style={{ margin: '2px 0 0 0', fontSize: '16px', fontWeight: '800' }}>
                  Completar Datos para Recibir Propuesta Oficial
                </h3>
              </div>
              <button
                onClick={() => setModalPedidoPublicoAbierto(false)}
                style={btnCloseModalStyle}
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={enviarSolicitudCompletaClientePublico}
              style={{ padding: '18px 20px', overflowY: 'auto', flex: 1 }}
            >
              <div
                style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: '10px',
                  padding: '10px 12px',
                  marginBottom: '14px',
                  maxHeight: '170px',
                  overflowY: 'auto'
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
                  EQUIPOS SELECCIONADOS ({totalUnidadesCarritoPublico} UNIDADES):
                </div>
                {carritoClientePublico.map((item) => (
                  <div
                    key={item.codigo}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: '11.5px',
                      padding: '5px 0',
                      borderBottom: '1px solid #e2e8f0'
                    }}
                  >
                    <div>
                      <strong>{item.codigo}</strong> — {item.nombre.slice(0, 36)}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <button
                        type="button"
                        onClick={() => cambiarCantidadCarritoPublico(item.codigo, -1)}
                        style={btnCounterMini}
                      >
                        -
                      </button>
                      <strong>{item.cantidad}</strong>
                      <button
                        type="button"
                        onClick={() => cambiarCantidadCarritoPublico(item.codigo, 1)}
                        style={btnCounterMini}
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ display: 'grid', gap: '10px', marginBottom: '16px' }}>
                <div>
                  <label style={labelMiniStyle}>Tu Nombre y Apellido / Cargo *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: Ing. Carlos Rivas / Gerente de Compras"
                    value={datosClientePublico.nombreContacto}
                    onChange={(e) =>
                      setDatosClientePublico({
                        ...datosClientePublico,
                        nombreContacto: e.target.value
                      })
                    }
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelMiniStyle}>Clínica / Hospital / Empresa *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: Hospital de Clínicas Caracas / Centro Médico"
                    value={datosClientePublico.clinicaEmpresa}
                    onChange={(e) =>
                      setDatosClientePublico({
                        ...datosClientePublico,
                        clinicaEmpresa: e.target.value
                      })
                    }
                    style={inputStyle}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div>
                    <label style={labelMiniStyle}>RIF (Opcional)</label>
                    <input
                      type="text"
                      placeholder="J-00000000-0"
                      value={datosClientePublico.rifCliente}
                      onChange={(e) =>
                        setDatosClientePublico({
                          ...datosClientePublico,
                          rifCliente: e.target.value
                        })
                      }
                      style={inputStyle}
                    />
                  </div>
                  <div>
                    <label style={labelMiniStyle}>Tu Teléfono / WhatsApp *</label>
                    <input
                      type="text"
                      required
                      placeholder="0414-0000000"
                      value={datosClientePublico.telefonoContacto}
                      onChange={(e) =>
                        setDatosClientePublico({
                          ...datosClientePublico,
                          telefonoContacto: e.target.value
                        })
                      }
                      style={inputStyle}
                    />
                  </div>
                </div>

                <div>
                  <label style={labelMiniStyle}>Nota o Requerimiento Adicional</label>
                  <input
                    type="text"
                    placeholder="Ej: Requerimos instalación en Caracas..."
                    value={datosClientePublico.observaciones}
                    onChange={(e) =>
                      setDatosClientePublico({
                        ...datosClientePublico,
                        observaciones: e.target.value
                      })
                    }
                    style={inputStyle}
                  />
                </div>
              </div>

              <button
                type="submit"
                style={{
                  width: '100%',
                  padding: '13px',
                  backgroundColor: '#059669',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '10px',
                  fontSize: '13.5px',
                  fontWeight: '900',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px'
                }}
              >
                <MessageCircle size={17} /> Enviar Solicitud a IGC INTEGRA por WhatsApp
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================
          MODAL 3: CREAR / EDITAR EQUIPO CON COSTO DE COMPRA + % GANANCIA + FOTO LIGERA
         ======================================================================== */}
      {modalProductoAbierto && (
        <div style={modalOverlayStyle} className="no-print">
          <div
            style={{
              ...modalCardStyle,
              maxWidth: '720px',
              maxHeight: '92vh',
              display: 'flex',
              flexDirection: 'column'
            }}
          >
            <div
              style={{
                backgroundColor: '#0f172a',
                color: '#ffffff',
                padding: '16px 22px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800' }}>
                {modoEdicionProducto
                  ? `Editar Equipo ${formProducto.codigo}`
                  : 'Registrar Nuevo Equipo / Producto en Catálogo de Ventas'}
              </h3>
              <button onClick={() => setModalProductoAbierto(false)} style={btnCloseModalStyle}>
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={guardarProductoEnCatalogo}
              style={{ padding: '20px 24px', overflowY: 'auto', flex: 1 }}
            >
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '12px',
                  marginBottom: '14px'
                }}
              >
                <div>
                  <label style={labelMiniStyle}>Código del Equipo / Producto *</label>
                  <input
                    type="text"
                    required
                    value={formProducto.codigo}
                    onChange={(e) =>
                      setFormProducto({ ...formProducto, codigo: e.target.value })
                    }
                    style={{ ...inputStyle, fontWeight: '900', color: '#0369a1' }}
                  />
                </div>

                <div>
                  <label style={labelMiniStyle}>Categoría Comercial</label>
                  <select
                    value={formProducto.categoria}
                    onChange={(e) =>
                      setFormProducto({ ...formProducto, categoria: e.target.value })
                    }
                    style={inputStyle}
                  >
                    {CATEGORIAS_PRODUCTOS.map((c, i) => (
                      <option key={i} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={labelMiniStyle}>Nombre Comercial del Equipo / Producto *</label>
                  <input
                    type="text"
                    required
                    value={formProducto.nombre}
                    onChange={(e) =>
                      setFormProducto({ ...formProducto, nombre: e.target.value })
                    }
                    style={{ ...inputStyle, fontWeight: '800' }}
                  />
                </div>

                <div>
                  <label style={labelMiniStyle}>Marca / Modelo</label>
                  <input
                    type="text"
                    value={formProducto.marcaModelo}
                    onChange={(e) =>
                      setFormProducto({ ...formProducto, marcaModelo: e.target.value })
                    }
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelMiniStyle}>Tiempo de Entrega / Disponibilidad</label>
                  <input
                    type="text"
                    value={formProducto.tiempoEntrega}
                    onChange={(e) =>
                      setFormProducto({ ...formProducto, tiempoEntrega: e.target.value })
                    }
                    style={inputStyle}
                  />
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={labelMiniStyle}>
                    Especificaciones / Qué Incluye (Sale en la Propuesta)
                  </label>
                  <textarea
                    rows={2}
                    value={formProducto.incluyeEspecificaciones}
                    onChange={(e) =>
                      setFormProducto({
                        ...formProducto,
                        incluyeEspecificaciones: e.target.value
                      })
                    }
                    style={inputStyle}
                  />
                </div>
              </div>

              <div
                style={{
                  backgroundColor: '#f0fdf4',
                  border: '1.5px solid #86efac',
                  borderRadius: '12px',
                  padding: '14px',
                  marginBottom: '14px'
                }}
              >
                <div
                  style={{
                    fontSize: '11px',
                    fontWeight: '900',
                    color: '#065f46',
                    marginBottom: '8px',
                    textTransform: 'uppercase'
                  }}
                >
                  Cálculo Automático: Costo de Compra + % para la Venta
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(4, 1fr)',
                    gap: '10px'
                  }}
                >
                  <div>
                    <label style={labelMiniStyle}>Costo Compra ($)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={formProducto.costoCompraUSD}
                      onChange={(e) => {
                        const c = e.target.value;
                        const pv = recalcularPrecioVentaDesdeCostoYMargen(
                          c,
                          formProducto.costoFleteUSD,
                          formProducto.porcentajeMargen
                        );
                        setFormProducto({
                          ...formProducto,
                          costoCompraUSD: c,
                          precioVentaUSD: pv
                        });
                      }}
                      style={inputStyle}
                    />
                  </div>

                  <div>
                    <label style={labelMiniStyle}>Flete / Imp. ($)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={formProducto.costoFleteUSD}
                      onChange={(e) => {
                        const fl = e.target.value;
                        const pv = recalcularPrecioVentaDesdeCostoYMargen(
                          formProducto.costoCompraUSD,
                          fl,
                          formProducto.porcentajeMargen
                        );
                        setFormProducto({
                          ...formProducto,
                          costoFleteUSD: fl,
                          precioVentaUSD: pv
                        });
                      }}
                      style={inputStyle}
                    />
                  </div>

                  <div>
                    <label style={labelMiniStyle}>% Ganancia</label>
                    <input
                      type="number"
                      step="0.5"
                      value={formProducto.porcentajeMargen}
                      onChange={(e) => {
                        const m = e.target.value;
                        const pv = recalcularPrecioVentaDesdeCostoYMargen(
                          formProducto.costoCompraUSD,
                          formProducto.costoFleteUSD,
                          m
                        );
                        setFormProducto({
                          ...formProducto,
                          porcentajeMargen: m,
                          precioVentaUSD: pv
                        });
                      }}
                      style={{ ...inputStyle, fontWeight: '900', color: '#059669' }}
                    />
                  </div>

                  <div>
                    <label style={labelMiniStyle}>Precio Venta ($)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={formProducto.precioVentaUSD}
                      onChange={(e) =>
                        setFormProducto({
                          ...formProducto,
                          precioVentaUSD: e.target.value
                        })
                      }
                      style={{ ...inputStyle, fontWeight: '900', color: '#0369a1' }}
                    />
                  </div>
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
                <label style={labelMiniStyle}>
                  Fotografía Opcional del Equipo (Link Externo 0 KB o Miniatura Comprimida)
                </label>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <input
                    type="text"
                    placeholder="Pegar URL de imagen externa (opcional)..."
                    value={formProducto.fotoUrl}
                    onChange={(e) =>
                      setFormProducto({ ...formProducto, fotoUrl: e.target.value })
                    }
                    style={{ ...inputStyle, flex: 1 }}
                  />
                  <label
                    style={{
                      padding: '8px 12px',
                      backgroundColor: '#0f172a',
                      color: '#38bdf8',
                      borderRadius: '8px',
                      fontSize: '11.5px',
                      fontWeight: '800',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px'
                    }}
                  >
                    <Camera size={14} /> Subir Foto Ligera
                    <input
                      type="file"
                      accept="image/*"
                      onChange={manejarSubidaFotoLigeraProducto}
                      style={{ display: 'none' }}
                    />
                  </label>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => setModalProductoAbierto(false)}
                  style={btnSecondaryStyle}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  style={{
                    padding: '10px 22px',
                    backgroundColor: '#0284c7',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    fontWeight: '900',
                    cursor: 'pointer'
                  }}
                >
                  Guardar y Sincronizar en Catálogo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

const tdColetillaPrint = {
  padding: '5px 10px',
  borderBottom: '1px solid #cbd5e1',
  borderRight: '1px solid #cbd5e1',
  color: '#000000'
};

const pillCategoriaStyle = (activo) => ({
  padding: '7px 14px',
  borderRadius: '999px',
  border: activo ? '1.5px solid #0284c7' : '1px solid #cbd5e1',
  backgroundColor: activo ? '#0284c7' : '#ffffff',
  color: activo ? '#ffffff' : '#334155',
  fontSize: '11.5px',
  fontWeight: '800',
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  flexShrink: 0
});

const btnCounterMini = {
  width: '24px',
  height: '24px',
  borderRadius: '6px',
  border: 'none',
  backgroundColor: '#e2e8f0',
  color: '#0f172a',
  fontWeight: '900',
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center'
};

const thOfficialPrint = {
  padding: '8px 6px',
  border: '1px solid #8ea9db',
  fontSize: '11.5px',
  fontWeight: '800',
  textAlign: 'center'
};

const tdOfficialBox = {
  padding: '8px 6px',
  border: '1.5px solid #000000',
  verticalAlign: 'middle',
  fontSize: '11.5px',
  wordWrap: 'break-word'
};

const btnTabStyle = (activo) => ({
  padding: '8px 12px',
  borderRadius: '8px',
  border: 'none',
  backgroundColor: activo ? '#38bdf8' : 'transparent',
  color: activo ? '#0f172a' : '#ffffff',
  fontSize: '12px',
  fontWeight: '900',
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  gap: '5px'
});

const thStyle = {
  padding: '10px 12px',
  borderBottom: '2px solid #cbd5e1',
  fontSize: '11px',
  fontWeight: '800',
  color: '#334155',
  textTransform: 'uppercase'
};

const tdStyle = {
  padding: '10px 12px',
  verticalAlign: 'middle'
};

const btnActionSmall = (bg, color) => ({
  padding: '6px 10px',
  backgroundColor: bg,
  color: color,
  border: 'none',
  borderRadius: '6px',
  fontSize: '11px',
  fontWeight: '800',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  gap: '4px'
});

const btnCloseModalStyle = {
  background: 'rgba(255,255,255,0.15)',
  border: 'none',
  color: '#ffffff',
  padding: '6px',
  borderRadius: '6px',
  cursor: 'pointer'
};

const btnSecondaryStyle = {
  padding: '9px 16px',
  backgroundColor: '#f1f5f9',
  color: '#334155',
  border: '1px solid #cbd5e1',
  borderRadius: '8px',
  fontWeight: '700',
  fontSize: '12px',
  cursor: 'pointer'
};

const labelMiniStyle = {
  display: 'block',
  fontSize: '10.5px',
  fontWeight: '800',
  color: '#334155',
  marginBottom: '4px',
  textTransform: 'uppercase'
};

const inputStyle = {
  width: '100%',
  padding: '8px 10px',
  borderRadius: '8px',
  border: '1px solid #cbd5e1',
  fontSize: '12.5px',
  boxSizing: 'border-box',
  backgroundColor: '#ffffff'
};

const modalOverlayStyle = {
  position: 'fixed',
  inset: 0,
  backgroundColor: 'rgba(15, 23, 42, 0.75)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 9999,
  padding: '20px'
};

const modalCardStyle = {
  backgroundColor: '#ffffff',
  borderRadius: '16px',
  width: '100%',
  overflow: 'hidden',
  boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)'
};