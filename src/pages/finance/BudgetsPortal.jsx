import React, { useState, useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { hoyCaracasISO } from '../../domain/finance/treasuryMath.js';
import { exportSheetsToExcel } from '../../shared/lib/exportExcel';
import CorporateLogo from '../../components/CorporateLogo';
import {
  getBudgets,
  createBudget,
  updateBudget,
  deleteBudget,
  convertBudgetToWorkOrder,
  getMasterCatalog,
  saveMasterCatalogItem,
  deleteMasterCatalogItem,
  getTreasuryData,
  conciliarCobroEnTesoreria,
  getCorporateDocuments,
  saveCorporateDocument,
  deleteCorporateDocument,
  getAuthorizedSigners,
  saveUserSignature,
  toggleUserSignaturePermission,
  getTransactions,
  addTransaction,
  deleteTransaction
} from '../../services/financeService';
import { getZones, updateZone } from '../../services/assetsService';
import { generateTechnicalDiagnosis } from '../../services/aiService';

import {
  Calculator,
  Landmark,
  FileText,
  BookOpen,
  Plus,
  Trash2,
  Edit3,
  Printer,
  FileSpreadsheet,
  Wrench,
  Sparkles,
  CheckCircle2,
  DollarSign,
  Search,
  X,
  PenTool,
  Upload,
  RotateCcw,
  Receipt
} from 'lucide-react';

const ESTADOS_COMERCIALES = [
  'Borrador',
  'Enviado',
  'Aprobado',
  'Facturado Parcial',
  'Facturado',
  'Cobrado',
  'Rechazado'
];

const UNIDADES_PARTIDA = ['UND', 'SERV', 'M2', 'ML', 'M3', 'PTO', 'GLB', 'SG', 'KIT', 'HORA'];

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

// Normalizador para garantizar que todo presupuesto soporte múltiples facturas (Anticipos / Cortes)
const obtenerFacturasNormalizadasDePresupuesto = (b) => {
  if (Array.isArray(b?.facturasEmitidas) && b.facturasEmitidas.length > 0) {
    return b.facturasEmitidas;
  }
  if (b?.numeroFacturaFiscal && String(b.numeroFacturaFiscal).trim() !== '') {
    return [
      {
        id: `fac-leg-${b.id}`,
        numeroFacturaFiscal: b.numeroFacturaFiscal,
        numeroControlSENIAT: b.numeroControlSENIAT || '00-000001',
        fechaFacturacion: b.fechaFacturacion || b.fechaEmision || new Date().toISOString().slice(0, 10),
        conceptoTramo: 'Facturación Total (100%)',
        porcentajeTramo: 100,
        montoBaseUSD: Number(b.subtotalUSD || b.totalUSD || 0),
        ivaUSD: Number(b.ivaUSD || 0),
        igtfUSD: Number(b.igtfUSD || 0),
        pctRetencionIVA: Number(b.pctRetencionIVA ?? 75),
        retencionIVAUSD: Number(b.retencionIVAUSD || 0),
        pctRetencionISLR: Number(b.pctRetencionISLR ?? 2),
        retencionISLRUSD: Number(b.retencionISLRUSD || 0),
        netoACobrarUSD: Number(b.netoCobradoUSD || b.totalUSD || 0),
        conciliada: Boolean(b.conciliadoEnTesoreria || b.conciliado),
        cuentaDestinoNombre: b.cuentaConciliacionNombre || 'Tesorería General',
        fechaConciliacion: b.fechaConciliacion || ''
      }
    ];
  }
  return [];
};

export default function BudgetsPortal({
  sedeActivaId = 'TODAS',
  sedeActivaNombre = 'Todas las Sedes Consolidado',
  modoModulo = 'COMERCIAL',
  initialTab = 'comercial',
  usuarioActivo,
  registrarAuditoriaBorrado
}) {
  const esModulo7Fiscal = modoModulo === 'FISCAL' || initialTab === 'fiscal';

  // Vistas separadas:
  // Módulo 6: 'MOD_6_PROPUESTAS' | 'MOD_6_INVENTARIO_PARTIDAS' | 'MOD_6_INFORMES_CARTAS'
  // Módulo 7: 'MOD_7_FISCAL' | 'MOD_7_COMPRAS_GASTOS'
  const [vistaModulo, setVistaModulo] = useState(
    esModulo7Fiscal ? 'MOD_7_FISCAL' : 'MOD_6_PROPUESTAS'
  );

  useEffect(() => {
    if (modoModulo === 'FISCAL' || initialTab === 'fiscal') {
      setVistaModulo('MOD_7_FISCAL');
    } else {
      setVistaModulo('MOD_6_PROPUESTAS');
    }
  }, [modoModulo, initialTab]);

  const [presupuestos, setPresupuestos] = useState([]);
  const [documentosCorp, setDocumentosCorp] = useState([]);
  const [transaccionesGastos, setTransaccionesGastos] = useState([]);
  const [ordenesTrabajo, setOrdenesTrabajo] = useState([]);
  const [sedes, setSedes] = useState([]);
  const [catalogoAPU, setCatalogoAPU] = useState([]);
  const [usuariosFirmantes, setUsuariosFirmantes] = useState([]);
  const [tesoreria, setTesoreria] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [notificacion, setNotificacion] = useState('');
  const [busqueda, setBusqueda] = useState('');

  // Control de Impresión PDF Oficial
  const [modoImpresionPDF, setModoImpresionPDF] = useState('PROPUESTA');
  const [presupuestoParaImprimir, setPresupuestoParaImprimir] = useState(null);
  const [documentoParaImprimir, setDocumentoParaImprimir] = useState(null);

  // ============================================================================
  // ESTADOS DE SUBIDA DE FIRMA DIGITAL Y CONTROL DE PERMISOS POR USUARIO
  // ============================================================================
  const [modalFirmasAbierto, setModalFirmasAbierto] = useState(false);
  const [modoCapturaFirma, setModoCapturaFirma] = useState('SUBIR_IMAGEN');
  const canvasFirmaRef = useRef(null);
  const [dibujandoFirma, setDibujandoFirma] = useState(false);

  // ============================================================================
  // ESTADOS DEL INVENTARIO / BASE DE DATOS PROPIA DE PARTIDAS (MÓDULO 6 - PESTAÑA 2)
  // ============================================================================
  const [busquedaInventarioPartidas, setBusquedaInventarioPartidas] = useState('');
  const [filtroCapituloInventario, setFiltroCapituloInventario] = useState('TODOS');
  const [modalPartidaBD, setModalPartidaBD] = useState(false);
  const [formPartidaBD, setFormPartidaBD] = useState({
    id: '',
    codigo: 'MAT-01',
    capitulo: 'CAPITULO I: SEÑALÉTICA E INFRAESTRUCTURA ARQUITECTÓNICA',
    subCapitulo: 'FABRICACION DE IDENTIFICACION NUMERICO DE PISOS EN ACERO INOXIDABLE',
    tituloPartida: '',
    descripcion: '',
    incluye: '',
    unidad: 'UND',
    precioUnitarioUSD: ''
  });

  const [modalBuscadorPartidasEnPresupuesto, setModalBuscadorPartidasEnPresupuesto] =
    useState(false);
  const [queryBuscadorModal, setQueryBuscadorModal] = useState('');

  // ============================================================================
  // ESTADOS DEL CONSTRUCTOR DE PROPUESTAS (MÓDULO 6 - PESTAÑA 1)
  // ============================================================================
  const [mostrarConstructorPropuesta, setMostrarConstructorPropuesta] = useState(false);
  const [modoEdicionCotizacion, setModoEdicionCotizacion] = useState(false);

  const [formCotizacion, setFormCotizacion] = useState({
    id: '',
    codigo: 'P001-CLI-112026',
    codigoCliente: 'CLI',
    titulo: '',
    sedeId: '',
    clienteNombre: '',
    clienteRif: 'J-',
    direccionFiscal: '',
    telefonoCliente: '',
    emailCliente: '',
    atencionA: '',
    fechaEmision: new Date().toISOString().slice(0, 10),
    monedaOferta: 'Dolares, Tasa BCV.',
    ordenCompraANombreDe: 'IGC INTEGRA, C.A',
    validezDias: '5 Dias.',
    tiempoProcura: '2 dias',
    tiempoEjecucion: '7 dias calendario',
    condicionPago: '70% Anticipo con la Orden de compra',
    aplicaIVA: false,
    porcentajeIVA: 16,
    estadoComercial: 'Borrador',
    firmanteId: 'ceo-deivy-melendez-oficial',
    firmanteNombre: 'Ing. Deivy Meléndez',
    firmanteCargo: 'Presidente / CEO — IGC INTEGRA, C.A.',
    firmanteEmail: 'deivy.melendez@igcintegra.com',
    items: []
  });

  const [itemAlcanceRapido, setItemAlcanceRapido] = useState({
    capitulo: 'CAPITULO I: SEÑALÉTICA E INFRAESTRUCTURA ARQUITECTÓNICA',
    subCapitulo: 'FABRICACION DE IDENTIFICACION NUMERICO DE PISOS EN ACERO INOXIDABLE',
    codigoPartida: 'MAT-01',
    tituloPartida: 'SUMINISTRO DE MATERIAL',
    descripcion: '',
    incluye: '',
    unidad: 'UND',
    cantidad: 1,
    precioUnitarioUSD: '',
    guardarEnBaseDatos: true
  });

  const [mostrarCalculadoraAPU, setMostrarCalculadoraAPU] = useState(false);
  const [calcAPU, setCalcAPU] = useState({
    costoMaterialesUSD: 0,
    costoEquiposHerramientasUSD: 0,
    horasHombre: 4,
    tarifaHoraUSD: 15,
    pctAdministracion: 15,
    pctUtilidad: 25
  });

  // ============================================================================
  // ESTADOS DE INFORMES TÉCNICOS Y CARTAS CORPORATIVAS (MÓDULO 6 - PESTAÑA 3)
  // ============================================================================
  const [mostrarEditorDocumento, setMostrarEditorDocumento] = useState(false);
  const [generandoInformeIA, setGenerandoInformeIA] = useState(false);
  const [formDocumento, setFormDocumento] = useState({
    id: '',
    codigoDocumento: 'CARTA-001-CLI-112026',
    tipoDocumento: 'CARTA_CORPORATIVA',
    fechaEmision: new Date().toISOString().slice(0, 10),
    sedeId: '',
    codigoCliente: 'CLI',
    clienteNombre: '',
    clienteRif: 'J-',
    direccionFiscal: '',
    telefonoCliente: '',
    emailCliente: '',
    atencionA: '',
    asunto: '',
    cuerpoTexto: '',
    conclusionesRecomendaciones: '',
    firmanteId: 'ceo-deivy-melendez-oficial',
    firmanteNombre: 'Ing. Deivy Meléndez',
    firmanteCargo: 'Presidente / CEO — IGC INTEGRA, C.A.',
    firmanteEmail: 'deivy.melendez@igcintegra.com',
    fotosAdjuntas: []
  });

  // ============================================================================
  // ESTADOS DEL MÓDULO 7: MULTI-FACTURACIÓN SENIAT POR TRABAJO + CONCILIACIÓN
  // ============================================================================
  const [modalFiscalSENIAT, setModalFiscalSENIAT] = useState({
    abierto: false,
    presupuesto: null,
    numeroFacturaFiscal: '',
    numeroControlSENIAT: '',
    fechaFacturacion: new Date().toISOString().slice(0, 10),
    conceptoTramo: 'Anticipo 50% Inicio de Obra',
    porcentajeTramo: 50,
    montoBaseTramoUSD: '',
    cobraIVA: false,
    aplicaIGTF: false,
    pctRetencionIVA: 75,
    comprobanteRetIVA: '',
    pctRetencionISLR: 2,
    comprobanteRetISLR: ''
  });

  const [modalConciliacion, setModalConciliacion] = useState({
    abierto: false,
    presupuesto: null,
    facturaId: null,
    numeroFactura: '',
    destinoCategoria: 'CAJA_USD',
    cuentaId: 'caja-principal-usd',
    moneda: 'USD',
    montoNetoUSD: 0,
    concepto: ''
  });

  // Modal para registrar Compra / Gasto Operativo con o sin Factura desde el Módulo 7
  const [modalGastoFiscal, setModalGastoFiscal] = useState(false);
  const [formGastoFiscal, setFormGastoFiscal] = useState({
    tipo: 'EGRESO',
    categoria: 'Compra de Materiales, Repuestos e Insumos',
    concepto: '',
    proveedor: '',
    rifProveedor: '',
    moneda: 'USD',
    montoOriginal: '',
    origenTipoCuenta: 'CAJA_USD',
    cuentaId: 'caja-principal-usd',
    otId: '',
    tieneFacturaFiscal: true,
    numeroFacturaFiscal: '',
    numeroControlSENIAT: '',
    ivaFacturaUSD: ''
  });

  useEffect(() => {
    cargarTodoElPortal();
  }, [sedeActivaId]);

  const mostrarAlerta = (texto) => {
    setNotificacion(texto);
    setTimeout(() => setNotificacion(''), 4200);
  };

  const ejecutarLogAuditoria = async (datos) => {
    if (typeof registrarAuditoriaBorrado === 'function') {
      await registrarAuditoriaBorrado({ ...datos, usuario: usuarioActivo });
    } else if (typeof window !== 'undefined' && typeof window.registrarAuditoriaIGC === 'function') {
      await window.registrarAuditoriaIGC({ ...datos, usuario: usuarioActivo });
    }
  };

  const cargarTodoElPortal = async () => {
    setCargando(true);
    try {
      const [
        listaBudgets,
        listaDocs,
        listaZonas,
        listaCat,
        dataTes,
        listaFirmantes,
        listaTrx
      ] = await Promise.all([
        getBudgets(),
        getCorporateDocuments(),
        getZones(),
        getMasterCatalog(),
        getTreasuryData(),
        getAuthorizedSigners(),
        getTransactions()
      ]);

      const otsLocales = JSON.parse(localStorage.getItem('igc_workorders_cache') || '[]');
      setOrdenesTrabajo(Array.isArray(otsLocales) ? otsLocales : []);
      setPresupuestos(Array.isArray(listaBudgets) ? listaBudgets : []);
      setDocumentosCorp(Array.isArray(listaDocs) ? listaDocs : []);
      setTransaccionesGastos(Array.isArray(listaTrx) ? listaTrx : []);

      const sedesPrincipales = (Array.isArray(listaZonas) ? listaZonas : []).filter(
        (z) => !z.parentId || z.parentId === 'ROOT' || z.tipo === 'SEDE'
      );
      setSedes(sedesPrincipales);
      setCatalogoAPU(Array.isArray(listaCat) ? listaCat : []);
      setTesoreria(dataTes);
      setUsuariosFirmantes(Array.isArray(listaFirmantes) ? listaFirmantes : []);
    } catch (error) {
      console.error('Error cargando portal comercial y documental:', error);
    } finally {
      setCargando(false);
    }
  };

  const esCEO =
    usuarioActivo?.rol === 'CEO' ||
    usuarioActivo?.email?.toLowerCase() === 'deivy.melendez@igcintegra.com' ||
    usuarioActivo?.email?.toLowerCase() === 'presidencia@igcintegra.com';

  const perfilUsuarioConectado =
    usuariosFirmantes.find(
      (u) =>
        u.id === usuarioActivo?.id ||
        (usuarioActivo?.email &&
          u.email?.toLowerCase() === usuarioActivo.email.toLowerCase())
    ) ||
    usuariosFirmantes[0] || {
      id: 'ceo-deivy-melendez-oficial',
      nombre: 'Ing. Deivy Meléndez',
      cargo: 'Presidente / CEO',
      email: 'deivy.melendez@igcintegra.com',
      rol: 'CEO',
      permisoFirma: true,
      firmaImagenBase64: ''
    };

  const tienePermisoDeSubirFirma = esCEO || Boolean(perfilUsuarioConectado?.permisoFirma);

  const firmantesConPermiso = usuariosFirmantes.filter(
    (u) =>
      u.permisoFirma ||
      u.rol === 'CEO' ||
      u.email?.toLowerCase() === 'deivy.melendez@igcintegra.com'
  );

  const obtenerFirmaImagenDocumento = (docOFerta) => {
    if (docOFerta?.firmaImagenBase64) return docOFerta.firmaImagenBase64;
    const firmante = usuariosFirmantes.find(
      (u) =>
        u.id === docOFerta?.firmanteId ||
        (docOFerta?.firmanteEmail &&
          u.email?.toLowerCase() === docOFerta.firmanteEmail.toLowerCase()) ||
        (docOFerta?.firmanteNombre &&
          u.nombre?.toLowerCase() === docOFerta.firmanteNombre.toLowerCase())
    );
    return firmante?.firmaImagenBase64 || localStorage.getItem('igc_firma_ceo_base64') || '';
  };

  // ============================================================================
  // MANEJADORES DE SUBIDA DE FIRMA DIGITAL
  // ============================================================================
  const manejarSubidaImagenFirma = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = async () => {
        const canvas = document.createElement('canvas');
        const maxW = 420;
        const scale = img.width > maxW ? maxW / img.width : 1;
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const base64Firma = canvas.toDataURL('image/png');

        const nuevaLista = await saveUserSignature(
          perfilUsuarioConectado.id,
          perfilUsuarioConectado.email,
          base64Firma
        );
        setUsuariosFirmantes(nuevaLista);
        mostrarAlerta('✒️ Tu firma digital fue cargada y vinculada a tus documentos oficiales.');
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };

  const iniciarTrazoPizarraFirma = (e) => {
    const canvas = canvasFirmaRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = (e.touches ? e.touches[0].clientX : e.clientX) - rect.left;
    const y = (e.touches ? e.touches[0].clientY : e.clientY) - rect.top;
    const ctx = canvas.getContext('2d');
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#0f172a';
    setDibujandoFirma(true);
  };

  const moverTrazoPizarraFirma = (e) => {
    if (!dibujandoFirma) return;
    if (e.cancelable) e.preventDefault();
    const canvas = canvasFirmaRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = (e.touches ? e.touches[0].clientX : e.clientX) - rect.left;
    const y = (e.touches ? e.touches[0].clientY : e.clientY) - rect.top;
    const ctx = canvas.getContext('2d');
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const finalizarTrazoPizarraFirma = () => {
    setDibujandoFirma(false);
  };

  const limpiarCanvasMiFirma = () => {
    const canvas = canvasFirmaRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const guardarFirmaDesdePizarra = async () => {
    const canvas = canvasFirmaRef.current;
    if (!canvas) return;
    const base64Firma = canvas.toDataURL('image/png');
    const nuevaLista = await saveUserSignature(
      perfilUsuarioConectado.id,
      perfilUsuarioConectado.email,
      base64Firma
    );
    setUsuariosFirmantes(nuevaLista);
    mostrarAlerta('✒️ Firma trazada en pantalla y guardada en tu perfil autorizado.');
  };

  const eliminarMiFirmaGuardada = async () => {
    const nuevaLista = await saveUserSignature(
      perfilUsuarioConectado.id,
      perfilUsuarioConectado.email,
      ''
    );
    setUsuariosFirmantes(nuevaLista);
    mostrarAlerta('Firma en imagen retirada (se usará la firma vectorial por defecto).');
  };

  // ============================================================================
  // AUTOCOMPLETADO DE SEDE PRINCIPAL (SIN RE-CREAR SEDES BORRADAS)
  // ============================================================================
  const generarCodigoOfertaOficial = (
    codigoCli = 'CLI',
    fechaISO = '',
    listaActual = presupuestos
  ) => {
    const f = fechaISO ? new Date(`${fechaISO}T12:00:00`) : new Date();
    const mes = String(f.getMonth() + 1).padStart(2, '0');
    const anio = f.getFullYear();
    const corr = String((Array.isArray(listaActual) ? listaActual.length : 0) + 1).padStart(3, '0');
    const abrev = String(codigoCli || 'IGC').trim().toUpperCase();
    return `P${corr}-${abrev}-${mes}${anio}`;
  };

  const aplicarDatosPorDefectoDeSede = (idSedeSeleccionada, modoEdicion = false) => {
    const sedeObj = sedes.find((s) => s.id === idSedeSeleccionada);
    if (!sedeObj) return;

    const codCli = (sedeObj.codigo || 'CLI').toUpperCase();
    const nuevoNumOferta = modoEdicion
      ? formCotizacion.codigo
      : generarCodigoOfertaOficial(codCli, formCotizacion.fechaEmision, presupuestos);

    setFormCotizacion((prev) => ({
      ...prev,
      sedeId: sedeObj.id,
      codigoCliente: codCli,
      codigo: nuevoNumOferta,
      clienteNombre: (sedeObj.nombre || '').toUpperCase(),
      clienteRif: sedeObj.rifCliente || 'J-00000000-0',
      direccionFiscal: sedeObj.direccionFiscal || 'Caracas, Distrito Capital',
      telefonoCliente: sedeObj.telefonoCliente || '0212-0000000',
      emailCliente: sedeObj.emailCliente || '',
      atencionA: sedeObj.atencionContacto || 'Gerencia de Ingeniería y Mantenimiento'
    }));
  };

  // Solo actualiza la sede si ya existe en el Módulo 2 (no revive sedes borradas)
  const sincronizarDatosClienteConSedeExistente = async (datos) => {
    try {
      const sedeExistente = sedes.find((s) => s.id === datos.sedeId);
      if (sedeExistente) {
        await updateZone(sedeExistente.id, {
          nombre: datos.clienteNombre.toUpperCase(),
          codigo: datos.codigoCliente.toUpperCase(),
          rifCliente: datos.clienteRif,
          direccionFiscal: datos.direccionFiscal,
          telefonoCliente: datos.telefonoCliente,
          emailCliente: datos.emailCliente,
          atencionContacto: datos.atencionA
        });
      }
    } catch (e) {
      console.warn('Sincronización de ficha fiscal de sede:', e);
    }
  };

  // ============================================================================
  // AGRUPADOR JERÁRQUICO POR CAPÍTULOS Y SUB-CAPÍTULOS
  // ============================================================================
  const agruparPartidasPorCapituloYSubCapitulo = (items = []) => {
    const mapa = new Map();
    items.forEach((it) => {
      const cap = (it.capitulo || '').trim().toUpperCase();
      const sub = (
        it.subCapitulo ||
        formCotizacion.titulo ||
        'ALCANCE GENERAL DE LA OFERTA'
      )
        .trim()
        .toUpperCase();
      const clave = `${cap}||${sub}`;
      if (!mapa.has(clave)) {
        mapa.set(clave, {
          capitulo: cap,
          nombreSubCapitulo: sub,
          partidas: []
        });
      }
      mapa.get(clave).partidas.push(it);
    });

    const letras = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
    const grupos = [];
    let indice = 0;

    for (const valor of mapa.values()) {
      const subtotalSeccion = valor.partidas.reduce(
        (acc, p) => acc + (Number(p.cantidad) || 0) * (Number(p.precioUnitarioUSD) || 0),
        0
      );
      grupos.push({
        letra: letras[indice] || String(indice + 1),
        capitulo: valor.capitulo,
        nombreSubCapitulo: valor.nombreSubCapitulo,
        partidas: valor.partidas,
        subtotalSeccion
      });
      indice++;
    }

    return grupos;
  };

  // ============================================================================
  // GESTIÓN DE LA BASE DE DATOS PROPIA DE PARTIDAS
  // ============================================================================
  const capitulosUnicosBD = Array.from(
    new Set(catalogoAPU.map((c) => (c.capitulo || 'CAPITULO I: GENERAL').toUpperCase()))
  );

  const partidasBDFiltradas = catalogoAPU.filter((p) => {
    if (
      filtroCapituloInventario !== 'TODOS' &&
      (p.capitulo || '').toUpperCase() !== filtroCapituloInventario
    ) {
      return false;
    }
    if (busquedaInventarioPartidas.trim() !== '') {
      const txt = `${p.codigo} ${p.capitulo || ''} ${p.subCapitulo || ''} ${
        p.tituloPartida || ''
      } ${p.descripcion || ''} ${p.incluye || ''}`.toLowerCase();
      return txt.includes(busquedaInventarioPartidas.toLowerCase());
    }
    return true;
  });

  const guardarPartidaEnBaseDatos = async (e) => {
    e.preventDefault();
    if (!formPartidaBD.descripcion.trim() || !formPartidaBD.codigo.trim()) {
      toast.error('El Código y la Descripción de la partida son obligatorios.');
      return;
    }

    await saveMasterCatalogItem(formPartidaBD);
    setModalPartidaBD(false);
    await cargarTodoElPortal();
    mostrarAlerta(
      `Partida "${formPartidaBD.codigo}" guardada en tu Base de Datos Maestra de Partidas.`
    );
  };

  const seleccionarPartidaDeBaseDatosParaOferta = (itemBD, agregarDirecto = false) => {
    const cargado = {
      capitulo: itemBD.capitulo || itemAlcanceRapido.capitulo,
      subCapitulo: itemBD.subCapitulo || itemBD.capitulo || itemAlcanceRapido.subCapitulo,
      codigoPartida: itemBD.codigo || 'MAT-01',
      tituloPartida: itemBD.tituloPartida || '',
      descripcion: itemBD.descripcion || '',
      incluye: itemBD.incluye || '',
      unidad: itemBD.unidad || 'UND',
      cantidad: 1,
      precioUnitarioUSD: Number(itemBD.precioUnitarioUSD) || 0,
      guardarEnBaseDatos: false
    };

    if (agregarDirecto) {
      const nuevaPartida = {
        id: 'item-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
        capitulo: cargado.capitulo.toUpperCase(),
        subCapitulo: cargado.subCapitulo.toUpperCase(),
        codigo: cargado.codigoPartida.toUpperCase(),
        tituloPartida: cargado.tituloPartida.toUpperCase(),
        descripcion: cargado.descripcion.toUpperCase(),
        incluye: cargado.incluye.toUpperCase(),
        unidad: cargado.unidad,
        cantidad: 1,
        precioUnitarioUSD: cargado.precioUnitarioUSD,
        totalUSD: cargado.precioUnitarioUSD
      };
      setFormCotizacion((prev) => ({
        ...prev,
        items: [...(prev.items || []), nuevaPartida]
      }));
      mostrarAlerta(`Partida "${nuevaPartida.codigo}" agregada directamente al presupuesto.`);
    } else {
      setItemAlcanceRapido(cargado);
      setModalBuscadorPartidasEnPresupuesto(false);
      mostrarAlerta(
        `Partida "${cargado.codigoPartida}" cargada en el editor (ajusta la cantidad y pulsa Agregar).`
      );
    }
  };

  // ============================================================================
  // MANEJADORES DE PROPUESTAS COMERCIALES (MÓDULO 6)
  // ============================================================================
  const abrirNuevaPropuestaOficial = () => {
    setModoEdicionCotizacion(false);
    const sedePorDefecto =
      sedeActivaId !== 'TODAS'
        ? sedes.find((s) => s.id === sedeActivaId) || sedes[0]
        : sedes[0];

    const codCli = (sedePorDefecto?.codigo || 'CLI').toUpperCase();
    const hoyISO = new Date().toISOString().slice(0, 10);

    setFormCotizacion({
      id: '',
      codigo: generarCodigoOfertaOficial(codCli, hoyISO, presupuestos),
      codigoCliente: codCli,
      titulo: '',
      sedeId: sedePorDefecto?.id || '',
      clienteNombre: (sedePorDefecto?.nombre || '').toUpperCase(),
      clienteRif: sedePorDefecto?.rifCliente || 'J-',
      direccionFiscal: sedePorDefecto?.direccionFiscal || '',
      telefonoCliente: sedePorDefecto?.telefonoCliente || '',
      emailCliente: sedePorDefecto?.emailCliente || '',
      atencionA: sedePorDefecto?.atencionContacto || '',
      fechaEmision: hoyISO,
      monedaOferta: 'Dolares, Tasa BCV.',
      ordenCompraANombreDe: 'IGC INTEGRA, C.A',
      validezDias: '5 Dias.',
      tiempoProcura: '2 dias',
      tiempoEjecucion: '7 dias calendario',
      condicionPago: '70% Anticipo con la Orden de compra',
      aplicaIVA: false,
      porcentajeIVA: 16,
      estadoComercial: 'Borrador',
      firmanteId: perfilUsuarioConectado.id,
      firmanteNombre: perfilUsuarioConectado.nombre || 'Ing. Deivy Meléndez',
      firmanteCargo: `${perfilUsuarioConectado.cargo || 'Presidente / CEO'} — IGC INTEGRA, C.A.`,
      firmanteEmail: perfilUsuarioConectado.email || 'deivy.melendez@igcintegra.com',
      items: []
    });

    setMostrarConstructorPropuesta(true);
  };

  const abrirEditarPropuesta = (b) => {
    setModoEdicionCotizacion(true);
    setFormCotizacion({
      id: b.id,
      codigo: b.codigo || b.code || 'P001-CLI-112026',
      codigoCliente: b.codigoCliente || 'CLI',
      titulo: b.titulo || b.title || '',
      sedeId: b.sedeId || b.zoneId || '',
      clienteNombre: b.clienteNombre || b.clientName || '',
      clienteRif: b.clienteRif || 'J-',
      direccionFiscal: b.direccionFiscal || '',
      telefonoCliente: b.telefonoCliente || '',
      emailCliente: b.emailCliente || '',
      atencionA: b.atencionA || '',
      fechaEmision: b.fechaEmision || new Date().toISOString().slice(0, 10),
      monedaOferta: b.monedaOferta || 'Dolares, Tasa BCV.',
      ordenCompraANombreDe: b.ordenCompraANombreDe || 'IGC INTEGRA, C.A',
      validezDias: b.validezDias || '5 Dias.',
      tiempoProcura: b.tiempoProcura || '2 dias',
      tiempoEjecucion: b.tiempoEjecucion || '7 dias calendario',
      condicionPago: b.condicionPago || '70% Anticipo con la Orden de compra',
      aplicaIVA: Boolean(b.aplicaIVA),
      porcentajeIVA: Number(b.porcentajeIVA ?? 16),
      estadoComercial: b.estadoComercial || b.status || 'Borrador',
      firmanteId: b.firmanteId || 'ceo-deivy-melendez-oficial',
      firmanteNombre: b.firmanteNombre || 'Ing. Deivy Meléndez',
      firmanteCargo: b.firmanteCargo || 'Presidente / CEO — IGC INTEGRA, C.A.',
      firmanteEmail: b.firmanteEmail || 'deivy.melendez@igcintegra.com',
      items: Array.isArray(b.items) ? b.items : []
    });
    setMostrarConstructorPropuesta(true);
  };

  const aplicarPrecioCalculadoraAPU = () => {
    const mat = Number(calcAPU.costoMaterialesUSD) || 0;
    const eq = Number(calcAPU.costoEquiposHerramientasUSD) || 0;
    const mo = (Number(calcAPU.horasHombre) || 0) * (Number(calcAPU.tarifaHoraUSD) || 0);
    const costoDirecto = mat + eq + mo;
    const admin = costoDirecto * ((Number(calcAPU.pctAdministracion) || 0) / 100);
    const subtotalConAdmin = costoDirecto + admin;
    const utilidad = subtotalConAdmin * ((Number(calcAPU.pctUtilidad) || 0) / 100);
    const precioUnitarioFinal = Number((subtotalConAdmin + utilidad).toFixed(2));

    setItemAlcanceRapido((prev) => ({
      ...prev,
      precioUnitarioUSD: precioUnitarioFinal
    }));
    setMostrarCalculadoraAPU(false);
    mostrarAlerta(`Precio Unitario APU calculado: $${precioUnitarioFinal.toFixed(2)} US$.`);
  };

  const agregarPartidaAlPresupuesto = async () => {
    if (!itemAlcanceRapido.descripcion.trim() && !itemAlcanceRapido.tituloPartida.trim()) {
      toast.error('Ingresa la descripción de la partida para agregarla al capítulo.');
      return;
    }

    const cant = Math.max(0.01, Number(itemAlcanceRapido.cantidad) || 1);
    const pu = Math.max(0, Number(itemAlcanceRapido.precioUnitarioUSD) || 0);
    const totalItem = Number((cant * pu).toFixed(2));

    const nuevaPartida = {
      id: 'item-' + Date.now(),
      capitulo: (itemAlcanceRapido.capitulo || 'CAPITULO I: GENERAL').trim().toUpperCase(),
      subCapitulo: (
        itemAlcanceRapido.subCapitulo.trim() ||
        formCotizacion.titulo ||
        'ALCANCE GENERAL'
      ).toUpperCase(),
      codigo:
        itemAlcanceRapido.codigoPartida.trim().toUpperCase() ||
        `IGC-0${(formCotizacion.items || []).length + 1}`,
      tituloPartida: itemAlcanceRapido.tituloPartida.trim().toUpperCase(),
      descripcion: itemAlcanceRapido.descripcion.trim().toUpperCase(),
      incluye: itemAlcanceRapido.incluye.trim().toUpperCase(),
      unidad: itemAlcanceRapido.unidad || 'UND',
      cantidad: cant,
      precioUnitarioUSD: pu,
      totalUSD: totalItem
    };

    setFormCotizacion((prev) => ({
      ...prev,
      items: [...(prev.items || []), nuevaPartida]
    }));

    if (itemAlcanceRapido.guardarEnBaseDatos) {
      const guardado = await saveMasterCatalogItem({
        codigo: nuevaPartida.codigo,
        capitulo: nuevaPartida.capitulo,
        subCapitulo: nuevaPartida.subCapitulo,
        tituloPartida: nuevaPartida.tituloPartida,
        descripcion: nuevaPartida.descripcion,
        incluye: nuevaPartida.incluye,
        unidad: nuevaPartida.unidad,
        precioUnitarioUSD: nuevaPartida.precioUnitarioUSD
      });
      setCatalogoAPU((prev) => [
        guardado,
        ...prev.filter((x) => x.id !== guardado.id && x.codigo !== guardado.codigo)
      ]);
    }

    setItemAlcanceRapido((prev) => ({
      ...prev,
      codigoPartida: `IGC-0${(formCotizacion.items || []).length + 2}`,
      tituloPartida: '',
      descripcion: '',
      incluye: '',
      cantidad: 1,
      precioUnitarioUSD: ''
    }));
  };

  const subtotalCotizacionUSD = (formCotizacion.items || []).reduce(
    (acc, it) => acc + (Number(it.cantidad) || 0) * (Number(it.precioUnitarioUSD) || 0),
    0
  );
  const ivaCotizacionUSD = formCotizacion.aplicaIVA
    ? subtotalCotizacionUSD * ((Number(formCotizacion.porcentajeIVA) || 16) / 100)
    : 0;
  const totalGeneralCotizacionUSD = subtotalCotizacionUSD + ivaCotizacionUSD;

  const guardarCotizacionCompleta = async (e) => {
    e.preventDefault();
    if (!formCotizacion.clienteNombre.trim()) {
      toast.error('Ingresa el nombre del Cliente.');
      return;
    }

    await sincronizarDatosClienteConSedeExistente(formCotizacion);

    const payload = {
      ...formCotizacion,
      code: formCotizacion.codigo,
      title:
        formCotizacion.titulo ||
        formCotizacion.items?.[0]?.subCapitulo ||
        'PROPUESTA TÉCNICO COMERCIAL',
      clientName: formCotizacion.clienteNombre,
      zoneId: formCotizacion.sedeId,
      status: formCotizacion.estadoComercial,
      subtotalUSD: Number(subtotalCotizacionUSD.toFixed(2)),
      ivaUSD: Number(ivaCotizacionUSD.toFixed(2)),
      totalUSD: Number(totalGeneralCotizacionUSD.toFixed(2)),
      totalAmount: Number(totalGeneralCotizacionUSD.toFixed(2)),
      updatedAt: new Date().toISOString()
    };

    try {
      if (modoEdicionCotizacion && formCotizacion.id) {
        await updateBudget(formCotizacion.id, payload);
        mostrarAlerta(`Propuesta ${payload.codigo} actualizada.`);
      } else {
        await createBudget({
          ...payload,
          estadoOT: 'Sin OT'
        });
        mostrarAlerta(`Propuesta ${payload.codigo} guardada.`);
      }
      setMostrarConstructorPropuesta(false);
      await cargarTodoElPortal();
    } catch (err) {
      console.error('Error guardando propuesta:', err);
    }
  };

  const eliminarPropuestaIndividual = async (b) => {
    if (
      !window.confirm(
        `¿Seguro que deseas eliminar definitivamente la propuesta ${b.codigo || b.code} (${
          b.clienteNombre
        })?`
      )
    ) {
      return;
    }

    await deleteBudget(b.id);
    await ejecutarLogAuditoria({
      modulo: 'Módulo 6 - Gestión Comercial (APU)',
      tipoRegistro: 'Propuesta Comercial Eliminada',
      codigo: b.codigo || b.code || b.id,
      nombre: `${b.clienteNombre} — ${b.titulo || 'Propuesta'}`,
      detalle: `Monto: $${Number(b.totalUSD || b.subtotalUSD || 0).toFixed(2)} USD`
    });

    await cargarTodoElPortal();
    mostrarAlerta(`🗑️ Propuesta ${b.codigo || b.code} eliminada definitivamente.`);
  };

  const imprimirPropuestaOficialPDF = (presupuesto) => {
    setModoImpresionPDF('PROPUESTA');
    setPresupuestoParaImprimir(presupuesto);
    setTimeout(() => {
      window.print();
    }, 220);
  };

  // ============================================================================
  // MANEJADORES DE INFORMES Y CARTAS CORPORATIVAS (CON BORRADO 🗑️)
  // ============================================================================
  const abrirNuevoDocumentoCorporativo = (tipo = 'CARTA_CORPORATIVA') => {
    const sedePorDefecto =
      sedeActivaId !== 'TODAS'
        ? sedes.find((s) => s.id === sedeActivaId) || sedes[0]
        : sedes[0];

    const codCli = (sedePorDefecto?.codigo || 'CLI').toUpperCase();
    const prefijo = tipo === 'INFORME_TECNICO' ? 'INF' : 'CARTA';
    const f = new Date();
    const mesAnio = `${String(f.getMonth() + 1).padStart(2, '0')}${f.getFullYear()}`;
    const corr = String(documentosCorp.length + 1).padStart(3, '0');

    setFormDocumento({
      id: '',
      codigoDocumento: `${prefijo}-${corr}-${codCli}-${mesAnio}`,
      tipoDocumento: tipo,
      fechaEmision: f.toISOString().slice(0, 10),
      sedeId: sedePorDefecto?.id || '',
      codigoCliente: codCli,
      clienteNombre: (sedePorDefecto?.nombre || '').toUpperCase(),
      clienteRif: sedePorDefecto?.rifCliente || 'J-',
      direccionFiscal: sedePorDefecto?.direccionFiscal || '',
      telefonoCliente: sedePorDefecto?.telefonoCliente || '',
      emailCliente: sedePorDefecto?.emailCliente || '',
      atencionA: sedePorDefecto?.atencionContacto || '',
      asunto:
        tipo === 'INFORME_TECNICO'
          ? 'INFORME TÉCNICO DE INSPECCIÓN Y DIAGNÓSTICO DE INGENIERÍA'
          : 'COMUNICACIÓN CORPORATIVA Y ENTREGA FORMAL DE REQUERIMIENTO',
      cuerpoTexto: '',
      conclusionesRecomendaciones: '',
      firmanteId: perfilUsuarioConectado.id,
      firmanteNombre: perfilUsuarioConectado.nombre || 'Ing. Deivy Meléndez',
      firmanteCargo: `${perfilUsuarioConectado.cargo || 'Presidente / CEO'} — IGC INTEGRA, C.A.`,
      firmanteEmail: perfilUsuarioConectado.email || 'deivy.melendez@igcintegra.com',
      fotosAdjuntas: []
    });
    setMostrarEditorDocumento(true);
  };

  const redactarInformeConIA = async () => {
    if (!formDocumento.asunto.trim()) {
      toast.error('Escribe primero el Asunto o motivo técnico para que la IA redacte el contenido.');
      return;
    }
    setGenerandoInformeIA(true);
    try {
      const resIA = await generateTechnicalDiagnosis({
        equipoNombre: formDocumento.clienteNombre || 'Institución Hospitalaria',
        equipoClasificacion: 'Ingeniería Hospitalaria NFPA 99 / Infraestructura',
        fallaReportada: formDocumento.asunto,
        tipoMantenimiento: formDocumento.tipoDocumento
      });

      setFormDocumento((prev) => ({
        ...prev,
        cuerpoTexto: `1. DIAGNÓSTICO Y SITUACIÓN ENCONTRADA:\n${resIA.diagnosticoCausaRaiz}\n\n2. PROCEDIMIENTO TÉCNICO APLICADO / PROPUESTO:\n${resIA.protocoloIntervencion}`,
        conclusionesRecomendaciones: `Normativa de referencia: ${resIA.normativaAplicable}. Se recomienda ejecutar las acciones correctivas/preventivas descritas para garantizar la continuidad operativa de ${prev.clienteNombre}.`
      }));
      mostrarAlerta('Contenido técnico redactado con IA bajo norma NFPA 99 / COVENIN.');
    } catch (e) {
      console.error(e);
    } finally {
      setGenerandoInformeIA(false);
    }
  };

  const guardarInformeOCarta = async (e) => {
    e.preventDefault();
    if (!formDocumento.asunto.trim()) {
      toast.error('Ingresa el Asunto del documento.');
      return;
    }

    await sincronizarDatosClienteConSedeExistente(formDocumento);
    const guardado = await saveCorporateDocument(formDocumento);
    setMostrarEditorDocumento(false);
    await cargarTodoElPortal();
    mostrarAlerta(`Documento ${guardado.codigoDocumento} guardado.`);
  };

  const eliminarDocumentoCorporativoIndividual = async (docItem) => {
    if (
      !window.confirm(
        `¿Seguro que deseas eliminar el documento ${docItem.codigoDocumento} (${docItem.asunto})?`
      )
    ) {
      return;
    }

    await deleteCorporateDocument(docItem.id);
    await ejecutarLogAuditoria({
      modulo: 'Módulo 6 - Informes y Cartas Corporativas',
      tipoRegistro: 'Documento Corporativo Eliminado',
      codigo: docItem.codigoDocumento,
      nombre: docItem.asunto,
      detalle: `Cliente: ${docItem.clienteNombre}`
    });

    await cargarTodoElPortal();
    mostrarAlerta(`🗑️ Documento ${docItem.codigoDocumento} eliminado definitivamente.`);
  };

  const imprimirDocumentoCorporativoPDF = (docItem) => {
    setModoImpresionPDF('DOCUMENTO_CORP');
    setDocumentoParaImprimir(docItem);
    setTimeout(() => {
      window.print();
    }, 220);
  };

  // ============================================================================
  // MANEJADORES DEL MÓDULO 7: MULTI-FACTURACIÓN SENIAT, LIBRO DE GASTOS Y CONCILIACIÓN
  // ============================================================================
  const obtenerEstadoRealOT = (presupuesto) => {
    const otVinculada = ordenesTrabajo.find(
      (ot) =>
        ot.presupuestoOrigenId === presupuesto.id ||
        (presupuesto.workOrderId && ot.id === presupuesto.workOrderId) ||
        (ot.presupuestoCodigo &&
          (ot.presupuestoCodigo === presupuesto.codigo ||
            ot.presupuestoCodigo === presupuesto.code))
    );

    if (otVinculada) {
      const est = String(otVinculada.estado || otVinculada.status || '').toLowerCase();
      if (est.includes('terminad') || est.includes('ejecutad') || otVinculada.avancePct === 100) {
        return {
          etiqueta: '✅ Ejecutado (Con Acta)',
          folioOT: otVinculada.folio,
          color: '#065f46',
          bg: '#dcfce7',
          borde: '#10b981'
        };
      }
      if (est.includes('material') || est.includes('espera') || est.includes('paraliza')) {
        return {
          etiqueta: '⏸️ Paralizado (Espera Material)',
          folioOT: otVinculada.folio,
          color: '#92400e',
          bg: '#fef3c7',
          borde: '#f59e0b'
        };
      }
      return {
        etiqueta: `⚙️ En Ejecución (${otVinculada.avancePct || 0}%)`,
        folioOT: otVinculada.folio,
        color: '#0369a1',
        bg: '#e0f2fe',
        borde: '#0284c7'
      };
    }

    return {
      etiqueta: 'Sin OT Asignada',
      folioOT: null,
      color: '#64748b',
      bg: '#f1f5f9',
      borde: '#cbd5e1'
    };
  };

  const cambiarEstadoComercialDirecto = async (presupuesto, nuevoEstadoComercial) => {
    await updateBudget(presupuesto.id, {
      estadoComercial: nuevoEstadoComercial,
      status: nuevoEstadoComercial
    });
    await cargarTodoElPortal();
    mostrarAlerta(
      `Estado Comercial de ${presupuesto.codigo} actualizado a "${nuevoEstadoComercial}".`
    );
  };

  // Abrir gestor de Múltiples Facturas (Anticipos, Cortes, Finiquitos) de un Presupuesto
  const abrirModalLiquidacionSENIAT = (b) => {
    const facturasPrevias = obtenerFacturasNormalizadasDePresupuesto(b);
    const totalPresupuesto = Number(b.subtotalUSD || b.totalUSD || 0);
    const totalYaFacturado = facturasPrevias.reduce(
      (acc, f) => acc + Number(f.montoBaseUSD || 0),
      0
    );
    const saldoPendienteFacturar = Math.max(
      0,
      Number((totalPresupuesto - totalYaFacturado).toFixed(2))
    );
    const corrFac = facturasPrevias.length + 1;

    setModalFiscalSENIAT({
      abierto: true,
      presupuesto: { ...b, facturasEmitidas: facturasPrevias },
      numeroFacturaFiscal: `FAC-000${presupuestos.length + 100 + corrFac}`,
      numeroControlSENIAT: `00-0045${presupuestos.length + 10 + corrFac}`,
      fechaFacturacion: new Date().toISOString().slice(0, 10),
      conceptoTramo:
        facturasPrevias.length === 0
          ? 'Anticipo 50% con Orden de Compra'
          : 'Facturación de Avance / Finiquito',
      porcentajeTramo:
        totalPresupuesto > 0 && saldoPendienteFacturar > 0
          ? Math.round((saldoPendienteFacturar / totalPresupuesto) * 100)
          : 50,
      montoBaseTramoUSD:
        saldoPendienteFacturar > 0 ? saldoPendienteFacturar : totalPresupuesto,
      cobraIVA: Boolean(b.aplicaIVA),
      aplicaIGTF: false,
      pctRetencionIVA: 75,
      comprobanteRetIVA: `IVA-${new Date().toISOString().slice(0, 7).replace('-', '')}-00${corrFac}`,
      pctRetencionISLR: 2,
      comprobanteRetISLR: `ISLR-${new Date().toISOString().slice(0, 7).replace('-', '')}-00${corrFac}`
    });
  };

  // Agregar una nueva Factura (Anticipo, Avance o Cierre) al Presupuesto
  const agregarFacturaAlPresupuesto = async (e) => {
    e.preventDefault();
    const b = modalFiscalSENIAT.presupuesto;
    if (!b || !modalFiscalSENIAT.numeroFacturaFiscal.trim()) return;

    const baseImponible = Number(modalFiscalSENIAT.montoBaseTramoUSD) || 0;
    if (baseImponible <= 0) {
      toast.error('Ingresa un monto base válido mayor a $0.00 para emitir la factura.');
      return;
    }

    const ivaMonto = modalFiscalSENIAT.cobraIVA
      ? Number((baseImponible * 0.16).toFixed(2))
      : 0;
    const igtfMonto = modalFiscalSENIAT.aplicaIGTF
      ? Number(((baseImponible + ivaMonto) * 0.03).toFixed(2))
      : 0;
    const totalFactura = Number((baseImponible + ivaMonto + igtfMonto).toFixed(2));

    const retencionIVAMonto = Number(
      (ivaMonto * ((Number(modalFiscalSENIAT.pctRetencionIVA) || 0) / 100)).toFixed(2)
    );
    const retencionISLRMonto = Number(
      (baseImponible * ((Number(modalFiscalSENIAT.pctRetencionISLR) || 0) / 100)).toFixed(2)
    );
    const netoACobrar = Number(
      (totalFactura - retencionIVAMonto - retencionISLRMonto).toFixed(2)
    );

    const nuevaFacturaObj = {
      id: 'fac-' + Date.now(),
      numeroFacturaFiscal: modalFiscalSENIAT.numeroFacturaFiscal.trim().toUpperCase(),
      numeroControlSENIAT: modalFiscalSENIAT.numeroControlSENIAT.trim().toUpperCase(),
      fechaFacturacion: modalFiscalSENIAT.fechaFacturacion,
      conceptoTramo: modalFiscalSENIAT.conceptoTramo.trim() || 'Facturación Parcial',
      porcentajeTramo: Number(modalFiscalSENIAT.porcentajeTramo) || 100,
      montoBaseUSD: baseImponible,
      ivaUSD: ivaMonto,
      igtfUSD: igtfMonto,
      totalFacturaUSD: totalFactura,
      pctRetencionIVA: Number(modalFiscalSENIAT.pctRetencionIVA),
      retencionIVAUSD: retencionIVAMonto,
      comprobanteRetIVA: modalFiscalSENIAT.comprobanteRetIVA.trim(),
      pctRetencionISLR: Number(modalFiscalSENIAT.pctRetencionISLR),
      retencionISLRUSD: retencionISLRMonto,
      comprobanteRetISLR: modalFiscalSENIAT.comprobanteRetISLR.trim(),
      netoACobrarUSD: netoACobrar,
      conciliada: false,
      cuentaDestinoNombre: '',
      fechaConciliacion: ''
    };

    const facturasActuales = obtenerFacturasNormalizadasDePresupuesto(b);
    const nuevasFacturas = [...facturasActuales, nuevaFacturaObj];

    const sumaBaseFacturada = nuevasFacturas.reduce(
      (acc, f) => acc + Number(f.montoBaseUSD || 0),
      0
    );
    const sumaNetoTotal = nuevasFacturas.reduce(
      (acc, f) => acc + Number(f.netoACobrarUSD || 0),
      0
    );
    const sumaRetIVA = nuevasFacturas.reduce(
      (acc, f) => acc + Number(f.retencionIVAUSD || 0),
      0
    );
    const sumaRetISLR = nuevasFacturas.reduce(
      (acc, f) => acc + Number(f.retencionISLRUSD || 0),
      0
    );

    const totalPresupuesto = Number(b.subtotalUSD || b.totalUSD || 0);
    const todasConciliadas =
      nuevasFacturas.length > 0 && nuevasFacturas.every((f) => f.conciliada);

    const nuevoEstadoComercial = todasConciliadas
      ? 'Cobrado'
      : sumaBaseFacturada >= totalPresupuesto
      ? 'Facturado'
      : 'Facturado Parcial';

    const actualizado = await updateBudget(b.id, {
      facturasEmitidas: nuevasFacturas,
      numeroFacturaFiscal: nuevasFacturas.map((f) => f.numeroFacturaFiscal).join(', '),
      numeroControlSENIAT: nuevasFacturas.map((f) => f.numeroControlSENIAT).join(', '),
      retencionIVAUSD: Number(sumaRetIVA.toFixed(2)),
      retencionISLRUSD: Number(sumaRetISLR.toFixed(2)),
      netoCobradoUSD: Number(sumaNetoTotal.toFixed(2)),
      conciliado: todasConciliadas,
      conciliadoEnTesoreria: todasConciliadas,
      estadoComercial: nuevoEstadoComercial,
      status: nuevoEstadoComercial
    });

    const restante = Math.max(0, Number((totalPresupuesto - sumaBaseFacturada).toFixed(2)));
    setModalFiscalSENIAT((prev) => ({
      ...prev,
      presupuesto: actualizado,
      numeroFacturaFiscal: `FAC-000${presupuestos.length + 100 + nuevasFacturas.length + 1}`,
      conceptoTramo: restante > 0 ? 'Siguiente Corte / Finiquito' : 'Adicional',
      montoBaseTramoUSD: restante
    }));

    await cargarTodoElPortal();
    mostrarAlerta(
      `✅ Factura ${nuevaFacturaObj.numeroFacturaFiscal} (${nuevaFacturaObj.conceptoTramo}) agregada al proyecto. Neto a cobrar: $${netoACobrar.toFixed(2)} USD.`
    );
  };

  // Eliminar una factura emitida por error dentro de un presupuesto
  const eliminarFacturaDePresupuesto = async (presupuestoObj, facturaId) => {
    if (!window.confirm('¿Deseas eliminar esta factura del proyecto?')) return;

    const facturasRestantes = obtenerFacturasNormalizadasDePresupuesto(presupuestoObj).filter(
      (f) => f.id !== facturaId
    );
    const todasConciliadas =
      facturasRestantes.length > 0 && facturasRestantes.every((f) => f.conciliada);

    const actualizado = await updateBudget(presupuestoObj.id, {
      facturasEmitidas: facturasRestantes,
      numeroFacturaFiscal: facturasRestantes.map((f) => f.numeroFacturaFiscal).join(', '),
      conciliado: todasConciliadas,
      conciliadoEnTesoreria: todasConciliadas,
      estadoComercial:
        facturasRestantes.length === 0
          ? 'Aprobado'
          : todasConciliadas
          ? 'Cobrado'
          : 'Facturado Parcial'
    });

    setModalFiscalSENIAT((prev) => ({
      ...prev,
      presupuesto: actualizado
    }));
    await cargarTodoElPortal();
    mostrarAlerta('🗑️ Factura retirada del proyecto.');
  };

  // Abrir Modal de Conciliación (Para una factura específica o para el presupuesto completo)
  const abrirModalConciliarTesoreria = (b, facturaEspecifica = null) => {
    const facturas = obtenerFacturasNormalizadasDePresupuesto(b);
    const facturaObjetivo =
      facturaEspecifica || facturas.find((f) => !f.conciliada) || facturas[0] || null;

    const montoNeto = facturaObjetivo
      ? Number(facturaObjetivo.netoACobrarUSD || facturaObjetivo.montoBaseUSD || 0)
      : Number(b.netoCobradoUSD || b.totalUSD || 0);

    const numFac = facturaObjetivo
      ? facturaObjetivo.numeroFacturaFiscal
      : b.numeroFacturaFiscal || b.codigo;

    setModalConciliacion({
      abierto: true,
      presupuesto: b,
      facturaId: facturaObjetivo ? facturaObjetivo.id : null,
      numeroFactura: numFac,
      destinoCategoria: 'CAJA_USD',
      cuentaId: 'caja-principal-usd',
      moneda: 'USD',
      montoNetoUSD: montoNeto,
      concepto: `Cobro conciliado de Factura ${numFac} — ${
        facturaObjetivo?.conceptoTramo || b.titulo || 'Proyecto'
      } (${b.clienteNombre || 'Cliente'})`
    });
  };

  const obtenerNombreCuentaSeleccionada = (categoria, cuentaId) => {
    if (categoria === 'CAJA_USD') return 'Caja Principal Efectivo USD';
    if (categoria === 'ACCIONISTA') {
      const a = (tesoreria?.accionistas || []).find((x) => x.id === cuentaId);
      return a ? `Custodia: ${a.nombre}` : 'Custodia Accionista';
    }
    if (categoria === 'PLATAFORMA_USD') {
      const p = (tesoreria?.plataformasUSD || []).find((x) => x.id === cuentaId);
      return p ? p.nombre : 'Plataforma Digital USD';
    }
    if (categoria === 'BANCO_BS') {
      const bco = (tesoreria?.bancosNacionalesBs || []).find((x) => x.id === cuentaId);
      return bco ? bco.nombre : 'Banco Nacional Bs.';
    }
    return 'Tesorería General';
  };

  const ejecutarConciliacionBancaria = async (e) => {
    e.preventDefault();
    const {
      presupuesto,
      facturaId,
      numeroFactura,
      destinoCategoria,
      cuentaId,
      montoNetoUSD,
      concepto
    } = modalConciliacion;
    if (!presupuesto) return;

    const rawTasa = Number(tesoreria?.tasaBCV);
    const tasaBCV = Number.isFinite(rawTasa) && rawTasa > 0 ? rawTasa : null;
    const esBancoBs = destinoCategoria === 'BANCO_BS';
    if (esBancoBs && tasaBCV === null) {
      toast.error(
        'Configura primero una tasa BCV válida mayor a 0 antes de conciliar cobros en Bolívares.'
      );
      return;
    }
    const montoFinal = esBancoBs
      ? Number((Number(montoNetoUSD) * tasaBCV).toFixed(2))
      : Number(montoNetoUSD);

    const nombreCuentaDestino = obtenerNombreCuentaSeleccionada(destinoCategoria, cuentaId);
    const hoyISO = new Date().toISOString().slice(0, 10);

    await conciliarCobroEnTesoreria({
      destinoCategoria,
      cuentaId,
      monto: montoFinal,
      moneda: esBancoBs ? 'BS' : 'USD',
      concepto,
      responsable: usuarioActivo?.nombre || 'Ing. Deivy Meléndez',
      referenciaFactura: numeroFactura
    });

    const facturasExistentes = obtenerFacturasNormalizadasDePresupuesto(presupuesto);
    let facturasActualizadas = [];

    if (facturasExistentes.length > 0) {
      facturasActualizadas = facturasExistentes.map((f) => {
        if ((facturaId && f.id === facturaId) || !facturaId) {
          return {
            ...f,
            conciliada: true,
            cuentaDestinoNombre: nombreCuentaDestino,
            fechaConciliacion: hoyISO
          };
        }
        return f;
      });
    } else {
      facturasActualizadas = [
        {
          id: 'fac-' + Date.now(),
          numeroFacturaFiscal: numeroFactura || presupuesto.codigo,
          numeroControlSENIAT: '00-000001',
          fechaFacturacion: hoyISO,
          conceptoTramo: 'Cobro Total Directo',
          porcentajeTramo: 100,
          montoBaseUSD: Number(montoNetoUSD),
          netoACobrarUSD: Number(montoNetoUSD),
          conciliada: true,
          cuentaDestinoNombre: nombreCuentaDestino,
          fechaConciliacion: hoyISO
        }
      ];
    }

    const todasConciliadas = facturasActualizadas.every((f) => f.conciliada);

    const presupuestoActualizado = await updateBudget(presupuesto.id, {
      facturasEmitidas: facturasActualizadas,
      estadoComercial: todasConciliadas ? 'Cobrado' : 'Facturado Parcial',
      status: todasConciliadas ? 'Cobrado' : 'Facturado Parcial',
      conciliado: todasConciliadas,
      conciliadoEnTesoreria: todasConciliadas,
      cuentaConciliacionNombre: nombreCuentaDestino,
      fechaConciliacion: hoyISO
    });

    if (modalFiscalSENIAT.abierto && modalFiscalSENIAT.presupuesto?.id === presupuesto.id) {
      setModalFiscalSENIAT((prev) => ({
        ...prev,
        presupuesto: presupuestoActualizado
      }));
    }

    setModalConciliacion({ ...modalConciliacion, abierto: false, presupuesto: null });
    await cargarTodoElPortal();
    mostrarAlerta(
      `✅ Factura ${numeroFactura} marcada como "✓ CONCILIADA" e ingresada en "${nombreCuentaDestino}".`
    );
  };

  // Guardar Compra / Gasto Operativo (Con o Sin Factura) desde la Pestaña 2 del Módulo 7
  const guardarGastoEnLibroFiscal = async (e) => {
    e.preventDefault();
    if (!formGastoFiscal.concepto.trim() || !formGastoFiscal.montoOriginal) return;

    const rawTasa = Number(tesoreria?.tasaBCV);
    const tasaBCV = Number.isFinite(rawTasa) && rawTasa > 0 ? rawTasa : null;
    if (
      (formGastoFiscal.moneda === 'BS' ||
        (formGastoFiscal.tipo === 'EGRESO' && formGastoFiscal.origenTipoCuenta === 'BANCO_BS')) &&
      tasaBCV === null
    ) {
      toast.error(
        'Configura primero una tasa BCV válida mayor a 0 antes de registrar gastos en Bolívares.'
      );
      return;
    }
    const otObj = ordenesTrabajo.find((o) => o.id === formGastoFiscal.otId);

    await addTransaction({
      fecha: new Date().toISOString().slice(0, 10),
      tipo: formGastoFiscal.tipo,
      type: formGastoFiscal.tipo === 'CXP' ? 'PAYABLE' : 'EXPENSE',
      estado: formGastoFiscal.tipo === 'CXP' ? 'PENDIENTE' : 'PAGADO',
      categoria: formGastoFiscal.categoria,
      concepto: formGastoFiscal.concepto.trim(),
      proveedor: formGastoFiscal.proveedor.trim() || 'Proveedor General',
      rifProveedor: formGastoFiscal.rifProveedor.trim().toUpperCase(),
      moneda: formGastoFiscal.moneda,
      montoOriginal: Number(formGastoFiscal.montoOriginal) || 0,
      tasaBCV,
      origenTipoCuenta:
        formGastoFiscal.tipo === 'EGRESO' ? formGastoFiscal.origenTipoCuenta : '',
      cuentaId: formGastoFiscal.tipo === 'EGRESO' ? formGastoFiscal.cuentaId : '',
      otId: otObj?.id || '',
      otFolio: otObj?.folio || '',
      tieneFacturaFiscal: formGastoFiscal.tieneFacturaFiscal,
      numeroFacturaFiscal: formGastoFiscal.numeroFacturaFiscal.trim().toUpperCase(),
      numeroControlSENIAT: formGastoFiscal.numeroControlSENIAT.trim().toUpperCase(),
      ivaFacturaUSD: Number(formGastoFiscal.ivaFacturaUSD || 0),
      responsable: usuarioActivo?.nombre || 'Ing. Deivy Meléndez',
      sedeId: sedeActivaId === 'TODAS' ? '' : sedeActivaId
    });

    setModalGastoFiscal(false);
    setFormGastoFiscal({
      tipo: 'EGRESO',
      categoria: 'Compra de Materiales, Repuestos e Insumos',
      concepto: '',
      proveedor: '',
      rifProveedor: '',
      moneda: 'USD',
      montoOriginal: '',
      origenTipoCuenta: 'CAJA_USD',
      cuentaId: 'caja-principal-usd',
      otId: '',
      tieneFacturaFiscal: true,
      numeroFacturaFiscal: '',
      numeroControlSENIAT: '',
      ivaFacturaUSD: ''
    });

    await cargarTodoElPortal();
    mostrarAlerta('✅ Gasto / Factura de Compra registrada y sincronizada con Tesorería.');
  };

  const eliminarGastoDelLibro = async (trx) => {
    if (!window.confirm(`¿Eliminar el gasto "${trx.concepto}" ($${Number(trx.montoUSD || 0).toFixed(2)})?`)) {
      return;
    }
    await deleteTransaction(trx.id);
    await ejecutarLogAuditoria({
      modulo: 'Módulo 7 - Libro de Gastos y Compras',
      tipoRegistro: 'Gasto / Factura de Compra Eliminada',
      codigo: trx.numeroFacturaFiscal || trx.id,
      nombre: trx.concepto,
      detalle: `Monto: $${Number(trx.montoUSD || 0).toFixed(2)} USD`
    });
    await cargarTodoElPortal();
    mostrarAlerta('🗑️ Gasto eliminado y saldo revertido.');
  };

  const exportarSabanaSENIATExcel = async () => {
    try {
      const filas = [];
      presupuestosFiltrados.forEach((b) => {
        const infoOT = obtenerEstadoRealOT(b);
        const facturas = obtenerFacturasNormalizadasDePresupuesto(b);
        if (facturas.length === 0) {
          filas.push({
            Oferta_Nro: b.codigo || b.code,
            Cliente_Sede: b.clienteNombre || b.clientName,
            RIF_Cliente: b.clienteRif || '',
            Proyecto: b.titulo || b.title,
            Estado_Comercial: b.estadoComercial || b.status,
            Estado_Trabajo_OT: infoOT.etiqueta,
            Factura_Fiscal: 'SIN FACTURAR',
            Control_SENIAT: 'N/A',
            Tramo_Concepto: 'Pendiente',
            Monto_Base_USD: Number(b.subtotalUSD || 0),
            Neto_Cobrar_USD: Number(b.totalUSD || 0),
            Conciliacion: 'PENDIENTE',
            Cuenta_Destino: 'N/A'
          });
        } else {
          facturas.forEach((f) => {
            filas.push({
              Oferta_Nro: b.codigo || b.code,
              Cliente_Sede: b.clienteNombre || b.clientName,
              RIF_Cliente: b.clienteRif || '',
              Proyecto: b.titulo || b.title,
              Estado_Comercial: b.estadoComercial || b.status,
              Estado_Trabajo_OT: infoOT.etiqueta,
              Factura_Fiscal: f.numeroFacturaFiscal,
              Control_SENIAT: f.numeroControlSENIAT,
              Tramo_Concepto: f.conceptoTramo,
              Monto_Base_USD: Number(f.montoBaseUSD || 0),
              Neto_Cobrar_USD: Number(f.netoACobrarUSD || 0),
              Conciliacion: f.conciliada ? 'CONCILIADA' : 'PENDIENTE',
              Cuenta_Destino: f.cuentaDestinoNombre || 'Pendiente'
            });
          });
        }
      });

      const filasGastos = transaccionesGastos.map((g) => ({
        Fecha: g.fecha,
        Tipo: g.tipo,
        Con_Factura_Fiscal: g.tieneFacturaFiscal ? 'SÍ' : 'SIN FACTURA',
        Nro_Factura_Compra: g.numeroFacturaFiscal || 'N/A',
        Nro_Control: g.numeroControlSENIAT || 'N/A',
        Proveedor: g.proveedor || 'N/A',
        RIF_Proveedor: g.rifProveedor || 'N/A',
        Categoria: g.categoria,
        Concepto: g.concepto,
        OT_Vinculada: g.otFolio || 'General',
        Cuenta_Pagadora: g.cuentaPagadoraNombre || 'Tesorería',
        Monto_USD: Number(g.montoUSD || 0)
      }));

      const columnasVentas = [
        { header: 'Oferta_Nro', key: 'Oferta_Nro', width: 18 },
        { header: 'Cliente_Sede', key: 'Cliente_Sede', width: 28 },
        { header: 'RIF_Cliente', key: 'RIF_Cliente', width: 16 },
        { header: 'Proyecto', key: 'Proyecto', width: 32 },
        { header: 'Estado_Comercial', key: 'Estado_Comercial', width: 18 },
        { header: 'Estado_Trabajo_OT', key: 'Estado_Trabajo_OT', width: 20 },
        { header: 'Factura_Fiscal', key: 'Factura_Fiscal', width: 18 },
        { header: 'Control_SENIAT', key: 'Control_SENIAT', width: 18 },
        { header: 'Tramo_Concepto', key: 'Tramo_Concepto', width: 24 },
        { header: 'Monto_Base_USD', key: 'Monto_Base_USD', width: 18, numFmt: '#,##0.00' },
        { header: 'Neto_Cobrar_USD', key: 'Neto_Cobrar_USD', width: 18, numFmt: '#,##0.00' },
        { header: 'Conciliacion', key: 'Conciliacion', width: 16 },
        { header: 'Cuenta_Destino', key: 'Cuenta_Destino', width: 22 }
      ];

      const columnasGastos = [
        { header: 'Fecha', key: 'Fecha', width: 14 },
        { header: 'Tipo', key: 'Tipo', width: 14 },
        { header: 'Con_Factura_Fiscal', key: 'Con_Factura_Fiscal', width: 18 },
        { header: 'Nro_Factura_Compra', key: 'Nro_Factura_Compra', width: 20 },
        { header: 'Nro_Control', key: 'Nro_Control', width: 18 },
        { header: 'Proveedor', key: 'Proveedor', width: 26 },
        { header: 'RIF_Proveedor', key: 'RIF_Proveedor', width: 16 },
        { header: 'Categoria', key: 'Categoria', width: 20 },
        { header: 'Concepto', key: 'Concepto', width: 32 },
        { header: 'OT_Vinculada', key: 'OT_Vinculada', width: 16 },
        { header: 'Cuenta_Pagadora', key: 'Cuenta_Pagadora', width: 22 },
        { header: 'Monto_USD', key: 'Monto_USD', width: 16, numFmt: '#,##0.00' }
      ];

      await exportSheetsToExcel(
        `LIBRO_CONTABLE_SENIAT_IGC_INTEGRA_${hoyCaracasISO()}.xlsx`,
        [
          {
            name: 'Facturacion_Ventas_SENIAT',
            columns: columnasVentas,
            rows: filas
          },
          {
            name: 'Libro_Compras_Gastos',
            columns: columnasGastos,
            rows: filasGastos
          }
        ]
      );
      toast.success('Libro contable SENIAT exportado a Excel.');
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'No se pudo exportar el libro contable SENIAT a Excel.'
      );
    }
  };

  const presupuestosFiltrados = presupuestos.filter((b) => {
    if (sedeActivaId && sedeActivaId !== 'TODAS') {
      const idSedeB = b.sedeId || b.zoneId || '';
      if (idSedeB && idSedeB !== sedeActivaId) return false;
    }
    if (busqueda.trim() !== '') {
      const texto = `${b.codigo || ''} ${b.titulo || ''} ${b.clienteNombre || ''} ${
        b.atencionA || ''
      } ${b.numeroFacturaFiscal || ''}`.toLowerCase();
      return texto.includes(busqueda.toLowerCase());
    }
    return true;
  });

  const documentosFiltrados = documentosCorp.filter((d) => {
    if (sedeActivaId && sedeActivaId !== 'TODAS') {
      if (d.sedeId && d.sedeId !== sedeActivaId) return false;
    }
    if (busqueda.trim() !== '') {
      const texto = `${d.codigoDocumento || ''} ${d.asunto || ''} ${
        d.clienteNombre || ''
      } ${d.atencionA || ''}`.toLowerCase();
      return texto.includes(busqueda.toLowerCase());
    }
    return true;
  });

  const renderizarBloqueFirmaOficial = (docObj) => {
    const imgFirma = obtenerFirmaImagenDocumento(docObj);
    const nombre = docObj?.firmanteNombre || 'Ing. Deivy Meléndez';
    const cargo = docObj?.firmanteCargo || 'Presidente / CEO — IGC INTEGRA, C.A.';
    const email = docObj?.firmanteEmail || 'deivy.melendez@igcintegra.com';

    return (
      <div style={{ marginTop: '36px', display: 'flex', justifyContent: 'center' }}>
        <div style={{ textAlign: 'center', width: '295px' }}>
          {imgFirma ? (
            <img
              src={imgFirma}
              alt="Firma Autorizada"
              style={{
                maxHeight: '64px',
                maxWidth: '220px',
                objectFit: 'contain',
                margin: '0 auto -4px auto',
                display: 'block'
              }}
            />
          ) : (
            <svg
              width="190"
              height="54"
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
              paddingTop: '6px',
              fontWeight: '900',
              fontSize: '12.5px',
              color: '#000000'
            }}
          >
            {nombre}
          </div>
          <div style={{ fontSize: '11.5px', fontWeight: '700', color: '#1e293b' }}>
            {cargo}
          </div>
          <div style={{ fontSize: '11px', color: '#334155' }}>
            Rif: J-507899632 • {email}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* CSS DE IMPRESIÓN PDF LIMPIA */}
      <style>{`
        @media print {
          @page {
            size: portrait;
            margin: 0mm;
          }
          html, body {
            background: #ffffff !important;
            margin: 0 !important;
            padding: 0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .no-print {
            display: none !important;
          }
          .only-print-official {
            display: block !important;
            padding: 12mm 15mm !important;
            background: #ffffff !important;
            font-family: Calibri, 'Segoe UI', Arial, sans-serif !important;
            color: #000000 !important;
          }
        }
        .only-print-official {
          display: none;
        }
      `}</style>

      {/* ========================================================================
          PLANTILLA DE IMPRESIÓN PDF 1: PROPUESTA OFICIAL
         ======================================================================== */}
      {modoImpresionPDF === 'PROPUESTA' && presupuestoParaImprimir && (
        <div className="only-print-official">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '18px'
            }}
          >
            <div>
              <CorporateLogo height={68} />
              <div
                style={{
                  fontSize: '12.5px',
                  fontWeight: '600',
                  color: '#000000',
                  marginTop: '2px',
                  paddingLeft: '4px'
                }}
              >
                Rif: J-507899632
              </div>
            </div>

            <div
              style={{
                fontSize: '20px',
                fontWeight: '800',
                letterSpacing: '0.6px',
                color: '#000000'
              }}
            >
              PROPUESTA
            </div>

            <div
              style={{
                border: '1.5px solid #5b9bd5',
                borderRadius: '14px',
                padding: '10px 16px',
                minWidth: '215px',
                fontSize: '12.5px',
                lineHeight: '1.45',
                color: '#000000'
              }}
            >
              <div style={{ fontWeight: '800', textDecoration: 'underline' }}>
                Fecha: {formatearFechaDDMMYYYY(presupuestoParaImprimir.fechaEmision)}
              </div>
              <div style={{ fontWeight: '800' }}>
                At´n: {presupuestoParaImprimir.atencionA || 'Gerencia de Ingeniería'}
              </div>
              <div style={{ fontWeight: '800' }}>
                Oferta N°: {presupuestoParaImprimir.codigo || presupuestoParaImprimir.code}
              </div>
            </div>
          </div>

          <div
            style={{
              border: '1.5px solid #5b9bd5',
              borderRadius: '22px',
              padding: '12px 18px',
              width: '68%',
              marginBottom: '14px',
              fontSize: '12.5px',
              lineHeight: '1.42',
              color: '#000000'
            }}
          >
            <div style={{ fontWeight: '800' }}>Señores:</div>
            <div style={{ fontWeight: '900', textTransform: 'uppercase', fontSize: '13px' }}>
              {presupuestoParaImprimir.clienteNombre || presupuestoParaImprimir.clientName}
            </div>
            <div>Rif: {presupuestoParaImprimir.clienteRif || 'J-00000000-0'}</div>
            <div>
              {presupuestoParaImprimir.direccionFiscal ||
                'Urbanización San Bernardino, Caracas 1010, Distrito Capital'}
            </div>
            <div style={{ marginTop: '6px', fontWeight: '800', textDecoration: 'underline' }}>
              Telefonos: {presupuestoParaImprimir.telefonoCliente || '0212-0000000'}
            </div>
            <div style={{ fontWeight: '800', textDecoration: 'underline' }}>
              E-mail:{' '}
              {presupuestoParaImprimir.emailCliente
                ? presupuestoParaImprimir.emailCliente
                : '\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0'}
            </div>
          </div>

          <div style={{ fontSize: '13px', marginBottom: '10px', color: '#000000' }}>
            <div style={{ marginBottom: '4px' }}>Estimados Señores,</div>
            <div style={{ fontWeight: '800' }}>
              Nos complace presentarles nuestra oferta por:
            </div>
          </div>

          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontSize: '11.5px',
              marginBottom: '6px'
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
                <th style={{ ...thOfficialStyle, width: '36px' }}>N°</th>
                <th style={{ ...thOfficialStyle, width: '78px' }}>Cod.</th>
                <th style={{ ...thOfficialStyle, width: '52px' }}>Cant.</th>
                <th style={thOfficialStyle}>Descripcion</th>
                <th style={{ ...thOfficialStyle, width: '105px' }}>P.Unitario US$</th>
                <th style={{ ...thOfficialStyle, width: '110px' }}>Total US$</th>
              </tr>
            </thead>
            <tbody>
              {(() => {
                const grupos = agruparPartidasPorCapituloYSubCapitulo(
                  presupuestoParaImprimir.items || []
                );
                let ultimoCapituloMostrado = '';

                return grupos.map((grupo, gIdx) => {
                  const mostrarEncabezadoCapitulo =
                    grupo.capitulo &&
                    grupo.capitulo !== ultimoCapituloMostrado &&
                    grupos.length > 1;
                  if (grupo.capitulo) ultimoCapituloMostrado = grupo.capitulo;

                  return (
                    <React.Fragment key={gIdx}>
                      {mostrarEncabezadoCapitulo && (
                        <tr style={{ backgroundColor: '#b4c6e7' }}>
                          <td
                            colSpan={6}
                            style={{
                              padding: '5px 10px',
                              fontWeight: '900',
                              fontSize: '11.5px',
                              color: '#000000',
                              border: '1px solid #8ea9db'
                            }}
                          >
                            {grupo.capitulo}
                          </td>
                        </tr>
                      )}

                      <tr style={{ backgroundColor: '#d9d9d9' }}>
                        <td style={{ padding: '6px' }} />
                        <td style={{ padding: '6px' }} />
                        <td style={{ padding: '6px' }} />
                        <td
                          style={{
                            padding: '6px 8px',
                            fontWeight: '800',
                            fontSize: '11.5px',
                            textTransform: 'uppercase',
                            color: '#000000'
                          }}
                        >
                          {grupo.nombreSubCapitulo}
                        </td>
                        <td style={{ padding: '6px' }} />
                        <td style={{ padding: '6px' }} />
                      </tr>

                      {grupo.partidas.map((it, idx) => {
                        const totalLinea =
                          (Number(it.cantidad) || 0) * (Number(it.precioUnitarioUSD) || 0);
                        return (
                          <tr key={it.id || idx}>
                            <td
                              style={{
                                ...tdOfficialBoxStyle,
                                textAlign: 'center',
                                fontWeight: '600'
                              }}
                            >
                              {idx + 1}
                            </td>
                            <td
                              style={{
                                ...tdOfficialBoxStyle,
                                textAlign: 'center',
                                fontWeight: '600'
                              }}
                            >
                              {it.codigo}
                            </td>
                            <td
                              style={{
                                ...tdOfficialBoxStyle,
                                textAlign: 'center',
                                fontWeight: '600'
                              }}
                            >
                              {it.cantidad}
                            </td>
                            <td style={{ ...tdOfficialBoxStyle, padding: '8px 10px' }}>
                              {it.tituloPartida && (
                                <div
                                  style={{
                                    fontWeight: '800',
                                    textTransform: 'uppercase',
                                    marginBottom: '2px'
                                  }}
                                >
                                  {it.tituloPartida}
                                </div>
                              )}
                              <div style={{ textTransform: 'uppercase', lineHeight: '1.35' }}>
                                {it.descripcion}
                              </div>
                              {it.incluye && (
                                <div
                                  style={{
                                    marginTop: '3px',
                                    textTransform: 'uppercase',
                                    lineHeight: '1.35'
                                  }}
                                >
                                  <strong>INCLUYE:</strong> {it.incluye}
                                </div>
                              )}
                            </td>
                            <td style={tdOfficialBoxStyle}>
                              <div
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  padding: '0 4px'
                                }}
                              >
                                <span>$</span>
                                <span>{formatoMonedaPropuesta(it.precioUnitarioUSD)}</span>
                              </div>
                            </td>
                            <td style={tdOfficialBoxStyle}>
                              <div
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  padding: '0 4px'
                                }}
                              >
                                <span>$</span>
                                <span>{formatoMonedaPropuesta(totalLinea)}</span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}

                      {grupos.length > 1 && (
                        <tr style={{ backgroundColor: '#eef3f9' }}>
                          <td
                            colSpan={5}
                            style={{
                              textAlign: 'right',
                              padding: '4px 10px',
                              fontWeight: '700',
                              border: '1px solid #8ea9db'
                            }}
                          >
                            Sub-Total "{grupo.letra}":
                          </td>
                          <td
                            style={{
                              textAlign: 'right',
                              padding: '4px 10px',
                              fontWeight: '800',
                              border: '1px solid #8ea9db'
                            }}
                          >
                            ${formatoMonedaPropuesta(grupo.subtotalSeccion)}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                });
              })()}
            </tbody>
          </table>

          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontSize: '12.5px',
              marginBottom: '26px'
            }}
          >
            <tbody>
              <tr
                style={{
                  backgroundColor: '#dce6f1',
                  borderTop: '1.5px solid #8ea9db',
                  borderBottom: '1px solid #8ea9db'
                }}
              >
                <td
                  style={{
                    textAlign: 'right',
                    padding: '5px 12px',
                    width: '82%',
                    borderRight: '1.5px solid #8ea9db'
                  }}
                >
                  Sub-Total "a":
                </td>
                <td style={{ textAlign: 'right', padding: '5px 12px', fontWeight: '600' }}>
                  ${formatoMonedaPropuesta(presupuestoParaImprimir.subtotalUSD)}
                </td>
              </tr>

              {presupuestoParaImprimir.aplicaIVA ? (
                <>
                  <tr style={{ backgroundColor: '#dce6f1', borderBottom: '1px solid #8ea9db' }}>
                    <td
                      style={{
                        textAlign: 'right',
                        padding: '5px 12px',
                        borderRight: '1.5px solid #8ea9db'
                      }}
                    >
                      IVA (16%):
                    </td>
                    <td style={{ textAlign: 'right', padding: '5px 12px' }}>
                      ${formatoMonedaPropuesta(presupuestoParaImprimir.ivaUSD)}
                    </td>
                  </tr>
                  <tr style={{ backgroundColor: '#dce6f1', borderBottom: '2px solid #8ea9db' }}>
                    <td
                      style={{
                        textAlign: 'right',
                        padding: '6px 12px',
                        fontWeight: '900',
                        textDecoration: 'underline',
                        borderRight: '1.5px solid #8ea9db'
                      }}
                    >
                      TOTAL OFERTA CON IVA
                    </td>
                    <td
                      style={{
                        textAlign: 'right',
                        padding: '6px 12px',
                        fontWeight: '900',
                        textDecoration: 'underline'
                      }}
                    >
                      ${formatoMonedaPropuesta(presupuestoParaImprimir.totalUSD)}
                    </td>
                  </tr>
                </>
              ) : (
                <>
                  <tr
                    style={{
                      backgroundColor: '#dce6f1',
                      borderBottom: '1px solid #8ea9db',
                      height: '18px'
                    }}
                  >
                    <td style={{ borderRight: '1.5px solid #8ea9db' }} />
                    <td />
                  </tr>
                  <tr style={{ backgroundColor: '#dce6f1', borderBottom: '2px solid #8ea9db' }}>
                    <td
                      style={{
                        textAlign: 'right',
                        padding: '6px 12px',
                        fontWeight: '900',
                        textDecoration: 'underline',
                        borderRight: '1.5px solid #8ea9db'
                      }}
                    >
                      PRECIO NO INCLUYE IVA
                    </td>
                    <td
                      style={{
                        textAlign: 'right',
                        padding: '6px 12px',
                        fontWeight: '900',
                        textDecoration: 'underline'
                      }}
                    >
                      ${formatoMonedaPropuesta(presupuestoParaImprimir.subtotalUSD)}
                    </td>
                  </tr>
                </>
              )}
            </tbody>
          </table>

          <div style={{ fontSize: '12.5px', lineHeight: '1.6', color: '#000000' }}>
            <div>
              Los precios ofertados son:{' '}
              <strong>{presupuestoParaImprimir.monedaOferta || 'Dolares, Tasa BCV.'}</strong>
            </div>
            <div>
              Colocar la Orden de Compra a nombre de:{' '}
              <strong>{presupuestoParaImprimir.ordenCompraANombreDe || 'IGC INTEGRA, C.A'}</strong>
            </div>
            <div>
              Validez de la oferta:{' '}
              <strong>{presupuestoParaImprimir.validezDias || '5 Dias.'}</strong>
            </div>
            <div style={{ display: 'flex', gap: '48px' }}>
              <span>
                Procura: <strong>{presupuestoParaImprimir.tiempoProcura || '2 dias'}</strong>
              </span>
              <span>
                Tiempo Ejecucion y puesta en marcha:{' '}
                <strong>{presupuestoParaImprimir.tiempoEjecucion || '7 dias calendario'}</strong>
              </span>
            </div>
            <div>
              Condiciones de Pago:{' '}
              <strong>
                {presupuestoParaImprimir.condicionPago || '70% Anticipo con la Orden de compra'}
              </strong>
            </div>
          </div>

          {renderizarBloqueFirmaOficial(presupuestoParaImprimir)}
        </div>
      )}

      {/* ========================================================================
          PLANTILLA DE IMPRESIÓN PDF 2: INFORME TÉCNICO O CARTA CORPORATIVA
         ======================================================================== */}
      {modoImpresionPDF === 'DOCUMENTO_CORP' && documentoParaImprimir && (
        <div className="only-print-official">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '20px'
            }}
          >
            <div>
              <CorporateLogo height={68} />
              <div
                style={{
                  fontSize: '12.5px',
                  fontWeight: '600',
                  color: '#000000',
                  marginTop: '2px',
                  paddingLeft: '4px'
                }}
              >
                Rif: J-507899632
              </div>
            </div>

            <div style={{ fontSize: '18px', fontWeight: '800', textAlign: 'center' }}>
              {documentoParaImprimir.tipoDocumento === 'INFORME_TECNICO'
                ? 'INFORME TÉCNICO'
                : 'COMUNICACIÓN CORPORATIVA'}
            </div>

            <div
              style={{
                border: '1.5px solid #5b9bd5',
                borderRadius: '14px',
                padding: '10px 16px',
                minWidth: '215px',
                fontSize: '12.5px',
                lineHeight: '1.45'
              }}
            >
              <div style={{ fontWeight: '800', textDecoration: 'underline' }}>
                Fecha: {formatearFechaDDMMYYYY(documentoParaImprimir.fechaEmision)}
              </div>
              <div style={{ fontWeight: '800' }}>
                At´n: {documentoParaImprimir.atencionA || 'Dirección'}
              </div>
              <div style={{ fontWeight: '800' }}>
                Doc N°: {documentoParaImprimir.codigoDocumento}
              </div>
            </div>
          </div>

          <div
            style={{
              border: '1.5px solid #5b9bd5',
              borderRadius: '22px',
              padding: '12px 18px',
              width: '72%',
              marginBottom: '18px',
              fontSize: '12.5px',
              lineHeight: '1.42'
            }}
          >
            <div style={{ fontWeight: '800' }}>Señores:</div>
            <div style={{ fontWeight: '900', textTransform: 'uppercase', fontSize: '13px' }}>
              {documentoParaImprimir.clienteNombre}
            </div>
            <div>Rif: {documentoParaImprimir.clienteRif}</div>
            <div>{documentoParaImprimir.direccionFiscal}</div>
            <div style={{ marginTop: '4px', fontWeight: '800', textDecoration: 'underline' }}>
              Telefonos: {documentoParaImprimir.telefonoCliente}
            </div>
          </div>

          <div
            style={{
              backgroundColor: '#dce6f1',
              border: '1px solid #8ea9db',
              padding: '8px 12px',
              fontWeight: '800',
              fontSize: '12.5px',
              marginBottom: '16px',
              textTransform: 'uppercase'
            }}
          >
            ASUNTO: {documentoParaImprimir.asunto}
          </div>

          <div
            style={{
              fontSize: '12.5px',
              lineHeight: '1.65',
              whiteSpace: 'pre-wrap',
              textAlign: 'justify',
              marginBottom: '16px'
            }}
          >
            {documentoParaImprimir.cuerpoTexto}
          </div>

          {documentoParaImprimir.conclusionesRecomendaciones && (
            <div
              style={{
                border: '1px solid #cbd5e1',
                backgroundColor: '#f8fafc',
                borderRadius: '10px',
                padding: '12px 14px',
                fontSize: '12px',
                lineHeight: '1.5',
                marginBottom: '18px'
              }}
            >
              <strong>CONCLUSIONES Y RECOMENDACIONES TÉCNICAS:</strong>
              <div style={{ marginTop: '4px', whiteSpace: 'pre-wrap' }}>
                {documentoParaImprimir.conclusionesRecomendaciones}
              </div>
            </div>
          )}

          {renderizarBloqueFirmaOficial(documentoParaImprimir)}
        </div>
      )}

      {/* ========================================================================
          CABECERA PRINCIPAL EN PANTALLA (DIFERENCIADA PARA MÓDULO 6 vs MÓDULO 7)
         ======================================================================== */}
      <div
        className="no-print"
        style={{
          background: esModulo7Fiscal
            ? 'linear-gradient(135deg, #0f172a 0%, #065f46 100%)'
            : 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
          borderRadius: '16px',
          padding: '20px 24px',
          color: '#ffffff',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '16px'
        }}
      >
        <div>
          <span
            style={{
              backgroundColor: esModulo7Fiscal ? '#10b981' : '#0284c7',
              padding: '4px 10px',
              borderRadius: '999px',
              fontSize: '11px',
              fontWeight: '800'
            }}
          >
            {esModulo7Fiscal
              ? 'MÓDULO 7 • ADMINISTRACIÓN Y TRIBUTOS SENIAT (MULTI-FACTURA Y CONCILIACIÓN)'
              : 'MÓDULO 6 • GESTIÓN COMERCIAL (APU / PRESUPUESTOS E INFORMES TÉCNICOS)'}
          </span>
          <h1 style={{ margin: '6px 0 0 0', fontSize: '19px', fontWeight: '800' }}>
            {vistaModulo === 'MOD_6_PROPUESTAS'
              ? '1. Propuestas Comerciales con Capítulos, Sub-Capítulos y Sede por Defecto'
              : vistaModulo === 'MOD_6_INVENTARIO_PARTIDAS'
              ? '2. Base de Datos Propia de Partidas (Inventario Maestro APU de IGC INTEGRA)'
              : vistaModulo === 'MOD_6_INFORMES_CARTAS'
              ? '3. Informes Técnicos y Cartas Corporativas Respaldadas por Sede'
              : vistaModulo === 'MOD_7_COMPRAS_GASTOS'
              ? '2. Libro de Compras y Gastos Operativos (Con y Sin Factura Fiscal)'
              : '1. Facturación SENIAT (Múltiples Facturas / Anticipos por Trabajo) y Conciliación'}
          </h1>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {/* Pestañas Exclusivas según el Módulo Activo */}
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
            {!esModulo7Fiscal ? (
              <>
                <button
                  onClick={() => setVistaModulo('MOD_6_PROPUESTAS')}
                  style={btnTabHeader(vistaModulo === 'MOD_6_PROPUESTAS')}
                >
                  <Calculator size={14} /> 1. Propuestas ({presupuestosFiltrados.length})
                </button>

                <button
                  onClick={() => setVistaModulo('MOD_6_INVENTARIO_PARTIDAS')}
                  style={btnTabHeader(vistaModulo === 'MOD_6_INVENTARIO_PARTIDAS')}
                >
                  <BookOpen size={14} /> 2. Inventario Partidas ({catalogoAPU.length})
                </button>

                <button
                  onClick={() => setVistaModulo('MOD_6_INFORMES_CARTAS')}
                  style={btnTabHeader(vistaModulo === 'MOD_6_INFORMES_CARTAS')}
                >
                  <FileText size={14} /> 3. Informes y Cartas ({documentosFiltrados.length})
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => setVistaModulo('MOD_7_FISCAL')}
                  style={btnTabHeader(vistaModulo === 'MOD_7_FISCAL')}
                >
                  <Landmark size={14} /> 1. Facturación de Ventas y Conciliación ({presupuestosFiltrados.length})
                </button>

                <button
                  onClick={() => setVistaModulo('MOD_7_COMPRAS_GASTOS')}
                  style={btnTabHeader(vistaModulo === 'MOD_7_COMPRAS_GASTOS')}
                >
                  <Receipt size={14} /> 2. Libro de Gastos y Compras ({transaccionesGastos.length})
                </button>
              </>
            )}
          </div>

          {tienePermisoDeSubirFirma && !esModulo7Fiscal && (
            <button
              onClick={() => setModalFirmasAbierto(true)}
              style={{
                padding: '10px 14px',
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
              <PenTool size={15} /> Mi Firma / Permisos
            </button>
          )}

          {vistaModulo === 'MOD_6_PROPUESTAS' && (
            <>
              <button
                onClick={abrirNuevaPropuestaOficial}
                style={{
                  padding: '10px 16px',
                  backgroundColor: '#10b981',
                  color: '#ffffff',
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
                <Plus size={16} /> + Nueva Propuesta
              </button>

              
            </>
          )}

          {vistaModulo === 'MOD_6_INVENTARIO_PARTIDAS' && (
            <button
              onClick={() => {
                setFormPartidaBD({
                  id: '',
                  codigo: `IGC-0${catalogoAPU.length + 1}`,
                  capitulo: 'CAPITULO I: SEÑALÉTICA E INFRAESTRUCTURA ARQUITECTÓNICA',
                  subCapitulo: 'FABRICACION DE IDENTIFICACION NUMERICO DE PISOS EN ACERO INOXIDABLE',
                  tituloPartida: '',
                  descripcion: '',
                  incluye: '',
                  unidad: 'UND',
                  precioUnitarioUSD: ''
                });
                setModalPartidaBD(true);
              }}
              style={{
                padding: '10px 16px',
                backgroundColor: '#10b981',
                color: '#ffffff',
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
              <Plus size={16} /> + Crear Nueva Partida en Base de Datos
            </button>
          )}
        </div>
      </div>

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
          MÓDULO 6 — PESTAÑA 1: PROPUESTAS COMERCIALES
         ======================================================================== */}
      {vistaModulo === 'MOD_6_PROPUESTAS' && (
        <div className="no-print" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {mostrarConstructorPropuesta && (
            <div
              style={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                border: '2px solid #0284c7',
                overflow: 'hidden',
                boxShadow: '0 10px 25px rgba(0,0,0,0.08)'
              }}
            >
              <div
                style={{
                  backgroundColor: '#0f172a',
                  color: '#ffffff',
                  padding: '14px 20px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}
              >
                <div style={{ fontWeight: '800', fontSize: '15px' }}>
                  Constructor de Propuesta Oficial — Oferta N°: {formCotizacion.codigo}
                </div>
                <button
                  onClick={() => setMostrarConstructorPropuesta(false)}
                  style={btnCloseModalStyle}
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={guardarCotizacionCompleta} style={{ padding: '20px' }}>
                <div
                  style={{
                    backgroundColor: '#f8fafc',
                    border: '1.5px solid #93c5fd',
                    borderRadius: '12px',
                    padding: '16px',
                    marginBottom: '16px'
                  }}
                >
                  <div
                    style={{
                      fontSize: '12px',
                      fontWeight: '900',
                      color: '#0369a1',
                      textTransform: 'uppercase',
                      marginBottom: '10px'
                    }}
                  >
                    1. Selección de Sede Principal (Autocompleta RIF, Dirección Fiscal, Teléfono y Atención At´n)
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                      gap: '12px'
                    }}
                  >
                    <div>
                      <label style={labelFormStyle}>Seleccionar Sede Principal</label>
                      <select
                        value={formCotizacion.sedeId}
                        onChange={(e) =>
                          aplicarDatosPorDefectoDeSede(e.target.value, modoEdicionCotizacion)
                        }
                        style={{ ...inputFormStyle, fontWeight: '900', backgroundColor: '#eff6ff' }}
                      >
                        <option value="">-- Seleccionar Sede o escribir manualmente --</option>
                        {sedes.map((s) => (
                          <option key={s.id} value={s.id}>
                            🏥 {s.codigo} — {s.nombre}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label style={labelFormStyle}>Código de Cliente *</label>
                      <input
                        type="text"
                        required
                        value={formCotizacion.codigoCliente}
                        onChange={(e) => {
                          const abrev = e.target.value.toUpperCase();
                          setFormCotizacion((prev) => ({
                            ...prev,
                            codigoCliente: abrev,
                            codigo: modoEdicionCotizacion
                              ? prev.codigo
                              : generarCodigoOfertaOficial(abrev, prev.fechaEmision, presupuestos)
                          }));
                        }}
                        style={{ ...inputFormStyle, fontWeight: '900' }}
                      />
                    </div>

                    <div>
                      <label style={labelFormStyle}>Oferta N° *</label>
                      <input
                        type="text"
                        required
                        value={formCotizacion.codigo}
                        onChange={(e) =>
                          setFormCotizacion({ ...formCotizacion, codigo: e.target.value })
                        }
                        style={{ ...inputFormStyle, fontWeight: '900', color: '#0369a1' }}
                      />
                    </div>

                    <div>
                      <label style={labelFormStyle}>Fecha de la Oferta *</label>
                      <input
                        type="date"
                        required
                        value={formCotizacion.fechaEmision}
                        onChange={(e) =>
                          setFormCotizacion({ ...formCotizacion, fechaEmision: e.target.value })
                        }
                        style={inputFormStyle}
                      />
                    </div>

                    <div style={{ gridColumn: 'span 2' }}>
                      <label style={labelFormStyle}>Señores (Razón Social del Cliente) *</label>
                      <input
                        type="text"
                        required
                        value={formCotizacion.clienteNombre}
                        onChange={(e) =>
                          setFormCotizacion({
                            ...formCotizacion,
                            clienteNombre: e.target.value.toUpperCase()
                          })
                        }
                        style={{ ...inputFormStyle, fontWeight: '800' }}
                      />
                    </div>

                    <div>
                      <label style={labelFormStyle}>RIF del Cliente *</label>
                      <input
                        type="text"
                        required
                        value={formCotizacion.clienteRif}
                        onChange={(e) =>
                          setFormCotizacion({ ...formCotizacion, clienteRif: e.target.value })
                        }
                        style={inputFormStyle}
                      />
                    </div>

                    <div>
                      <label style={labelFormStyle}>Atención a (At´n:) *</label>
                      <input
                        type="text"
                        required
                        value={formCotizacion.atencionA}
                        onChange={(e) =>
                          setFormCotizacion({ ...formCotizacion, atencionA: e.target.value })
                        }
                        style={{ ...inputFormStyle, fontWeight: '800' }}
                      />
                    </div>

                    <div style={{ gridColumn: 'span 2' }}>
                      <label style={labelFormStyle}>Dirección Fiscal del Cliente *</label>
                      <input
                        type="text"
                        required
                        value={formCotizacion.direccionFiscal}
                        onChange={(e) =>
                          setFormCotizacion({
                            ...formCotizacion,
                            direccionFiscal: e.target.value
                          })
                        }
                        style={inputFormStyle}
                      />
                    </div>

                    <div>
                      <label style={labelFormStyle}>Teléfonos del Cliente</label>
                      <input
                        type="text"
                        value={formCotizacion.telefonoCliente}
                        onChange={(e) =>
                          setFormCotizacion({
                            ...formCotizacion,
                            telefonoCliente: e.target.value
                          })
                        }
                        style={inputFormStyle}
                      />
                    </div>

                    <div>
                      <label style={labelFormStyle}>E-mail del Cliente</label>
                      <input
                        type="text"
                        value={formCotizacion.emailCliente}
                        onChange={(e) =>
                          setFormCotizacion({ ...formCotizacion, emailCliente: e.target.value })
                        }
                        style={inputFormStyle}
                      />
                    </div>
                  </div>
                </div>

                {/* BLOQUE 2: BUSCADOR DE PARTIDAS + CREACIÓN POR CAPÍTULOS */}
                <div
                  style={{
                    backgroundColor: '#f0f9ff',
                    border: '1.5px solid #bae6fd',
                    borderRadius: '12px',
                    padding: '16px',
                    marginBottom: '16px'
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '12px',
                      flexWrap: 'wrap',
                      gap: '8px'
                    }}
                  >
                    <span
                      style={{
                        fontSize: '12px',
                        fontWeight: '900',
                        color: '#0369a1',
                        textTransform: 'uppercase'
                      }}
                    >
                      2. Capítulos, Sub-Capítulos y Buscador en Base de Datos de Partidas
                    </span>

                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => {
                          setQueryBuscadorModal('');
                          setModalBuscadorPartidasEnPresupuesto(true);
                        }}
                        style={{
                          padding: '8px 14px',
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
                        <Search size={14} /> Buscar y Agregar desde Base de Datos ({catalogoAPU.length} Partidas)
                      </button>

                      <button
                        type="button"
                        onClick={() => setMostrarCalculadoraAPU(!mostrarCalculadoraAPU)}
                        style={{
                          padding: '8px 12px',
                          backgroundColor: '#0f172a',
                          color: '#38bdf8',
                          border: 'none',
                          borderRadius: '8px',
                          fontSize: '11.5px',
                          fontWeight: '800',
                          cursor: 'pointer'
                        }}
                      >
                        <Calculator size={13} />{' '}
                        {mostrarCalculadoraAPU ? 'Cerrar Calculadora APU' : 'Calculadora APU'}
                      </button>
                    </div>
                  </div>

                  {mostrarCalculadoraAPU && (
                    <div
                      style={{
                        backgroundColor: '#ffffff',
                        border: '1px solid #93c5fd',
                        borderRadius: '10px',
                        padding: '12px',
                        marginBottom: '12px',
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                        gap: '8px',
                        alignItems: 'end'
                      }}
                    >
                      <div>
                        <label style={labelFormStyle}>Materiales ($)</label>
                        <input
                          type="number"
                          step="0.01"
                          value={calcAPU.costoMaterialesUSD}
                          onChange={(e) =>
                            setCalcAPU({ ...calcAPU, costoMaterialesUSD: e.target.value })
                          }
                          style={inputFormStyle}
                        />
                      </div>
                      <div>
                        <label style={labelFormStyle}>Equipos ($)</label>
                        <input
                          type="number"
                          step="0.01"
                          value={calcAPU.costoEquiposHerramientasUSD}
                          onChange={(e) =>
                            setCalcAPU({
                              ...calcAPU,
                              costoEquiposHerramientasUSD: e.target.value
                            })
                          }
                          style={inputFormStyle}
                        />
                      </div>
                      <div>
                        <label style={labelFormStyle}>Horas-Hombre</label>
                        <input
                          type="number"
                          value={calcAPU.horasHombre}
                          onChange={(e) =>
                            setCalcAPU({ ...calcAPU, horasHombre: e.target.value })
                          }
                          style={inputFormStyle}
                        />
                      </div>
                      <div>
                        <label style={labelFormStyle}>Tarifa HH ($)</label>
                        <input
                          type="number"
                          value={calcAPU.tarifaHoraUSD}
                          onChange={(e) =>
                            setCalcAPU({ ...calcAPU, tarifaHoraUSD: e.target.value })
                          }
                          style={inputFormStyle}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={aplicarPrecioCalculadoraAPU}
                        style={{
                          padding: '9px',
                          backgroundColor: '#1d4ed8',
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: '8px',
                          fontWeight: '800',
                          cursor: 'pointer'
                        }}
                      >
                        Pasar Precio APU
                      </button>
                    </div>
                  )}

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))',
                      gap: '10px',
                      marginBottom: '10px'
                    }}
                  >
                    <div style={{ gridColumn: 'span 2' }}>
                      <label style={labelFormStyle}>Capítulo Principal</label>
                      <input
                        type="text"
                        placeholder="Ej: CAPITULO I: SEÑALÉTICA E INFRAESTRUCTURA ARQUITECTÓNICA"
                        value={itemAlcanceRapido.capitulo}
                        onChange={(e) =>
                          setItemAlcanceRapido({ ...itemAlcanceRapido, capitulo: e.target.value })
                        }
                        style={{ ...inputFormStyle, backgroundColor: '#ffffff', fontWeight: '800' }}
                      />
                    </div>

                    <div style={{ gridColumn: 'span 2' }}>
                      <label style={labelFormStyle}>
                        Sub-Capítulo (Barra Gris en la Tabla de la Propuesta) *
                      </label>
                      <input
                        type="text"
                        placeholder="Ej: FABRICACION DE IDENTIFICACION NUMERICO DE PISOS EN ACERO INOXIDABLE"
                        value={itemAlcanceRapido.subCapitulo}
                        onChange={(e) =>
                          setItemAlcanceRapido({
                            ...itemAlcanceRapido,
                            subCapitulo: e.target.value
                          })
                        }
                        style={{ ...inputFormStyle, backgroundColor: '#ffffff', fontWeight: '800' }}
                      />
                    </div>

                    <div>
                      <label style={labelFormStyle}>Código (Cod.) *</label>
                      <input
                        type="text"
                        placeholder="Ej: MAT-01"
                        value={itemAlcanceRapido.codigoPartida}
                        onChange={(e) =>
                          setItemAlcanceRapido({
                            ...itemAlcanceRapido,
                            codigoPartida: e.target.value
                          })
                        }
                        style={{ ...inputFormStyle, backgroundColor: '#ffffff' }}
                      />
                    </div>

                    <div>
                      <label style={labelFormStyle}>Título de Partida en Negrita</label>
                      <input
                        type="text"
                        placeholder="Ej: SUMINISTRO DE MATERIAL"
                        value={itemAlcanceRapido.tituloPartida}
                        onChange={(e) =>
                          setItemAlcanceRapido({
                            ...itemAlcanceRapido,
                            tituloPartida: e.target.value
                          })
                        }
                        style={{ ...inputFormStyle, backgroundColor: '#ffffff' }}
                      />
                    </div>

                    <div style={{ gridColumn: 'span 2' }}>
                      <label style={labelFormStyle}>Descripción Detallada de la Partida *</label>
                      <input
                        type="text"
                        placeholder="Ej: SUMINISTRO DE LÀMINAS DE ACERO INOXIDABLE CAL 20..."
                        value={itemAlcanceRapido.descripcion}
                        onChange={(e) =>
                          setItemAlcanceRapido({
                            ...itemAlcanceRapido,
                            descripcion: e.target.value
                          })
                        }
                        style={{ ...inputFormStyle, backgroundColor: '#ffffff' }}
                      />
                    </div>

                    <div style={{ gridColumn: 'span 2' }}>
                      <label style={labelFormStyle}>Texto "INCLUYE:" (Opcional)</label>
                      <input
                        type="text"
                        placeholder="Ej: CORTE LASER , DOBLEZ Y ARMADO DE FAJAS..."
                        value={itemAlcanceRapido.incluye}
                        onChange={(e) =>
                          setItemAlcanceRapido({
                            ...itemAlcanceRapido,
                            incluye: e.target.value
                          })
                        }
                        style={{ ...inputFormStyle, backgroundColor: '#ffffff' }}
                      />
                    </div>

                    <div>
                      <label style={labelFormStyle}>Cantidad (Cant.) *</label>
                      <input
                        type="number"
                        step="0.01"
                        value={itemAlcanceRapido.cantidad}
                        onChange={(e) =>
                          setItemAlcanceRapido({
                            ...itemAlcanceRapido,
                            cantidad: e.target.value
                          })
                        }
                        style={{ ...inputFormStyle, backgroundColor: '#ffffff' }}
                      />
                    </div>

                    <div>
                      <label style={labelFormStyle}>P. Unitario US$ *</label>
                      <input
                        type="number"
                        step="0.01"
                        placeholder="205.43"
                        value={itemAlcanceRapido.precioUnitarioUSD}
                        onChange={(e) =>
                          setItemAlcanceRapido({
                            ...itemAlcanceRapido,
                            precioUnitarioUSD: e.target.value
                          })
                        }
                        style={{ ...inputFormStyle, backgroundColor: '#ffffff' }}
                      />
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '10px'
                    }}
                  >
                    <label style={{ fontSize: '12px', fontWeight: '800', color: '#0f172a', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={itemAlcanceRapido.guardarEnBaseDatos}
                        onChange={(e) =>
                          setItemAlcanceRapido({
                            ...itemAlcanceRapido,
                            guardarEnBaseDatos: e.target.checked
                          })
                        }
                      />{' '}
                      Guardar automáticamente esta partida en mi Base de Datos de Partidas (Inventario APU)
                    </label>

                    <button
                      type="button"
                      onClick={agregarPartidaAlPresupuesto}
                      style={{
                        padding: '9px 18px',
                        backgroundColor: '#0284c7',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: '8px',
                        fontWeight: '900',
                        fontSize: '12px',
                        cursor: 'pointer'
                      }}
                    >
                      + Incorporar Partida a la Oferta
                    </button>
                  </div>
                </div>

                {formCotizacion.items.length > 0 && (
                  <div style={{ overflowX: 'auto', marginBottom: '16px' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                      <thead>
                        <tr style={{ backgroundColor: '#dce6f1', textAlign: 'left' }}>
                          <th style={thStyle}>N°</th>
                          <th style={thStyle}>Cod.</th>
                          <th style={thStyle}>Cant.</th>
                          <th style={thStyle}>Capítulo / Sub-Capítulo / Descripción</th>
                          <th style={thStyle}>P.Unitario US$</th>
                          <th style={thStyle}>Total US$</th>
                          <th style={thStyle}>Quitar</th>
                        </tr>
                      </thead>
                      <tbody>
                        {formCotizacion.items.map((it, idx) => (
                          <tr key={it.id || idx} style={{ borderBottom: '1px solid #cbd5e1' }}>
                            <td style={tdStyle}>{idx + 1}</td>
                            <td style={{ ...tdStyle, fontWeight: '800' }}>{it.codigo}</td>
                            <td style={tdStyle}>{it.cantidad}</td>
                            <td style={tdStyle}>
                              <div style={{ fontSize: '10px', fontWeight: '900', color: '#0369a1' }}>
                                {it.capitulo ? `${it.capitulo} ▸ ` : ''}
                                {it.subCapitulo}
                              </div>
                              {it.tituloPartida && (
                                <div style={{ fontWeight: '800' }}>{it.tituloPartida}</div>
                              )}
                              <div>{it.descripcion}</div>
                              {it.incluye && (
                                <div style={{ fontSize: '11px', color: '#334155' }}>
                                  <strong>INCLUYE:</strong> {it.incluye}
                                </div>
                              )}
                            </td>
                            <td style={tdStyle}>${formatoMonedaPropuesta(it.precioUnitarioUSD)}</td>
                            <td style={{ ...tdStyle, fontWeight: '800' }}>
                              ${formatoMonedaPropuesta(it.cantidad * it.precioUnitarioUSD)}
                            </td>
                            <td style={tdStyle}>
                              <button
                                type="button"
                                onClick={() =>
                                  setFormCotizacion((prev) => ({
                                    ...prev,
                                    items: prev.items.filter((_, i) => i !== idx)
                                  }))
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
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div
                  style={{
                    backgroundColor: '#f8fafc',
                    border: '1px solid #cbd5e1',
                    borderRadius: '12px',
                    padding: '14px',
                    marginBottom: '16px',
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
                    gap: '10px'
                  }}
                >
                  <div>
                    <label style={labelFormStyle}>Validez de la Oferta</label>
                    <input
                      type="text"
                      value={formCotizacion.validezDias}
                      onChange={(e) =>
                        setFormCotizacion({ ...formCotizacion, validezDias: e.target.value })
                      }
                      style={inputFormStyle}
                    />
                  </div>
                  <div>
                    <label style={labelFormStyle}>Tiempo de Procura</label>
                    <input
                      type="text"
                      value={formCotizacion.tiempoProcura}
                      onChange={(e) =>
                        setFormCotizacion({ ...formCotizacion, tiempoProcura: e.target.value })
                      }
                      style={inputFormStyle}
                    />
                  </div>
                  <div>
                    <label style={labelFormStyle}>Tiempo de Ejecución</label>
                    <input
                      type="text"
                      value={formCotizacion.tiempoEjecucion}
                      onChange={(e) =>
                        setFormCotizacion({ ...formCotizacion, tiempoEjecucion: e.target.value })
                      }
                      style={inputFormStyle}
                    />
                  </div>
                  <div>
                    <label style={labelFormStyle}>Condiciones de Pago</label>
                    <input
                      type="text"
                      value={formCotizacion.condicionPago}
                      onChange={(e) =>
                        setFormCotizacion({ ...formCotizacion, condicionPago: e.target.value })
                      }
                      style={inputFormStyle}
                    />
                  </div>
                  <div style={{ gridColumn: 'span 2' }}>
                    <label style={labelFormStyle}>
                      Usuario Autorizado que Firma la Propuesta
                    </label>
                    <select
                      value={formCotizacion.firmanteId}
                      onChange={(e) => {
                        const fObj = firmantesConPermiso.find((u) => u.id === e.target.value);
                        if (fObj) {
                          setFormCotizacion((prev) => ({
                            ...prev,
                            firmanteId: fObj.id,
                            firmanteNombre: fObj.nombre,
                            firmanteCargo: `${fObj.cargo || 'Directivo'} — IGC INTEGRA, C.A.`,
                            firmanteEmail: fObj.email
                          }));
                        }
                      }}
                      style={{ ...inputFormStyle, fontWeight: '800', backgroundColor: '#fffbeb' }}
                    >
                      {firmantesConPermiso.map((u) => (
                        <option key={u.id} value={u.id}>
                          ✒️ {u.nombre} ({u.cargo}) {u.firmaImagenBase64 ? '• [Firma Subida]' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '12px'
                  }}
                >
                  <label style={{ fontSize: '12.5px', fontWeight: '800', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={formCotizacion.aplicaIVA}
                      onChange={(e) =>
                        setFormCotizacion({ ...formCotizacion, aplicaIVA: e.target.checked })
                      }
                    />{' '}
                    Desglosar IVA (16%) en el PDF (Si se desmarca, mostrará "PRECIO NO INCLUYE IVA")
                  </label>

                  <div style={{ display: 'flex', gap: '10px' }}>
                    <button
                      type="button"
                      onClick={() => setMostrarConstructorPropuesta(false)}
                      style={btnSecondaryStyle}
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      style={{
                        padding: '10px 22px',
                        backgroundColor: '#059669',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: '8px',
                        fontWeight: '900',
                        cursor: 'pointer'
                      }}
                    >
                      Guardar Propuesta en Expediente de la Sede
                    </button>
                  </div>
                </div>
              </form>
            </div>
          )}

          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '14px',
              border: '1px solid #cbd5e1',
              overflow: 'hidden'
            }}
          >
            <div
              style={{
                padding: '12px 16px',
                backgroundColor: '#f8fafc',
                borderBottom: '1px solid #e2e8f0',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px'
              }}
            >
              <div style={{ position: 'relative', flex: 1 }}>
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
                  placeholder="Buscar propuesta por Oferta N°, Cliente, RIF o At´n..."
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  style={{ ...inputFormStyle, paddingLeft: '34px' }}
                />
              </div>
              <span style={{ fontSize: '12px', fontWeight: '800', color: '#475569' }}>
                Total Propuestas: {presupuestosFiltrados.length}
              </span>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f1f5f9', textAlign: 'left' }}>
                    <th style={thStyle}>Oferta N° / Fecha</th>
                    <th style={thStyle}>Cliente / RIF / At´n</th>
                    <th style={thStyle}>Alcance Principal / Firmante</th>
                    <th style={thStyle}>Sub-Total US$</th>
                    <th style={thStyle}>Estado</th>
                    <th style={thStyle}>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {presupuestosFiltrados.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ padding: '32px', textAlign: 'center', color: '#64748b' }}>
                        No hay propuestas comerciales registradas (En 0). Haz clic en "+ Nueva Propuesta" arriba a la derecha.
                      </td>
                    </tr>
                  ) : (
                    presupuestosFiltrados.map((b) => (
                      <tr key={b.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                        <td style={tdStyle}>
                          <div
                            style={{
                              fontFamily: 'monospace',
                              fontWeight: '900',
                              color: '#0369a1',
                              fontSize: '13px'
                            }}
                          >
                            {b.codigo || b.code}
                          </div>
                          <div style={{ fontSize: '11px', color: '#64748b' }}>
                            📅 {formatearFechaDDMMYYYY(b.fechaEmision)}
                          </div>
                        </td>
                        <td style={tdStyle}>
                          <div style={{ fontWeight: '800', color: '#0f172a' }}>
                            {b.clienteNombre || b.clientName}
                          </div>
                          <div style={{ fontSize: '11px', color: '#475569' }}>
                            RIF: {b.clienteRif || 'N/A'} • <strong>At´n:</strong> {b.atencionA || 'N/A'}
                          </div>
                        </td>
                        <td style={tdStyle}>
                          <div style={{ fontWeight: '700', color: '#1e293b' }}>
                            {b.titulo || b.title}
                          </div>
                          <div style={{ fontSize: '10.5px', color: '#0284c7', fontWeight: '700' }}>
                            ✒️ Firmado por: {b.firmanteNombre || 'Ing. Deivy Meléndez'}
                          </div>
                        </td>
                        <td style={{ ...tdStyle, fontWeight: '900', fontSize: '13px' }}>
                          ${formatoMonedaPropuesta(b.subtotalUSD || b.totalUSD)}
                        </td>
                        <td style={tdStyle}>
                          <span
                            style={{
                              padding: '3px 8px',
                              borderRadius: '6px',
                              fontWeight: '800',
                              fontSize: '11px',
                              backgroundColor: b.conciliado ? '#dcfce7' : '#e0f2fe',
                              color: b.conciliado ? '#166534' : '#0369a1'
                            }}
                          >
                            {b.conciliado ? '✓ Conciliada' : b.estadoComercial || b.status}
                          </span>
                        </td>
                        <td style={tdStyle}>
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            <button
                              onClick={() => imprimirPropuestaOficialPDF(b)}
                              style={btnActionSmall('#0f172a', '#ffffff')}
                            >
                              <Printer size={13} /> Imprimir Propuesta PDF
                            </button>

                            <button
                              onClick={async () => {
                                const ot = await convertBudgetToWorkOrder(b);
                                await cargarTodoElPortal();
                                mostrarAlerta(`OT ${ot.folio} creada en el Tablero Kanban.`);
                              }}
                              style={btnActionSmall('#dcfce7', '#166534')}
                            >
                              <Wrench size={13} /> Crear OT
                            </button>

                            <button
                              onClick={() => abrirEditarPropuesta(b)}
                              style={btnActionSmall('#e0f2fe', '#0369a1')}
                            >
                              <Edit3 size={13} />
                            </button>

                            <button
                              onClick={() => eliminarPropuestaIndividual(b)}
                              style={btnActionSmall('#fee2e2', '#991b1b')}
                              title="Eliminar propuesta definitivamente"
                            >
                              <Trash2 size={13} />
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
        </div>
      )}

      {/* ========================================================================
          MÓDULO 6 — PESTAÑA 2: BASE DE DATOS PROPIA DE PARTIDAS (APU)
         ======================================================================== */}
      {vistaModulo === 'MOD_6_INVENTARIO_PARTIDAS' && (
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
            <div style={{ position: 'relative', flex: '1 1 280px' }}>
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
                placeholder="Buscar en nuestra Base de Datos de Partidas por código, capítulo o descripción..."
                value={busquedaInventarioPartidas}
                onChange={(e) => setBusquedaInventarioPartidas(e.target.value)}
                style={{ ...inputFormStyle, paddingLeft: '34px' }}
              />
            </div>

            <select
              value={filtroCapituloInventario}
              onChange={(e) => setFiltroCapituloInventario(e.target.value)}
              style={{ ...inputFormStyle, width: 'auto', fontWeight: '800' }}
            >
              <option value="TODOS">Todos los Capítulos ({catalogoAPU.length} partidas)</option>
              {capitulosUnicosBD.map((cap, idx) => (
                <option key={idx} value={cap}>
                  {cap}
                </option>
              ))}
            </select>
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
                    <th style={thStyle}>Código</th>
                    <th style={thStyle}>Capítulo / Sub-Capítulo</th>
                    <th style={thStyle}>Título / Descripción / Incluye</th>
                    <th style={thStyle}>Unidad</th>
                    <th style={thStyle}>Precio Unitario US$</th>
                    <th style={thStyle}>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {partidasBDFiltradas.map((item) => (
                    <tr key={item.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                      <td
                        style={{
                          ...tdStyle,
                          fontFamily: 'monospace',
                          fontWeight: '900',
                          color: '#0369a1',
                          fontSize: '13px'
                        }}
                      >
                        {item.codigo}
                      </td>
                      <td style={tdStyle}>
                        <div style={{ fontWeight: '800', color: '#0f172a', fontSize: '11px' }}>
                          {item.capitulo}
                        </div>
                        <div style={{ fontSize: '11px', color: '#0284c7', fontWeight: '700' }}>
                          ▸ {item.subCapitulo}
                        </div>
                      </td>
                      <td style={tdStyle}>
                        {item.tituloPartida && (
                          <div style={{ fontWeight: '800', color: '#0f172a' }}>
                            {item.tituloPartida}
                          </div>
                        )}
                        <div style={{ color: '#334155' }}>{item.descripcion}</div>
                        {item.incluye && (
                          <div style={{ fontSize: '11px', color: '#0f766e', marginTop: '2px' }}>
                            <strong>INCLUYE:</strong> {item.incluye}
                          </div>
                        )}
                      </td>
                      <td style={{ ...tdStyle, fontWeight: '800' }}>{item.unidad}</td>
                      <td style={{ ...tdStyle, fontWeight: '900', fontSize: '13px', color: '#059669' }}>
                        ${formatoMonedaPropuesta(item.precioUnitarioUSD)}
                      </td>
                      <td style={tdStyle}>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button
                            onClick={() => {
                              setFormPartidaBD({
                                id: item.id,
                                codigo: item.codigo,
                                capitulo: item.capitulo || '',
                                subCapitulo: item.subCapitulo || '',
                                tituloPartida: item.tituloPartida || '',
                                descripcion: item.descripcion || '',
                                incluye: item.incluye || '',
                                unidad: item.unidad || 'UND',
                                precioUnitarioUSD: item.precioUnitarioUSD
                              });
                              setModalPartidaBD(true);
                            }}
                            style={btnActionSmall('#e0f2fe', '#0369a1')}
                          >
                            <Edit3 size={13} /> Editar
                          </button>

                          <button
                            onClick={async () => {
                              if (
                                window.confirm(
                                  `¿Eliminar partida ${item.codigo} de la base de datos?`
                                )
                              ) {
                                await deleteMasterCatalogItem(item.id);
                                await cargarTodoElPortal();
                              }
                            }}
                            style={btnActionSmall('#fee2e2', '#991b1b')}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================
          MÓDULO 6 — PESTAÑA 3: INFORMES TÉCNICOS Y CARTAS CORPORATIVAS (CON BOTÓN 🗑️)
         ======================================================================== */}
      {vistaModulo === 'MOD_6_INFORMES_CARTAS' && (
        <div className="no-print" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', flexWrap: 'wrap' }}>
            <button
              onClick={() => abrirNuevoDocumentoCorporativo('CARTA_CORPORATIVA')}
              style={btnActionSmall('#0284c7', '#ffffff')}
            >
              <Plus size={14} /> + Redactar Carta Corporativa
            </button>
            <button
              onClick={() => abrirNuevoDocumentoCorporativo('INFORME_TECNICO')}
              style={btnActionSmall('#059669', '#ffffff')}
            >
              <Plus size={14} /> + Redactar Informe Técnico
            </button>
            
          </div>

          {mostrarEditorDocumento && (
            <div
              style={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                border: '2px solid #0284c7',
                overflow: 'hidden'
              }}
            >
              <div
                style={{
                  backgroundColor: '#0f172a',
                  color: '#ffffff',
                  padding: '14px 20px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}
              >
                <div style={{ fontWeight: '800', fontSize: '15px' }}>
                  Editor Oficial — {formDocumento.codigoDocumento}
                </div>
                <button
                  onClick={() => setMostrarEditorDocumento(false)}
                  style={btnCloseModalStyle}
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={guardarInformeOCarta} style={{ padding: '20px' }}>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                    gap: '12px',
                    marginBottom: '14px'
                  }}
                >
                  <div>
                    <label style={labelFormStyle}>Sede Principal (Autocompleta Datos)</label>
                    <select
                      value={formDocumento.sedeId}
                      onChange={(e) => {
                        const sObj = sedes.find((s) => s.id === e.target.value);
                        if (sObj) {
                          setFormDocumento((prev) => ({
                            ...prev,
                            sedeId: sObj.id,
                            codigoCliente: sObj.codigo,
                            clienteNombre: sObj.nombre.toUpperCase(),
                            clienteRif: sObj.rifCliente || 'J-00000000-0',
                            direccionFiscal: sObj.direccionFiscal || '',
                            telefonoCliente: sObj.telefonoCliente || '',
                            atencionA: sObj.atencionContacto || 'Dirección'
                          }));
                        }
                      }}
                      style={{ ...inputFormStyle, fontWeight: '800', backgroundColor: '#eff6ff' }}
                    >
                      <option value="">-- Seleccionar Sede o editar abajo --</option>
                      {sedes.map((s) => (
                        <option key={s.id} value={s.id}>
                          🏥 {s.codigo} — {s.nombre}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label style={labelFormStyle}>Cliente / Institución *</label>
                    <input
                      type="text"
                      required
                      value={formDocumento.clienteNombre}
                      onChange={(e) =>
                        setFormDocumento({
                          ...formDocumento,
                          clienteNombre: e.target.value.toUpperCase()
                        })
                      }
                      style={inputFormStyle}
                    />
                  </div>

                  <div>
                    <label style={labelFormStyle}>Código Documento *</label>
                    <input
                      type="text"
                      required
                      value={formDocumento.codigoDocumento}
                      onChange={(e) =>
                        setFormDocumento({
                          ...formDocumento,
                          codigoDocumento: e.target.value
                        })
                      }
                      style={{ ...inputFormStyle, fontWeight: '900', color: '#0369a1' }}
                    />
                  </div>

                  <div>
                    <label style={labelFormStyle}>Atención a (At´n:) *</label>
                    <input
                      type="text"
                      required
                      value={formDocumento.atencionA}
                      onChange={(e) =>
                        setFormDocumento({ ...formDocumento, atencionA: e.target.value })
                      }
                      style={inputFormStyle}
                    />
                  </div>

                  <div style={{ gridColumn: '1 / -1' }}>
                    <label style={labelFormStyle}>Asunto Oficial *</label>
                    <input
                      type="text"
                      required
                      value={formDocumento.asunto}
                      onChange={(e) =>
                        setFormDocumento({ ...formDocumento, asunto: e.target.value })
                      }
                      style={{ ...inputFormStyle, fontWeight: '800' }}
                    />
                  </div>
                </div>

                <div style={{ marginBottom: '14px' }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '6px'
                    }}
                  >
                    <label style={{ ...labelFormStyle, margin: 0 }}>Cuerpo del Documento *</label>
                    <button
                      type="button"
                      disabled={generandoInformeIA}
                      onClick={redactarInformeConIA}
                      style={btnActionSmall('#4f46e5', '#ffffff')}
                    >
                      <Sparkles size={13} />{' '}
                      {generandoInformeIA ? 'Redactando...' : 'Redactar con IA NFPA 99'}
                    </button>
                  </div>
                  <textarea
                    rows={6}
                    required
                    value={formDocumento.cuerpoTexto}
                    onChange={(e) =>
                      setFormDocumento({ ...formDocumento, cuerpoTexto: e.target.value })
                    }
                    style={inputFormStyle}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                  <button
                    type="button"
                    onClick={() => setMostrarEditorDocumento(false)}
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
                    Guardar en Expediente de la Sede
                  </button>
                </div>
              </form>
            </div>
          )}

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
                    <th style={thStyle}>Código / Fecha</th>
                    <th style={thStyle}>Sede / Cliente / At´n</th>
                    <th style={thStyle}>Asunto / Firmante</th>
                    <th style={thStyle}>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {documentosFiltrados.length === 0 ? (
                    <tr>
                      <td colSpan={4} style={{ padding: '32px', textAlign: 'center', color: '#64748b' }}>
                        No hay informes ni cartas registradas (En 0).
                      </td>
                    </tr>
                  ) : (
                    documentosFiltrados.map((d) => (
                      <tr key={d.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                        <td style={tdStyle}>
                          <div style={{ fontFamily: 'monospace', fontWeight: '900', color: '#0369a1' }}>
                            {d.codigoDocumento}
                          </div>
                          <div style={{ fontSize: '11px', color: '#64748b' }}>
                            {formatearFechaDDMMYYYY(d.fechaEmision)}
                          </div>
                        </td>
                        <td style={tdStyle}>
                          <div style={{ fontWeight: '800' }}>{d.clienteNombre}</div>
                          <div style={{ fontSize: '11px', color: '#64748b' }}>At´n: {d.atencionA}</div>
                        </td>
                        <td style={tdStyle}>
                          <div style={{ fontWeight: '700' }}>{d.asunto}</div>
                          <div style={{ fontSize: '10.5px', color: '#0284c7', fontWeight: '700' }}>
                            ✒️ Firma: {d.firmanteNombre || 'Ing. Deivy Meléndez'}
                          </div>
                        </td>
                        <td style={tdStyle}>
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <button
                              onClick={() => imprimirDocumentoCorporativoPDF(d)}
                              style={btnActionSmall('#0f172a', '#ffffff')}
                            >
                              <Printer size={13} /> Imprimir PDF Firmado
                            </button>
                            <button
                              onClick={() => {
                                setFormDocumento(d);
                                setMostrarEditorDocumento(true);
                              }}
                              style={btnActionSmall('#e0f2fe', '#0369a1')}
                            >
                              <Edit3 size={13} />
                            </button>
                            <button
                              onClick={() => eliminarDocumentoCorporativoIndividual(d)}
                              style={btnActionSmall('#fee2e2', '#991b1b')}
                              title="Eliminar Carta o Informe definitivamente"
                            >
                              <Trash2 size={13} />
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
        </div>
      )}

      {/* ========================================================================
          MÓDULO 7 — PESTAÑA 1: FACTURACIÓN DE VENTAS SENIAT (MULTI-FACTURA) Y CONCILIACIÓN
         ======================================================================== */}
      {vistaModulo === 'MOD_7_FISCAL' && (
        <div className="no-print" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div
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
                borderBottom: '1px solid #e2e8f0',
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px'
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '900', color: '#0f172a' }}>
                  Matriz Fiscal SENIAT — Multi-Facturación por Trabajo (Anticipos / Cortes) y Conciliación
                </h3>
                <span style={{ fontSize: '11.5px', color: '#64748b' }}>
                  Puedes cargar varias facturas a un mismo presupuesto y conciliar cada una eligiendo la cuenta destino (Bs, Efectivo USD, Custodia o Digital)
                </span>
              </div>
              <button
                onClick={exportarSabanaSENIATExcel}
                style={btnActionSmall('#059669', '#ffffff')}
              >
                <FileSpreadsheet size={15} /> Exportar Libro SENIAT (.xlsx)
              </button>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f1f5f9', textAlign: 'left' }}>
                    <th style={thStyle}>Oferta / Facturas Emitidas</th>
                    <th style={thStyle}>Cliente / Proyecto</th>
                    <th style={thStyle}>1. Estado Comercial</th>
                    <th style={thStyle}>2. Estado Trabajo / OT</th>
                    <th style={thStyle}>Presupuesto vs. Facturado</th>
                    <th style={thStyle}>Estado Conciliación</th>
                    <th style={thStyle}>Operaciones Fiscales</th>
                  </tr>
                </thead>
                <tbody>
                  {presupuestosFiltrados.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ padding: '32px', textAlign: 'center', color: '#64748b' }}>
                        No hay proyectos ni facturas activas en este momento.
                      </td>
                    </tr>
                  ) : (
                    presupuestosFiltrados.map((b) => {
                      const infoOT = obtenerEstadoRealOT(b);
                      const facturas = obtenerFacturasNormalizadasDePresupuesto(b);
                      const totalPresupuesto = Number(b.subtotalUSD || b.totalUSD || 0);
                      const totalNetoFacturas =
                        facturas.length > 0
                          ? facturas.reduce((acc, f) => acc + Number(f.netoACobrarUSD || 0), 0)
                          : Number(b.netoCobradoUSD || b.totalUSD || 0);

                      const facturasConciliadasCount = facturas.filter((f) => f.conciliada).length;
                      const estaTotalmenteConciliado =
                        Boolean(b.conciliado || b.conciliadoEnTesoreria) ||
                        (facturas.length > 0 && facturasConciliadasCount === facturas.length);

                      return (
                        <tr key={b.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                          <td style={tdStyle}>
                            <div style={{ fontFamily: 'monospace', fontWeight: '900', color: '#0369a1' }}>
                              {b.codigo || b.code}
                            </div>
                            {facturas.length === 0 ? (
                              <div style={{ fontSize: '11px', color: '#64748b' }}>
                                Sin facturas emitidas aún
                              </div>
                            ) : (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', marginTop: '4px' }}>
                                {facturas.map((f) => (
                                  <div
                                    key={f.id}
                                    style={{
                                      fontSize: '10.5px',
                                      fontWeight: '800',
                                      padding: '2px 6px',
                                      borderRadius: '5px',
                                      backgroundColor: f.conciliada ? '#dcfce7' : '#fef3c7',
                                      color: f.conciliada ? '#166534' : '#92400e'
                                    }}
                                  >
                                    🧾 {f.numeroFacturaFiscal} ({f.conceptoTramo}): $
                                    {formatoMonedaPropuesta(f.netoACobrarUSD)}{' '}
                                    {f.conciliada ? '✓ Conciliada' : '⏳ Pendiente'}
                                  </div>
                                ))}
                              </div>
                            )}
                          </td>

                          <td style={tdStyle}>
                            <div style={{ fontWeight: '800' }}>{b.clienteNombre}</div>
                            <div style={{ fontSize: '11px', color: '#64748b' }}>{b.titulo}</div>
                          </td>

                          <td style={tdStyle}>
                            <select
                              value={b.estadoComercial || b.status || 'Borrador'}
                              onChange={(e) => cambiarEstadoComercialDirecto(b, e.target.value)}
                              style={{
                                padding: '6px 10px',
                                borderRadius: '8px',
                                border: '1.5px solid #0284c7',
                                fontWeight: '800',
                                fontSize: '11.5px',
                                backgroundColor: '#f0f9ff'
                              }}
                            >
                              {ESTADOS_COMERCIALES.map((est) => (
                                <option key={est} value={est}>
                                  {est}
                                </option>
                              ))}
                            </select>
                          </td>

                          <td style={tdStyle}>
                            <span
                              style={{
                                display: 'inline-block',
                                padding: '5px 10px',
                                borderRadius: '8px',
                                backgroundColor: infoOT.bg,
                                color: infoOT.color,
                                border: `1.5px solid ${infoOT.borde}`,
                                fontWeight: '900',
                                fontSize: '11px'
                              }}
                            >
                              {infoOT.etiqueta}
                            </span>
                          </td>

                          <td style={tdStyle}>
                            <div style={{ fontWeight: '800', color: '#0f172a' }}>
                              Oferta: ${formatoMonedaPropuesta(totalPresupuesto)}
                            </div>
                            <div style={{ fontSize: '11px', fontWeight: '800', color: '#059669' }}>
                              Neto Facturado: ${formatoMonedaPropuesta(totalNetoFacturas)} (
                              {facturas.length} fact.)
                            </div>
                          </td>

                          <td style={tdStyle}>
                            {estaTotalmenteConciliado ? (
                              <div
                                style={{
                                  display: 'inline-flex',
                                  flexDirection: 'column',
                                  padding: '5px 10px',
                                  borderRadius: '8px',
                                  backgroundColor: '#dcfce7',
                                  border: '1.5px solid #10b981',
                                  color: '#065f46',
                                  fontWeight: '900',
                                  fontSize: '11px'
                                }}
                              >
                                <span>✓ CONCILIADA</span>
                                <span style={{ fontSize: '9.5px', fontWeight: '700' }}>
                                  {b.cuentaConciliacionNombre ||
                                    facturas[facturas.length - 1]?.cuentaDestinoNombre ||
                                    'En Tesorería'}
                                </span>
                              </div>
                            ) : facturasConciliadasCount > 0 ? (
                              <span
                                style={{
                                  padding: '4px 8px',
                                  borderRadius: '6px',
                                  backgroundColor: '#fef3c7',
                                  color: '#92400e',
                                  fontWeight: '800',
                                  fontSize: '11px'
                                }}
                              >
                                Parcial ({facturasConciliadasCount}/{facturas.length} Conciliadas)
                              </span>
                            ) : (
                              <span
                                style={{
                                  padding: '4px 8px',
                                  borderRadius: '6px',
                                  backgroundColor: '#f1f5f9',
                                  color: '#64748b',
                                  fontWeight: '800',
                                  fontSize: '11px'
                                }}
                              >
                                Pendiente Conciliar
                              </span>
                            )}
                          </td>

                          <td style={tdStyle}>
                            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                              <button
                                onClick={() => abrirModalLiquidacionSENIAT(b)}
                                style={btnActionSmall('#0f172a', '#38bdf8')}
                                title="Agregar una o varias facturas (Anticipo, Avance, Finiquito) a este trabajo"
                              >
                                <Landmark size={13} /> + Facturas ({facturas.length})
                              </button>

                              {estaTotalmenteConciliado ? (
                                <button
                                  type="button"
                                  onClick={() => abrirModalLiquidacionSENIAT(b)}
                                  style={btnActionSmall('#dcfce7', '#166534')}
                                  title="Esta propuesta ya tiene sus facturas conciliadas. Haz clic para ver el desglose o agregar otra factura."
                                >
                                  <CheckCircle2 size={13} /> ✓ Conciliada
                                </button>
                              ) : (
                                <button
                                  onClick={() => abrirModalConciliarTesoreria(b)}
                                  style={btnActionSmall('#059669', '#ffffff')}
                                  title="Conciliar pago eligiendo a qué cuenta o custodia ingresa"
                                >
                                  <DollarSign size={13} /> Conciliar
                                </button>
                              )}

                              <button
                                onClick={() => eliminarPropuestaIndividual(b)}
                                style={btnActionSmall('#fee2e2', '#991b1b')}
                                title="Eliminar registro"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================
          MÓDULO 7 — PESTAÑA 2: LIBRO DE COMPRAS Y GASTOS (CON Y SIN FACTURA)
         ======================================================================== */}
      {vistaModulo === 'MOD_7_COMPRAS_GASTOS' && (
        <div className="no-print" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div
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
                borderBottom: '1px solid #e2e8f0',
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px'
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '900', color: '#0f172a' }}>
                  Libro de Compras y Gastos Operativos (Con Factura Fiscal SENIAT o Sin Factura)
                </h3>
                <span style={{ fontSize: '11.5px', color: '#64748b' }}>
                  Todos los gastos cargados aquí o en las OTs descuentan automáticamente de la cuenta elegida (Bs, Efectivo USD, Custodia o Digital)
                </span>
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  onClick={() => setModalGastoFiscal(true)}
                  style={btnActionSmall('#ea580c', '#ffffff')}
                >
                  <Plus size={14} /> + Registrar Factura de Gasto / Compra
                </button>
                <button
                  onClick={exportarSabanaSENIATExcel}
                  style={btnActionSmall('#059669', '#ffffff')}
                >
                  <FileSpreadsheet size={14} /> Exportar Excel
                </button>
              </div>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f1f5f9', textAlign: 'left' }}>
                    <th style={thStyle}>Fecha / Factura de Compra</th>
                    <th style={thStyle}>Proveedor / RIF</th>
                    <th style={thStyle}>Categoría / Concepto / OT</th>
                    <th style={thStyle}>Cuenta Pagadora</th>
                    <th style={thStyle}>Monto Equivalente USD</th>
                    <th style={thStyle}>Eliminar</th>
                  </tr>
                </thead>
                <tbody>
                  {transaccionesGastos.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ padding: '32px', textAlign: 'center', color: '#64748b' }}>
                        No hay gastos ni facturas de compra registradas (En 0).
                      </td>
                    </tr>
                  ) : (
                    transaccionesGastos.map((g) => (
                      <tr key={g.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                        <td style={tdStyle}>
                          <div style={{ fontWeight: '800', color: '#0f172a' }}>{g.fecha}</div>
                          {g.tieneFacturaFiscal || g.numeroFacturaFiscal ? (
                            <span
                              style={{
                                display: 'inline-block',
                                padding: '2px 6px',
                                borderRadius: '5px',
                                backgroundColor: '#e0f2fe',
                                color: '#0369a1',
                                fontWeight: '800',
                                fontSize: '10.5px'
                              }}
                            >
                              🧾 Fact: {g.numeroFacturaFiscal} (Ctrl: {g.numeroControlSENIAT || 'S/N'})
                            </span>
                          ) : (
                            <span style={{ fontSize: '10.5px', color: '#64748b' }}>
                              Sin Factura Fiscal (Recibo Simple)
                            </span>
                          )}
                        </td>
                        <td style={tdStyle}>
                          <div style={{ fontWeight: '800' }}>{g.proveedor || 'Proveedor General'}</div>
                          {g.rifProveedor && (
                            <div style={{ fontSize: '11px', color: '#64748b' }}>
                              RIF: {g.rifProveedor}
                            </div>
                          )}
                        </td>
                        <td style={tdStyle}>
                          <div style={{ fontWeight: '700', color: '#1e293b' }}>{g.concepto}</div>
                          <div style={{ fontSize: '10.5px', color: '#0284c7', fontWeight: '700' }}>
                            {g.categoria} {g.otFolio ? `• Vinculado a ${g.otFolio}` : ''}
                          </div>
                        </td>
                        <td style={{ ...tdStyle, fontWeight: '700', color: '#334155' }}>
                          {g.cuentaPagadoraNombre || (g.estado === 'PENDIENTE' ? '⏳ Por Pagar (CxP)' : 'Tesorería General')}
                        </td>
                        <td style={{ ...tdStyle, fontWeight: '900', color: '#dc2626', fontSize: '13px' }}>
                          -${formatoMonedaPropuesta(g.montoUSD || g.amount)} US$
                        </td>
                        <td style={tdStyle}>
                          <button
                            onClick={() => eliminarGastoDelLibro(g)}
                            style={btnActionSmall('#fee2e2', '#991b1b')}
                            title="Eliminar gasto y revertir saldo"
                          >
                            <Trash2 size={13} /> Borrar
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================
          MODAL: GESTIÓN DE MI FIRMA DIGITAL Y PERMISOS DE FIRMA POR USUARIO
         ======================================================================== */}
      {modalFirmasAbierto && (
        <div style={modalOverlayStyle} className="no-print">
          <div
            style={{
              ...modalCardStyle,
              maxWidth: '720px',
              maxHeight: '90vh',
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
                  FIRMAS DIGITALES OFICIALES • IGC INTEGRA, C.A.
                </span>
                <h3 style={{ margin: '2px 0 0 0', fontSize: '16px', fontWeight: '800' }}>
                  Subir Mi Firma Digital — {perfilUsuarioConectado.nombre}
                </h3>
              </div>
              <button onClick={() => setModalFirmasAbierto(false)} style={btnCloseModalStyle}>
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '20px 24px', overflowY: 'auto', flex: 1 }}>
              <div
                style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: '12px',
                  padding: '16px',
                  marginBottom: '18px'
                }}
              >
                <div style={{ display: 'flex', gap: '8px', marginBottom: '14px' }}>
                  <button
                    type="button"
                    onClick={() => setModoCapturaFirma('SUBIR_IMAGEN')}
                    style={{
                      flex: 1,
                      padding: '9px',
                      borderRadius: '8px',
                      border: '1px solid #0284c7',
                      backgroundColor:
                        modoCapturaFirma === 'SUBIR_IMAGEN' ? '#0284c7' : '#ffffff',
                      color: modoCapturaFirma === 'SUBIR_IMAGEN' ? '#ffffff' : '#0284c7',
                      fontWeight: '800',
                      fontSize: '12px',
                      cursor: 'pointer'
                    }}
                  >
                    1. Subir Archivo de Firma (PNG / JPG)
                  </button>

                  <button
                    type="button"
                    onClick={() => setModoCapturaFirma('PIZARRA')}
                    style={{
                      flex: 1,
                      padding: '9px',
                      borderRadius: '8px',
                      border: '1px solid #0284c7',
                      backgroundColor: modoCapturaFirma === 'PIZARRA' ? '#0284c7' : '#ffffff',
                      color: modoCapturaFirma === 'PIZARRA' ? '#ffffff' : '#0284c7',
                      fontWeight: '800',
                      fontSize: '12px',
                      cursor: 'pointer'
                    }}
                  >
                    2. Dibujar Firma en Pizarra Digital
                  </button>
                </div>

                {modoCapturaFirma === 'SUBIR_IMAGEN' ? (
                  <div style={{ textAlign: 'center', padding: '12px' }}>
                    <label
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '12px 20px',
                        backgroundColor: '#0f172a',
                        color: '#38bdf8',
                        borderRadius: '10px',
                        fontWeight: '900',
                        fontSize: '13px',
                        cursor: 'pointer'
                      }}
                    >
                      <Upload size={17} /> Seleccionar Imagen de Firma desde mi PC o Teléfono
                      <input
                        type="file"
                        accept="image/*"
                        onChange={manejarSubidaImagenFirma}
                        style={{ display: 'none' }}
                      />
                    </label>
                  </div>
                ) : (
                  <div>
                    <div
                      style={{
                        border: '2px dashed #0284c7',
                        borderRadius: '10px',
                        backgroundColor: '#ffffff',
                        overflow: 'hidden',
                        touchAction: 'none',
                        marginBottom: '10px'
                      }}
                    >
                      <canvas
                        ref={canvasFirmaRef}
                        width={580}
                        height={150}
                        onMouseDown={iniciarTrazoPizarraFirma}
                        onMouseMove={moverTrazoPizarraFirma}
                        onMouseUp={finalizarTrazoPizarraFirma}
                        onMouseLeave={finalizarTrazoPizarraFirma}
                        onTouchStart={iniciarTrazoPizarraFirma}
                        onTouchMove={moverTrazoPizarraFirma}
                        onTouchEnd={finalizarTrazoPizarraFirma}
                        style={{ width: '100%', height: '150px', display: 'block', cursor: 'crosshair' }}
                      />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                      <button
                        type="button"
                        onClick={limpiarCanvasMiFirma}
                        style={btnSecondaryStyle}
                      >
                        <RotateCcw size={13} /> Limpiar Trazo
                      </button>
                      <button
                        type="button"
                        onClick={guardarFirmaDesdePizarra}
                        style={btnActionSmall('#059669', '#ffffff')}
                      >
                        Guardar Firma Trazada
                      </button>
                    </div>
                  </div>
                )}

                {perfilUsuarioConectado.firmaImagenBase64 && (
                  <div
                    style={{
                      marginTop: '14px',
                      padding: '12px',
                      backgroundColor: '#ffffff',
                      border: '1px solid #86efac',
                      borderRadius: '10px',
                      textAlign: 'center'
                    }}
                  >
                    <div style={{ fontSize: '11px', fontWeight: '800', color: '#065f46', marginBottom: '6px' }}>
                      ✓ TU FIRMA DIGITAL ACTUAL ACTIVA:
                    </div>
                    <img
                      src={perfilUsuarioConectado.firmaImagenBase64}
                      alt="Mi Firma"
                      style={{ maxHeight: '65px', objectFit: 'contain' }}
                    />
                    <div style={{ marginTop: '8px' }}>
                      <button
                        type="button"
                        onClick={eliminarMiFirmaGuardada}
                        style={btnActionSmall('#fee2e2', '#991b1b')}
                      >
                        Eliminar imagen de firma
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {esCEO && (
                <div>
                  <div
                    style={{
                      fontSize: '12px',
                      fontWeight: '900',
                      color: '#0f172a',
                      textTransform: 'uppercase',
                      marginBottom: '10px'
                    }}
                  >
                    🛡️ Control de Permisos de Firma por Usuario (Exclusivo CEO)
                  </div>
                  <div style={{ display: 'grid', gap: '8px' }}>
                    {usuariosFirmantes.map((u) => {
                      const esCuentaCEO =
                        u.rol === 'CEO' ||
                        u.email?.toLowerCase() === 'deivy.melendez@igcintegra.com';
                      const autorizado = esCuentaCEO || Boolean(u.permisoFirma);

                      return (
                        <div
                          key={u.id || u.email}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '10px 14px',
                            backgroundColor: '#ffffff',
                            border: '1px solid #cbd5e1',
                            borderRadius: '10px',
                            fontSize: '12px'
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: '800', color: '#0f172a' }}>
                              {u.nombre}{' '}
                              <span style={{ fontSize: '11px', color: '#0284c7' }}>
                                ({u.cargo || u.rol})
                              </span>
                            </div>
                            <div style={{ fontSize: '11px', color: '#64748b' }}>
                              {u.email} •{' '}
                              {u.firmaImagenBase64
                                ? '✅ Tiene firma cargada'
                                : 'Sin imagen subida aún'}
                            </div>
                          </div>

                          {esCuentaCEO ? (
                            <span
                              style={{
                                padding: '4px 10px',
                                backgroundColor: '#dcfce7',
                                color: '#166534',
                                borderRadius: '999px',
                                fontSize: '11px',
                                fontWeight: '900'
                              }}
                            >
                              CEO Autorizado Permanente
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={async () => {
                                const actualizada = await toggleUserSignaturePermission(
                                  u.id,
                                  u.email,
                                  !autorizado
                                );
                                setUsuariosFirmantes(actualizada);
                              }}
                              style={{
                                padding: '6px 12px',
                                borderRadius: '999px',
                                border: 'none',
                                backgroundColor: autorizado ? '#10b981' : '#cbd5e1',
                                color: autorizado ? '#ffffff' : '#334155',
                                fontWeight: '800',
                                fontSize: '11px',
                                cursor: 'pointer'
                              }}
                            >
                              {autorizado ? '✓ Permiso de Firma ACTIVO' : 'Sin Permiso (Clic para Autorizar)'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================
          MODAL BUSCADOR DE PARTIDAS DE LA BASE DE DATOS DENTRO DEL PRESUPUESTO
         ======================================================================== */}
      {modalBuscadorPartidasEnPresupuesto && (
        <div style={modalOverlayStyle} className="no-print">
          <div
            style={{
              ...modalCardStyle,
              maxWidth: '860px',
              maxHeight: '88vh',
              display: 'flex',
              flexDirection: 'column'
            }}
          >
            <div
              style={{
                backgroundColor: '#0f172a',
                color: '#ffffff',
                padding: '16px 20px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <div>
                <span style={{ fontSize: '10.5px', color: '#38bdf8', fontWeight: '800' }}>
                  BASE DE DATOS DE PARTIDAS DE IGC INTEGRA, C.A.
                </span>
                <h3 style={{ margin: '2px 0 0 0', fontSize: '16px', fontWeight: '800' }}>
                  Buscar Partida para Incorporar al Presupuesto
                </h3>
              </div>
              <button
                onClick={() => setModalBuscadorPartidasEnPresupuesto(false)}
                style={btnCloseModalStyle}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '16px 20px', overflowY: 'auto', flex: 1 }}>
              <input
                type="text"
                placeholder="Escribe código (MAT-01), capítulo, acero, chiller, vacío, pintura..."
                value={queryBuscadorModal}
                onChange={(e) => setQueryBuscadorModal(e.target.value)}
                style={{ ...inputFormStyle, marginBottom: '12px' }}
              />

              <div style={{ display: 'grid', gap: '8px' }}>
                {catalogoAPU
                  .filter((it) =>
                    `${it.codigo} ${it.capitulo || ''} ${it.subCapitulo || ''} ${
                      it.tituloPartida || ''
                    } ${it.descripcion || ''}`
                      .toLowerCase()
                      .includes(queryBuscadorModal.toLowerCase())
                  )
                  .map((it) => (
                    <div
                      key={it.id}
                      style={{
                        border: '1px solid #cbd5e1',
                        borderRadius: '10px',
                        padding: '10px 14px',
                        backgroundColor: '#f8fafc',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '12px'
                      }}
                    >
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: '10.5px', fontWeight: '900', color: '#0284c7' }}>
                          {it.capitulo} ▸ {it.subCapitulo}
                        </div>
                        <div style={{ fontWeight: '900', color: '#0f172a', fontSize: '12.5px' }}>
                          {it.codigo} — {it.tituloPartida || it.descripcion.slice(0, 65)}
                        </div>
                        <div style={{ fontSize: '11.5px', color: '#334155' }}>
                          {it.descripcion}
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontWeight: '900', color: '#059669', fontSize: '13.5px' }}>
                            ${formatoMonedaPropuesta(it.precioUnitarioUSD)}
                          </div>
                          <span style={{ fontSize: '10px', color: '#64748b' }}>
                            por {it.unidad}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => seleccionarPartidaDeBaseDatosParaOferta(it, false)}
                          style={btnActionSmall('#e0f2fe', '#0369a1')}
                        >
                          Cargar en Editor
                        </button>

                        <button
                          type="button"
                          onClick={() => seleccionarPartidaDeBaseDatosParaOferta(it, true)}
                          style={btnActionSmall('#059669', '#ffffff')}
                        >
                          + Agregar Directo
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================
          MODAL CREAR / EDITAR PARTIDA EN LA BASE DE DATOS MAESTRA
         ======================================================================== */}
      {modalPartidaBD && (
        <div style={modalOverlayStyle} className="no-print">
          <div style={{ ...modalCardStyle, maxWidth: '640px' }}>
            <div
              style={{
                backgroundColor: '#0f172a',
                color: '#ffffff',
                padding: '16px 20px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800' }}>
                Guardar Partida en Base de Datos Maestra de IGC INTEGRA
              </h3>
              <button onClick={() => setModalPartidaBD(false)} style={btnCloseModalStyle}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={guardarPartidaEnBaseDatos} style={{ padding: '20px' }}>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '12px',
                  marginBottom: '16px'
                }}
              >
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={labelFormStyle}>Capítulo Principal *</label>
                  <input
                    type="text"
                    required
                    value={formPartidaBD.capitulo}
                    onChange={(e) =>
                      setFormPartidaBD({ ...formPartidaBD, capitulo: e.target.value })
                    }
                    style={inputFormStyle}
                  />
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={labelFormStyle}>Sub-Capítulo *</label>
                  <input
                    type="text"
                    required
                    value={formPartidaBD.subCapitulo}
                    onChange={(e) =>
                      setFormPartidaBD({ ...formPartidaBD, subCapitulo: e.target.value })
                    }
                    style={inputFormStyle}
                  />
                </div>

                <div>
                  <label style={labelFormStyle}>Código de Partida *</label>
                  <input
                    type="text"
                    required
                    value={formPartidaBD.codigo}
                    onChange={(e) =>
                      setFormPartidaBD({ ...formPartidaBD, codigo: e.target.value })
                    }
                    style={inputFormStyle}
                  />
                </div>

                <div>
                  <label style={labelFormStyle}>Título Corto en Negrita</label>
                  <input
                    type="text"
                    value={formPartidaBD.tituloPartida}
                    onChange={(e) =>
                      setFormPartidaBD({ ...formPartidaBD, tituloPartida: e.target.value })
                    }
                    style={inputFormStyle}
                  />
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={labelFormStyle}>Descripción Técnica Detallada *</label>
                  <textarea
                    rows={3}
                    required
                    value={formPartidaBD.descripcion}
                    onChange={(e) =>
                      setFormPartidaBD({ ...formPartidaBD, descripcion: e.target.value })
                    }
                    style={inputFormStyle}
                  />
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={labelFormStyle}>Incluye (Opcional)</label>
                  <input
                    type="text"
                    value={formPartidaBD.incluye}
                    onChange={(e) =>
                      setFormPartidaBD({ ...formPartidaBD, incluye: e.target.value })
                    }
                    style={inputFormStyle}
                  />
                </div>

                <div>
                  <label style={labelFormStyle}>Unidad de Medida</label>
                  <select
                    value={formPartidaBD.unidad}
                    onChange={(e) =>
                      setFormPartidaBD({ ...formPartidaBD, unidad: e.target.value })
                    }
                    style={inputFormStyle}
                  >
                    {UNIDADES_PARTIDA.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={labelFormStyle}>Precio Unitario Referencial (US$) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={formPartidaBD.precioUnitarioUSD}
                    onChange={(e) =>
                      setFormPartidaBD({
                        ...formPartidaBD,
                        precioUnitarioUSD: e.target.value
                      })
                    }
                    style={inputFormStyle}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setModalPartidaBD(false)}
                  style={btnSecondaryStyle}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  style={{
                    padding: '10px 18px',
                    backgroundColor: '#059669',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    fontWeight: '900',
                    cursor: 'pointer'
                  }}
                >
                  Guardar en Inventario de Partidas
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================
          MODAL MULTI-FACTURACIÓN SENIAT (ANTICIPOS, AVANCES Y FINIQUITOS POR TRABAJO)
         ======================================================================== */}
      {modalFiscalSENIAT.abierto && modalFiscalSENIAT.presupuesto && (
        <div style={modalOverlayStyle} className="no-print">
          <div
            style={{
              ...modalCardStyle,
              maxWidth: '760px',
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column'
            }}
          >
            <div
              style={{
                backgroundColor: '#065f46',
                color: '#ffffff',
                padding: '16px 20px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <div>
                <div style={{ fontSize: '10.5px', fontWeight: '800', opacity: 0.9 }}>
                  GESTIÓN DE MÚLTIPLES FACTURAS POR PROYECTO • ANTICIPOS Y FINIQUITOS
                </div>
                <h3 style={{ margin: '2px 0 0 0', fontSize: '16px', fontWeight: '800' }}>
                  Expediente Fiscal SENIAT — {modalFiscalSENIAT.presupuesto.codigo} ({modalFiscalSENIAT.presupuesto.clienteNombre})
                </h3>
              </div>
              <button
                onClick={() => setModalFiscalSENIAT({ ...modalFiscalSENIAT, abierto: false })}
                style={btnCloseModalStyle}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '20px', overflowY: 'auto', flex: 1 }}>
              {/* Resumen de Facturación del Trabajo */}
              {(() => {
                const b = modalFiscalSENIAT.presupuesto;
                const facturas = obtenerFacturasNormalizadasDePresupuesto(b);
                const totalPresupuesto = Number(b.subtotalUSD || b.totalUSD || 0);
                const totalBaseFacturado = facturas.reduce(
                  (acc, f) => acc + Number(f.montoBaseUSD || 0),
                  0
                );
                const totalConciliado = facturas
                  .filter((f) => f.conciliada)
                  .reduce((acc, f) => acc + Number(f.netoACobrarUSD || 0), 0);
                const pendientePorFacturar = Math.max(
                  0,
                  Number((totalPresupuesto - totalBaseFacturado).toFixed(2))
                );

                return (
                  <div style={{ marginBottom: '18px' }}>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(4, 1fr)',
                        gap: '10px',
                        marginBottom: '14px'
                      }}
                    >
                      <div style={{ padding: '10px', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                        <div style={{ fontSize: '10px', fontWeight: '800', color: '#64748b' }}>
                          TOTAL PRESUPUESTO
                        </div>
                        <div style={{ fontSize: '15px', fontWeight: '900', color: '#0f172a' }}>
                          ${formatoMonedaPropuesta(totalPresupuesto)}
                        </div>
                      </div>
                      <div style={{ padding: '10px', backgroundColor: '#eff6ff', borderRadius: '8px', border: '1px solid #93c5fd' }}>
                        <div style={{ fontSize: '10px', fontWeight: '800', color: '#0369a1' }}>
                          BASE FACTURADA ({facturas.length})
                        </div>
                        <div style={{ fontSize: '15px', fontWeight: '900', color: '#0284c7' }}>
                          ${formatoMonedaPropuesta(totalBaseFacturado)}
                        </div>
                      </div>
                      <div style={{ padding: '10px', backgroundColor: '#fffbeb', borderRadius: '8px', border: '1px solid #fde68a' }}>
                        <div style={{ fontSize: '10px', fontWeight: '800', color: '#92400e' }}>
                          POR FACTURAR
                        </div>
                        <div style={{ fontSize: '15px', fontWeight: '900', color: '#d97706' }}>
                          ${formatoMonedaPropuesta(pendientePorFacturar)}
                        </div>
                      </div>
                      <div style={{ padding: '10px', backgroundColor: '#ecfdf5', borderRadius: '8px', border: '1px solid #86efac' }}>
                        <div style={{ fontSize: '10px', fontWeight: '800', color: '#065f46' }}>
                          COBRADO CONCILIADO
                        </div>
                        <div style={{ fontSize: '15px', fontWeight: '900', color: '#059669' }}>
                          ${formatoMonedaPropuesta(totalConciliado)}
                        </div>
                      </div>
                    </div>

                    {/* Lista de Facturas ya emitidas para este trabajo */}
                    {facturas.length > 0 && (
                      <div style={{ marginBottom: '16px' }}>
                        <div style={{ fontSize: '11.5px', fontWeight: '900', color: '#0f172a', marginBottom: '6px' }}>
                          FACTURAS EMITIDAS EN ESTE PROYECTO ({facturas.length}):
                        </div>
                        <div style={{ display: 'grid', gap: '8px' }}>
                          {facturas.map((fac, idx) => (
                            <div
                              key={fac.id || idx}
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                padding: '10px 14px',
                                borderRadius: '10px',
                                backgroundColor: fac.conciliada ? '#ecfdf5' : '#ffffff',
                                border: fac.conciliada
                                  ? '1.5px solid #10b981'
                                  : '1px solid #cbd5e1',
                                gap: '10px',
                                flexWrap: 'wrap'
                              }}
                            >
                              <div>
                                <div style={{ fontWeight: '900', fontSize: '13px', color: '#0f172a' }}>
                                  #{idx + 1} • Factura: {fac.numeroFacturaFiscal} (Control: {fac.numeroControlSENIAT})
                                </div>
                                <div style={{ fontSize: '11.5px', color: '#334155', fontWeight: '700' }}>
                                  Tramo: {fac.conceptoTramo} • Fecha: {fac.fechaFacturacion}
                                </div>
                                <div style={{ fontSize: '11px', color: '#64748b' }}>
                                  Base: ${formatoMonedaPropuesta(fac.montoBaseUSD)} | Ret. IVA: -${formatoMonedaPropuesta(fac.retencionIVAUSD)} | Ret. ISLR: -${formatoMonedaPropuesta(fac.retencionISLRUSD)} ➔{' '}
                                  <strong style={{ color: '#059669' }}>
                                    Neto: ${formatoMonedaPropuesta(fac.netoACobrarUSD)} US$
                                  </strong>
                                </div>
                              </div>

                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                {fac.conciliada ? (
                                  <span
                                    style={{
                                      padding: '6px 12px',
                                      borderRadius: '8px',
                                      backgroundColor: '#059669',
                                      color: '#ffffff',
                                      fontWeight: '900',
                                      fontSize: '11px'
                                    }}
                                  >
                                    ✓ CONCILIADA ({fac.cuentaDestinoNombre || 'Tesorería'})
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => abrirModalConciliarTesoreria(b, fac)}
                                    style={btnActionSmall('#059669', '#ffffff')}
                                  >
                                    <DollarSign size={13} /> Conciliar esta Factura
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => eliminarFacturaDePresupuesto(b, fac.id)}
                                  style={btnActionSmall('#fee2e2', '#991b1b')}
                                  title="Eliminar esta factura"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Formulario para Agregar una Nueva Factura (Anticipo / Avance / Cierre) al mismo Trabajo */}
              <form
                onSubmit={agregarFacturaAlPresupuesto}
                style={{
                  backgroundColor: '#f8fafc',
                  border: '1.5px solid #cbd5e1',
                  borderRadius: '12px',
                  padding: '16px'
                }}
              >
                <div
                  style={{
                    fontSize: '12px',
                    fontWeight: '900',
                    color: '#065f46',
                    textTransform: 'uppercase',
                    marginBottom: '12px'
                  }}
                >
                  + Emitir / Agregar Nueva Factura a este Trabajo (Anticipo, Avance o Finiquito)
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                    gap: '12px',
                    marginBottom: '14px'
                  }}
                >
                  <div>
                    <label style={labelFormStyle}>N° Factura Fiscal *</label>
                    <input
                      type="text"
                      required
                      value={modalFiscalSENIAT.numeroFacturaFiscal}
                      onChange={(e) =>
                        setModalFiscalSENIAT({
                          ...modalFiscalSENIAT,
                          numeroFacturaFiscal: e.target.value
                        })
                      }
                      style={inputFormStyle}
                    />
                  </div>

                  <div>
                    <label style={labelFormStyle}>N° Control SENIAT *</label>
                    <input
                      type="text"
                      required
                      value={modalFiscalSENIAT.numeroControlSENIAT}
                      onChange={(e) =>
                        setModalFiscalSENIAT({
                          ...modalFiscalSENIAT,
                          numeroControlSENIAT: e.target.value
                        })
                      }
                      style={inputFormStyle}
                    />
                  </div>

                  <div>
                    <label style={labelFormStyle}>Fecha Factura *</label>
                    <input
                      type="date"
                      required
                      value={modalFiscalSENIAT.fechaFacturacion}
                      onChange={(e) =>
                        setModalFiscalSENIAT({
                          ...modalFiscalSENIAT,
                          fechaFacturacion: e.target.value
                        })
                      }
                      style={inputFormStyle}
                    />
                  </div>

                  <div style={{ gridColumn: 'span 2' }}>
                    <label style={labelFormStyle}>Concepto del Tramo (Ej: Anticipo 50% / Valuación 1 / Cierre) *</label>
                    <input
                      type="text"
                      required
                      value={modalFiscalSENIAT.conceptoTramo}
                      onChange={(e) =>
                        setModalFiscalSENIAT({
                          ...modalFiscalSENIAT,
                          conceptoTramo: e.target.value
                        })
                      }
                      style={inputFormStyle}
                    />
                  </div>

                  <div>
                    <label style={labelFormStyle}>% del Presupuesto (Atajo)</label>
                    <select
                      value={modalFiscalSENIAT.porcentajeTramo}
                      onChange={(e) => {
                        const pct = Number(e.target.value);
                        const totalB = Number(
                          modalFiscalSENIAT.presupuesto.subtotalUSD ||
                            modalFiscalSENIAT.presupuesto.totalUSD ||
                            0
                        );
                        setModalFiscalSENIAT({
                          ...modalFiscalSENIAT,
                          porcentajeTramo: pct,
                          montoBaseTramoUSD: Number(((totalB * pct) / 100).toFixed(2))
                        });
                      }}
                      style={inputFormStyle}
                    >
                      <option value={30}>30% (Anticipo Inicial)</option>
                      <option value={50}>50% (Anticipo / Mitad)</option>
                      <option value={70}>70% (Anticipo Mayor)</option>
                      <option value={100}>100% (Total Proyecto)</option>
                    </select>
                  </div>

                  <div>
                    <label style={labelFormStyle}>Monto Base de esta Factura (US$) *</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={modalFiscalSENIAT.montoBaseTramoUSD}
                      onChange={(e) =>
                        setModalFiscalSENIAT({
                          ...modalFiscalSENIAT,
                          montoBaseTramoUSD: e.target.value
                        })
                      }
                      style={{ ...inputFormStyle, fontWeight: '900', color: '#0369a1' }}
                    />
                  </div>

                  <div>
                    <label style={labelFormStyle}>% Retención IVA</label>
                    <select
                      value={modalFiscalSENIAT.pctRetencionIVA}
                      onChange={(e) =>
                        setModalFiscalSENIAT({
                          ...modalFiscalSENIAT,
                          pctRetencionIVA: Number(e.target.value)
                        })
                      }
                      style={inputFormStyle}
                    >
                      <option value={0}>0%</option>
                      <option value={75}>75%</option>
                      <option value={100}>100%</option>
                    </select>
                  </div>

                  <div>
                    <label style={labelFormStyle}>% Retención ISLR</label>
                    <input
                      type="number"
                      step="0.5"
                      value={modalFiscalSENIAT.pctRetencionISLR}
                      onChange={(e) =>
                        setModalFiscalSENIAT({
                          ...modalFiscalSENIAT,
                          pctRetencionISLR: e.target.value
                        })
                      }
                      style={inputFormStyle}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                  <label style={{ fontSize: '12px', fontWeight: '800', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={modalFiscalSENIAT.cobraIVA}
                      onChange={(e) =>
                        setModalFiscalSENIAT({
                          ...modalFiscalSENIAT,
                          cobraIVA: e.target.checked
                        })
                      }
                    />{' '}
                    Sumar 16% IVA sobre esta factura
                  </label>

                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={() => setModalFiscalSENIAT({ ...modalFiscalSENIAT, abierto: false })}
                      style={btnSecondaryStyle}
                    >
                      Cerrar
                    </button>
                    <button
                      type="submit"
                      style={{
                        padding: '10px 18px',
                        backgroundColor: '#059669',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: '8px',
                        fontWeight: '900',
                        cursor: 'pointer'
                      }}
                    >
                      + Guardar Factura en Proyecto
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================
          MODAL CONCILIACIÓN BANCARIA CON SELECCIÓN DE CUENTA / CUSTODIA ESPECÍFICA
         ======================================================================== */}
      {modalConciliacion.abierto && modalConciliacion.presupuesto && (
        <div style={modalOverlayStyle} className="no-print">
          <div style={{ ...modalCardStyle, maxWidth: '520px' }}>
            <div
              style={{
                backgroundColor: '#0f172a',
                color: '#ffffff',
                padding: '16px 20px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <div>
                <div style={{ fontSize: '10.5px', color: '#38bdf8', fontWeight: '800' }}>
                  CONCILIACIÓN DIRECTA CON TESORERÍA MULTI-CAJA (MÓDULO 1)
                </div>
                <h3 style={{ margin: '2px 0 0 0', fontSize: '16px', fontWeight: '800' }}>
                  Conciliar Cobro de {modalConciliacion.numeroFactura} (${formatoMonedaPropuesta(modalConciliacion.montoNetoUSD)} US$)
                </h3>
              </div>
              <button
                onClick={() => setModalConciliacion({ ...modalConciliacion, abierto: false })}
                style={btnCloseModalStyle}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={ejecutarConciliacionBancaria} style={{ padding: '20px' }}>
              <div style={{ marginBottom: '12px' }}>
                <label style={labelFormStyle}>1. ¿A qué tipo de cuenta ingresa este cobro? *</label>
                <select
                  value={modalConciliacion.destinoCategoria}
                  onChange={(e) => {
                    const cat = e.target.value;
                    let idDef = 'caja-principal-usd';
                    if (cat === 'ACCIONISTA') idDef = tesoreria?.accionistas?.[0]?.id || '';
                    if (cat === 'PLATAFORMA_USD') idDef = tesoreria?.plataformasUSD?.[0]?.id || '';
                    if (cat === 'BANCO_BS') idDef = tesoreria?.bancosNacionalesBs?.[0]?.id || '';
                    setModalConciliacion({
                      ...modalConciliacion,
                      destinoCategoria: cat,
                      cuentaId: idDef
                    });
                  }}
                  style={{ ...inputFormStyle, fontWeight: '800' }}
                >
                  <option value="CAJA_USD">💵 Caja Principal Efectivo USD</option>
                  <option value="BANCO_BS">🏦 Cuenta Bancaria Nacional en Bolívares (Convierte a Tasa BCV)</option>
                  <option value="ACCIONISTA">👤 En Custodia de Directivo / Accionista</option>
                  <option value="PLATAFORMA_USD">💳 Plataforma Digital (Binance USDT / Zelle)</option>
                </select>
              </div>

              {modalConciliacion.destinoCategoria !== 'CAJA_USD' && (
                <div style={{ marginBottom: '12px' }}>
                  <label style={labelFormStyle}>2. Selecciona el Banco, Socio o Billetera Específica *</label>
                  <select
                    value={modalConciliacion.cuentaId}
                    onChange={(e) =>
                      setModalConciliacion({ ...modalConciliacion, cuentaId: e.target.value })
                    }
                    style={{ ...inputFormStyle, fontWeight: '800', color: '#0369a1' }}
                  >
                    {modalConciliacion.destinoCategoria === 'ACCIONISTA' &&
                      (tesoreria?.accionistas || []).map((a) => (
                        <option key={a.id} value={a.id}>
                          👤 {a.nombre} (Saldo actual: ${Number(a.saldoCustodiaUSD || 0).toFixed(2)})
                        </option>
                      ))}
                    {modalConciliacion.destinoCategoria === 'PLATAFORMA_USD' &&
                      (tesoreria?.plataformasUSD || []).map((p) => (
                        <option key={p.id} value={p.id}>
                          💳 {p.nombre} (Saldo actual: ${Number(p.saldoUSD || 0).toFixed(2)})
                        </option>
                      ))}
                    {modalConciliacion.destinoCategoria === 'BANCO_BS' &&
                      (tesoreria?.bancosNacionalesBs || []).map((b) => (
                        <option key={b.id} value={b.id}>
                          🏦 {b.nombre} (Saldo: Bs. {Number(b.saldoActualBs || 0).toLocaleString('es-VE')})
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div style={{ marginBottom: '12px' }}>
                <label style={labelFormStyle}>Monto Neto a Conciliar (US$) *</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={modalConciliacion.montoNetoUSD}
                  onChange={(e) =>
                    setModalConciliacion({
                      ...modalConciliacion,
                      montoNetoUSD: e.target.value
                    })
                  }
                  style={{ ...inputFormStyle, fontWeight: '900', color: '#059669' }}
                />
              </div>

              <div style={{ marginBottom: '16px' }}>
                <label style={labelFormStyle}>Concepto para la Bitácora de Tesorería *</label>
                <input
                  type="text"
                  required
                  value={modalConciliacion.concepto}
                  onChange={(e) =>
                    setModalConciliacion({ ...modalConciliacion, concepto: e.target.value })
                  }
                  style={inputFormStyle}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setModalConciliacion({ ...modalConciliacion, abierto: false })}
                  style={btnSecondaryStyle}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  style={{
                    padding: '10px 18px',
                    backgroundColor: '#059669',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    fontWeight: '900',
                    cursor: 'pointer'
                  }}
                >
                  Confirmar y Marcar "✓ Conciliada"
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================
          MODAL REGISTRAR COMPRA / GASTO CON O SIN FACTURA DESDE EL MÓDULO 7
         ======================================================================== */}
      {modalGastoFiscal && (
        <div style={modalOverlayStyle} className="no-print">
          <div style={{ ...modalCardStyle, maxWidth: '580px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div
              style={{
                backgroundColor: '#ea580c',
                color: '#ffffff',
                padding: '16px 20px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: '800' }}>
                Registrar Factura de Compra o Gasto Operativo
              </h3>
              <button
                onClick={() => setModalGastoFiscal(false)}
                style={btnCloseModalStyle}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={guardarGastoEnLibroFiscal} style={{ padding: '20px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                <div>
                  <label style={labelFormStyle}>1. ¿De qué cuenta se paga? *</label>
                  <select
                    value={formGastoFiscal.origenTipoCuenta}
                    onChange={(e) => {
                      const cat = e.target.value;
                      let idDef = 'caja-principal-usd';
                      if (cat === 'ACCIONISTA') idDef = tesoreria?.accionistas?.[0]?.id || '';
                      if (cat === 'PLATAFORMA_USD') idDef = tesoreria?.plataformasUSD?.[0]?.id || '';
                      if (cat === 'BANCO_BS') idDef = tesoreria?.bancosNacionalesBs?.[0]?.id || '';
                      setFormGastoFiscal({
                        ...formGastoFiscal,
                        origenTipoCuenta: cat,
                        cuentaId: idDef,
                        moneda: cat === 'BANCO_BS' ? 'BS' : 'USD'
                      });
                    }}
                    style={{ ...inputFormStyle, fontWeight: '800' }}
                  >
                    <option value="CAJA_USD">💵 Caja Principal Efectivo USD</option>
                    <option value="BANCO_BS">🏦 Cuenta Bancaria en Bolívares (Bs.)</option>
                    <option value="ACCIONISTA">👤 En Custodia de Directivo / Socio</option>
                    <option value="PLATAFORMA_USD">💳 Plataforma Digital (USDT / Zelle)</option>
                  </select>
                </div>

                <div>
                  <label style={labelFormStyle}>Cuenta / Custodia Específica *</label>
                  <select
                    value={formGastoFiscal.cuentaId}
                    onChange={(e) =>
                      setFormGastoFiscal({ ...formGastoFiscal, cuentaId: e.target.value })
                    }
                    style={{ ...inputFormStyle, fontWeight: '800', color: '#0369a1' }}
                  >
                    {formGastoFiscal.origenTipoCuenta === 'CAJA_USD' && (
                      <option value="caja-principal-usd">Caja Principal Efectivo USD</option>
                    )}
                    {formGastoFiscal.origenTipoCuenta === 'ACCIONISTA' &&
                      (tesoreria?.accionistas || []).map((a) => (
                        <option key={a.id} value={a.id}>
                          Custodia: {a.nombre} (${Number(a.saldoCustodiaUSD || 0).toFixed(2)})
                        </option>
                      ))}
                    {formGastoFiscal.origenTipoCuenta === 'PLATAFORMA_USD' &&
                      (tesoreria?.plataformasUSD || []).map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nombre} (${Number(p.saldoUSD || 0).toFixed(2)})
                        </option>
                      ))}
                    {formGastoFiscal.origenTipoCuenta === 'BANCO_BS' &&
                      (tesoreria?.bancosNacionalesBs || []).map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.nombre} (Bs. {Number(b.saldoActualBs || 0).toLocaleString('es-VE')})
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label style={labelFormStyle}>Moneda *</label>
                  <select
                    value={formGastoFiscal.moneda}
                    onChange={(e) =>
                      setFormGastoFiscal({ ...formGastoFiscal, moneda: e.target.value })
                    }
                    style={inputFormStyle}
                  >
                    <option value="USD">Dólares ($ USD)</option>
                    <option value="BS">Bolívares (Bs.)</option>
                  </select>
                </div>

                <div>
                  <label style={labelFormStyle}>Monto ({formGastoFiscal.moneda}) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={formGastoFiscal.montoOriginal}
                    onChange={(e) =>
                      setFormGastoFiscal({ ...formGastoFiscal, montoOriginal: e.target.value })
                    }
                    style={{ ...inputFormStyle, fontWeight: '900' }}
                  />
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={labelFormStyle}>Concepto Detallado de la Compra o Gasto *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: Compra de contactores, repuestos o servicio..."
                    value={formGastoFiscal.concepto}
                    onChange={(e) =>
                      setFormGastoFiscal({ ...formGastoFiscal, concepto: e.target.value })
                    }
                    style={inputFormStyle}
                  />
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={labelFormStyle}>Vincular a Orden de Trabajo (Opcional)</label>
                  <select
                    value={formGastoFiscal.otId}
                    onChange={(e) =>
                      setFormGastoFiscal({ ...formGastoFiscal, otId: e.target.value })
                    }
                    style={inputFormStyle}
                  >
                    <option value="">-- Gasto General (Sin OT específica) --</option>
                    {ordenesTrabajo.map((ot) => (
                      <option key={ot.id} value={ot.id}>
                        {ot.folio} — {ot.equipoNombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      fontSize: '12px',
                      fontWeight: '800',
                      color: '#0369a1',
                      cursor: 'pointer'
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={formGastoFiscal.tieneFacturaFiscal}
                      onChange={(e) =>
                        setFormGastoFiscal({
                          ...formGastoFiscal,
                          tieneFacturaFiscal: e.target.checked
                        })
                      }
                    />
                    🧾 ¿Posee Factura Fiscal de Compra? (Desmarca si fue compra sin factura)
                  </label>
                </div>

                {formGastoFiscal.tieneFacturaFiscal && (
                  <>
                    <div>
                      <label style={labelFormStyle}>N° Factura de Compra *</label>
                      <input
                        type="text"
                        required={formGastoFiscal.tieneFacturaFiscal}
                        placeholder="FAC-000120"
                        value={formGastoFiscal.numeroFacturaFiscal}
                        onChange={(e) =>
                          setFormGastoFiscal({
                            ...formGastoFiscal,
                            numeroFacturaFiscal: e.target.value
                          })
                        }
                        style={inputFormStyle}
                      />
                    </div>
                    <div>
                      <label style={labelFormStyle}>N° Control SENIAT</label>
                      <input
                        type="text"
                        placeholder="00-001200"
                        value={formGastoFiscal.numeroControlSENIAT}
                        onChange={(e) =>
                          setFormGastoFiscal({
                            ...formGastoFiscal,
                            numeroControlSENIAT: e.target.value
                          })
                        }
                        style={inputFormStyle}
                      />
                    </div>
                    <div>
                      <label style={labelFormStyle}>Proveedor / Razón Social *</label>
                      <input
                        type="text"
                        required={formGastoFiscal.tieneFacturaFiscal}
                        value={formGastoFiscal.proveedor}
                        onChange={(e) =>
                          setFormGastoFiscal({
                            ...formGastoFiscal,
                            proveedor: e.target.value
                          })
                        }
                        style={inputFormStyle}
                      />
                    </div>
                    <div>
                      <label style={labelFormStyle}>RIF Proveedor</label>
                      <input
                        type="text"
                        placeholder="J-00000000-0"
                        value={formGastoFiscal.rifProveedor}
                        onChange={(e) =>
                          setFormGastoFiscal({
                            ...formGastoFiscal,
                            rifProveedor: e.target.value
                          })
                        }
                        style={inputFormStyle}
                      />
                    </div>
                  </>
                )}
              </div>

              <button
                type="submit"
                style={{
                  width: '100%',
                  padding: '12px',
                  backgroundColor: '#ea580c',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  fontWeight: '900',
                  cursor: 'pointer'
                }}
              >
                Guardar en Libro de Gastos y Descontar de Cuenta
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

const thOfficialStyle = {
  padding: '8px 6px',
  border: '1px solid #8ea9db',
  fontSize: '12px',
  fontWeight: '800',
  textAlign: 'center'
};

const tdOfficialBoxStyle = {
  padding: '8px 6px',
  border: '1.5px solid #000000',
  verticalAlign: 'middle',
  fontSize: '11.5px'
};

const btnTabHeader = (activo) => ({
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

const labelFormStyle = {
  display: 'block',
  fontSize: '10.5px',
  fontWeight: '800',
  color: '#334155',
  marginBottom: '4px',
  textTransform: 'uppercase'
};

const inputFormStyle = {
  width: '100%',
  padding: '8px 10px',
  borderRadius: '8px',
  border: '1px solid #cbd5e1',
  fontSize: '12.5px',
  boxSizing: 'border-box'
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