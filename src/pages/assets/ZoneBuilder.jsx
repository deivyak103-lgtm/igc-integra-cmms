import React, { useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { db } from '../../config/firebase';
import { collection, getDocs } from 'firebase/firestore';
import CorporateLogo from '../../components/CorporateLogo';
import DynamicCatalogSelect from '../../components/DynamicCatalogSelect';
import { getMasterCatalogs, DEFAULT_CATALOGS } from '../../services/catalogsService';
import {
  getZones,
  createZone,
  updateZone,
  deleteZone,
  clearAllZonesToZero,
  buildZoneHierarchyTree
} from '../../services/assetsService';

import {
  Plus,
  Edit3,
  Trash2,
  Printer,
  Search,
  X,
  CheckCircle2,
  FolderPlus,
  RefreshCw,
  FileText,
  FileSpreadsheet
} from 'lucide-react';

const TIPOS_LOCALIZACION = [
  { valor: 'SEDE', etiqueta: '🏥 Cliente / Sede Principal (Raíz con Datos Fiscales)' },
  { valor: 'EDIFICIO', etiqueta: '🏢 Edificio / Torre / Bloque' },
  { valor: 'PISO', etiqueta: '🪜 Nivel / Planta / Piso' },
  { valor: 'AREA_CLINICA', etiqueta: '⚕️ Área Clínica / Quirófano / UCI (NFPA 99)' },
  { valor: 'SALA_TECNICA', etiqueta: '⚙️ Sala de Máquinas / Subestación / Central Gases' },
  { valor: 'CONSULTORIO', etiqueta: '🩺 Consultorio / Habitación / Servicio' }
];

const CATEGORIAS_NFPA99 = [
  'Cat. 1 - Cuidados Críticos (Riesgo Mayor / Quirófanos / UCI)',
  'Cat. 1 - Fuente Central de Suministro Vital NFPA 99',
  'Cat. 2 - Cuidados Generales (Hospitalización / Salas de Tratamiento)',
  'Cat. 3 - Cuidados Básicos / Consulta Externa',
  'Cat. 4 - Áreas de Apoyo / Administrativas / Servicios',
  'No Aplica (Infraestructura Civil / Exterior)'
];

const TIPOS_PINTURA = [
  'Epóxica Antibacteriana Grado Clínico',
  'Epóxica Aseptizable Sin Juntas Bicomponente',
  'Acrílica Lavable Antibacterial',
  'Caucho Clorado Resistente a Humedad',
  'Esmalte Poliuretano Industrial',
  'Pintura Estándar / No Especificada'
];

const TIPOS_PISO = [
  'Vinil Conductivo Antiestático con Media Caña',
  'Vinil Homogéneo Grado Hospitalario',
  'Granito Emplomado de Alto Tráfico',
  'Epóxico Autonivelante Antideslizante',
  'Porcelanato / Cerámica Clínica',
  'Concreto Pulido / Losa Técnica'
];

const PRESIONES_SALA = [
  'Positiva (+5.0 a +8.0 Pa) • Quirófano / Ambiente Protegido',
  'Negativa (-2.5 a -5.0 Pa) • Aislamiento Infeccioso',
  'Neutra / Balanceada',
  'Ventilación Mecánica Forzada (Sala de Máquinas)',
  'No Aplica'
];

const CATALOGO_GASES_NFPA99 = [
  'Oxígeno (O2)',
  'Vacío Médico (VAC)',
  'Aire Medicinal (AIR)',
  'Óxido Nitroso (N2O)',
  'Dióxido de Carbono (CO2)',
  'Evacuación Gases Anestésicos (WAGD)',
  'Nitrógeno Quirúrgico (N2)'
];

const formatearFechaHoyDDMMYYYY = () => {
  const hoy = new Date();
  const d = String(hoy.getDate()).padStart(2, '0');
  const m = String(hoy.getMonth() + 1).padStart(2, '0');
  const y = hoy.getFullYear();
  return `${d}/${m}/${y}`;
};

export default function ZoneBuilder({
  sedeActivaId = 'TODAS',
  sedeActivaNombre = 'Todas las Sedes Consolidado',
  usuarioActivo,
  esCEO = true,
  registrarAuditoriaBorrado,
  onSedesChange
}) {
  const [zonas, setZonas] = useState([]);
  const [catalogos, setCatalogos] = useState(DEFAULT_CATALOGS);
  const listaSectoresCliente = catalogos.tiposClienteSede || DEFAULT_CATALOGS.tiposClienteSede;
  const listaTiposLocalizacion = catalogos.tiposLocalizacion || DEFAULT_CATALOGS.tiposLocalizacion;

  useEffect(() => {
    let activo = true;
    getMasterCatalogs().then((res) => {
      if (activo && res?.listas) setCatalogos(res.listas);
    });
    const onCatUpdate = (ev) => {
      if (ev?.detail?.listas) setCatalogos(ev.detail.listas);
    };
    window.addEventListener('igc-catalogs-updated', onCatUpdate);
    return () => {
      activo = false;
      window.removeEventListener('igc-catalogs-updated', onCatUpdate);
    };
  }, []);
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState('');
  const [notificacion, setNotificacion] = useState('');

  const [nodosExpandidos, setNodosExpandidos] = useState({});
  const [nodoSeleccionado, setNodoSeleccionado] = useState(null);
  const [modoImpresionPDF, setModoImpresionPDF] = useState('ARBOL_GENERAL');

  const [modalAbierto, setModalAbierto] = useState(false);
  const [modoEdicion, setModoEdicion] = useState(false);
  const [formZona, setFormZona] = useState({
    id: '',
    nombre: '',
    codigo: '',
    tipo: 'SEDE',
    parentId: '',
    sedeId: '',
    rifCliente: '',
    direccionFiscal: '',
    telefonoCliente: '',
    emailCliente: '',
    atencionContacto: '',
    centroCostos: '',
    planAsignado: '',
    categoriaNFPA99: CATEGORIAS_NFPA99[0],
    tipoPintura: TIPOS_PINTURA[0],
    tipoPiso: TIPOS_PISO[0],
    presionSala: PRESIONES_SALA[0],
    areaM2: '',
    gasesMedicinales: ['Oxígeno (O2)', 'Vacío Médico (VAC)', 'Aire Medicinal (AIR)'],
    responsableArea: 'Ing. Deivy Meléndez (deivy.melendez@igcintegra.com)',
    observaciones: ''
  });

  useEffect(() => {
    cargarArbolZonas();
  }, [sedeActivaId]);

  const mostrarMensaje = (texto) => {
    setNotificacion(texto);
    setTimeout(() => setNotificacion(''), 4500);
  };

  const ejecutarRegistroAuditoria = async (datosLog) => {
    if (typeof registrarAuditoriaBorrado === 'function') {
      await registrarAuditoriaBorrado({ ...datosLog, usuario: usuarioActivo });
    } else if (typeof window !== 'undefined' && typeof window.registrarAuditoriaIGC === 'function') {
      await window.registrarAuditoriaIGC({ ...datosLog, usuario: usuarioActivo });
    }
  };

  const cargarArbolZonas = async (idPreferido = null) => {
    setCargando(true);
    try {
      const data = await getZones();
      const listaSegura = Array.isArray(data) ? data : [];
      setZonas(listaSegura);

      const mapaExp = {};
      listaSegura.forEach((z) => {
        if (z && z.id) mapaExp[z.id] = true;
      });
      setNodosExpandidos((prev) => (Object.keys(prev).length > 0 ? prev : mapaExp));

      const { flatList } = buildZoneHierarchyTree(listaSegura, sedeActivaId);

      if (flatList.length === 0) {
        setNodoSeleccionado(null);
      } else {
        const idBuscar = idPreferido || nodoSeleccionado?.id;
        const encontrado = idBuscar ? flatList.find((n) => n.id === idBuscar) : null;
        setNodoSeleccionado(encontrado || flatList[0]);
      }
    } catch (error) {
      console.error('Error cargando árbol de localizaciones:', error);
      setZonas([]);
      setNodoSeleccionado(null);
    } finally {
      setCargando(false);
    }
  };

  const { flatList: listaPlanaJerarquica = [], nodeMap = {} } = buildZoneHierarchyTree(
    zonas,
    sedeActivaId
  );

  const esNodoVisibleEnArbol = (nodo) => {
    if (!nodo) return false;
    if (busqueda.trim() !== '') {
      const texto = `${nodo.nombre || ''} ${nodo.codigo || ''} ${nodo.rifCliente || ''} ${
        nodo.atencionContacto || ''
      } ${nodo.centroCostos || ''} ${nodo.categoriaNFPA99 || ''}`.toLowerCase();
      return texto.includes(busqueda.toLowerCase());
    }

    const rutaSegura = Array.isArray(nodo.breadcrumbIds) ? nodo.breadcrumbIds : [];
    const ancestros = rutaSegura.slice(0, -1);
    for (const idAncestro of ancestros) {
      if (nodosExpandidos[idAncestro] === false) {
        return false;
      }
    }
    return true;
  };

  const alternarNodo = (idNodo, e) => {
    if (e) e.stopPropagation();
    setNodosExpandidos((prev) => ({
      ...prev,
      [idNodo]: prev[idNodo] === false ? true : false
    }));
  };

  const expandirTodo = () => {
    const todos = {};
    (zonas || []).forEach((z) => {
      if (z?.id) todos[z.id] = true;
    });
    setNodosExpandidos(todos);
  };

  const colapsarTodo = () => {
    const soloRaices = {};
    (zonas || []).forEach((z) => {
      if (z?.id) soloRaices[z.id] = false;
    });
    setNodosExpandidos(soloRaices);
  };

  const abrirModalCrear = (nodoPadre = null) => {
    setModoEdicion(false);
    const esRaiz = !nodoPadre;
    setFormZona({
      id: `zona-${Date.now()}`,
      nombre: '',
      codigo: esRaiz ? 'CLI' : `${nodoPadre.codigo}-SUB`,
      tipo: esRaiz ? 'SEDE' : 'AREA_CLINICA',
      parentId: esRaiz ? '' : nodoPadre.id,
      sedeId: esRaiz ? '' : nodoPadre.rootSedeId || nodoPadre.sedeId || nodoPadre.id,
      rifCliente: esRaiz ? 'J-' : '',
      direccionFiscal: '',
      telefonoCliente: '',
      emailCliente: '',
      atencionContacto: '',
      centroCostos: esRaiz ? 'CC-001' : nodoPadre.centroCostos || 'CC-100',
      planAsignado: 'Plan Maestro NFPA 99',
      categoriaNFPA99: CATEGORIAS_NFPA99[0],
      tipoPintura: TIPOS_PINTURA[0],
      tipoPiso: TIPOS_PISO[0],
      presionSala: PRESIONES_SALA[0],
      areaM2: '',
      gasesMedicinales: ['Oxígeno (O2)', 'Vacío Médico (VAC)', 'Aire Medicinal (AIR)'],
      responsableArea: 'Ing. Deivy Meléndez (deivy.melendez@igcintegra.com)',
      observaciones: ''
    });
    setModalAbierto(true);
  };

  const abrirModalEditar = (nodo, e) => {
    if (e) e.stopPropagation();
    if (!nodo) return;
    setModoEdicion(true);
    setFormZona({
      id: nodo.id,
      nombre: nodo.nombre || '',
      codigo: nodo.codigo || '',
      tipo: nodo.tipo || (!nodo.parentId ? 'SEDE' : 'AREA_CLINICA'),
      parentId: nodo.parentId || '',
      sedeId: nodo.sedeId || nodo.rootSedeId || '',
      rifCliente: nodo.rifCliente || '',
      direccionFiscal: nodo.direccionFiscal || '',
      telefonoCliente: nodo.telefonoCliente || '',
      emailCliente: nodo.emailCliente || '',
      atencionContacto: nodo.atencionContacto || '',
      centroCostos: nodo.centroCostos || 'CC-GEN',
      planAsignado: nodo.planAsignado || 'Sin plan ligado',
      categoriaNFPA99: nodo.categoriaNFPA99 || CATEGORIAS_NFPA99[0],
      tipoPintura: nodo.tipoPintura || TIPOS_PINTURA[0],
      tipoPiso: nodo.tipoPiso || TIPOS_PISO[0],
      presionSala: nodo.presionSala || PRESIONES_SALA[0],
      areaM2: nodo.areaM2 ?? '',
      gasesMedicinales: Array.isArray(nodo.gasesMedicinales) ? nodo.gasesMedicinales : [],
      responsableArea:
        nodo.responsableArea || 'Ing. Deivy Meléndez (deivy.melendez@igcintegra.com)',
      observaciones: nodo.observaciones || ''
    });
    setModalAbierto(true);
  };

  const toggleGasMedicinal = (gas) => {
    const actuales = Array.isArray(formZona.gasesMedicinales) ? formZona.gasesMedicinales : [];
    if (actuales.includes(gas)) {
      setFormZona({
        ...formZona,
        gasesMedicinales: actuales.filter((g) => g !== gas)
      });
    } else {
      setFormZona({
        ...formZona,
        gasesMedicinales: [...actuales, gas]
      });
    }
  };

  const esFormularioSedePrincipal =
    !formZona.parentId ||
    formZona.parentId === 'ROOT' ||
    formZona.tipo === 'SEDE' ||
    String(formZona.tipo || '').toUpperCase().includes('SEDE PRINCIPAL');

  const esPerfilClinico = (() => {
    const sec = String(formZona.sectorCliente || 'Clínico / Hospitalario (NFPA 99)').toLowerCase();
    return sec.includes('clínic') || sec.includes('clinic') || sec.includes('hospital') || sec.includes('nfpa') || sec.includes('salud');
  })();

  const guardarLocalizacion = async (e) => {
    e.preventDefault();
    if (!formZona.nombre.trim() || !formZona.codigo.trim()) {
      alert('El Nombre de la Localización/Cliente y su Código son obligatorios.');
      return;
    }

    // RIF opcional para permitir clientes residenciales, condominios o prospectos tempranos

    const payload = {
      ...formZona,
      id: formZona.id || `zona-${Date.now()}`,
      nombre: formZona.nombre.trim(),
      codigo: formZona.codigo.trim().toUpperCase(),
      tipo: esFormularioSedePrincipal ? 'SEDE' : formZona.tipo,
      parentId: formZona.parentId || null,
      rifCliente: esFormularioSedePrincipal ? formZona.rifCliente.trim().toUpperCase() : '',
      direccionFiscal: esFormularioSedePrincipal ? formZona.direccionFiscal.trim() : '',
      telefonoCliente: esFormularioSedePrincipal ? formZona.telefonoCliente.trim() : '',
      emailCliente: esFormularioSedePrincipal ? formZona.emailCliente.trim().toLowerCase() : '',
      atencionContacto: esFormularioSedePrincipal ? formZona.atencionContacto.trim() : '',
      sectorCliente: formZona.sectorCliente || 'Clínico / Hospitalario (NFPA 99)',
      categoriaNFPA99: esPerfilClinico ? formZona.categoriaNFPA99 : 'No Aplica (Sector No Clínico)',
      tipoPintura: esPerfilClinico ? formZona.tipoPintura : 'Estándar / No Aplica',
      tipoPiso: esPerfilClinico ? formZona.tipoPiso : 'Estándar / No Aplica',
      presionSala: esPerfilClinico ? formZona.presionSala : 'No Aplica',
      gasesMedicinales: esPerfilClinico ? (formZona.gasesMedicinales || []) : [],
      areaM2: formZona.areaM2 !== '' ? Number(formZona.areaM2) : 0
    };

    try {
      let idObjetivo = formZona.id;
      if (modoEdicion && formZona.id) {
        const actualizada = await updateZone(formZona.id, payload);
        idObjetivo = actualizada.id;
        mostrarMensaje(`Localización "${payload.nombre}" actualizada correctamente.`);
      } else {
        const creada = await createZone(payload);
        idObjetivo = creada.id;
        setNodosExpandidos((prev) => ({
          ...prev,
          [creada.id]: true,
          ...(creada.parentId ? { [creada.parentId]: true } : {})
        }));
        mostrarMensaje(`Localización "${payload.nombre}" incorporada al árbol técnico.`);
      }

      setModalAbierto(false);
      await cargarArbolZonas(idObjetivo);
      if (onSedesChange) onSedesChange();
    } catch (error) {
      console.error('Error guardando localización:', error);
    }
  };

  // ============================================================================
  // REGLA DE INTEGRIDAD RELACIONAL (FILTRANDO OTS YA ELIMINADAS)
  // ============================================================================
  const obtenerOrdenesTrabajoActivas = async () => {
    let setBorradas = new Set();
    try {
      const delArr = JSON.parse(localStorage.getItem('igc_deleted_workorders_ids') || '[]');
      if (Array.isArray(delArr)) setBorradas = new Set(delArr);
    } catch {
      // Ignorar
    }

    const mapaOTs = new Map();
    try {
      const snap = await getDocs(collection(db, 'workOrders'));
      snap.forEach((d) => {
        const data = d.data() || {};
        if (
          !setBorradas.has(d.id) &&
          !(data.id && setBorradas.has(data.id)) &&
          !(data.folio && setBorradas.has(`FOLIO_${data.folio}`))
        ) {
          mapaOTs.set(d.id, { ...data, id: d.id });
        }
      });
    } catch {
      // Fallback local
    }

    const locales = JSON.parse(localStorage.getItem('igc_workorders_cache') || '[]');
    if (Array.isArray(locales)) {
      locales.forEach((loc) => {
        if (
          loc &&
          loc.id &&
          !setBorradas.has(loc.id) &&
          !(loc.folio && setBorradas.has(`FOLIO_${loc.folio}`)) &&
          !mapaOTs.has(loc.id)
        ) {
          mapaOTs.set(loc.id, loc);
        }
      });
    }
    return Array.from(mapaOTs.values());
  };

  const confirmarEliminarZona = async (nodo, e) => {
    if (e) e.stopPropagation();
    if (!nodo) return;

    // 1. Recolectar el ID, código y nombre de esta área y de todas sus sub-áreas hijas
    const idsArbol = new Set([nodo.id]);
    const nombresArbol = new Set([String(nodo.nombre || '').toLowerCase()]);

    let agregando = true;
    while (agregando) {
      agregando = false;
      (zonas || []).forEach((z) => {
        if (z.parentId && idsArbol.has(z.parentId) && !idsArbol.has(z.id)) {
          idsArbol.add(z.id);
          if (z.nombre) nombresArbol.add(String(z.nombre).toLowerCase());
          agregando = true;
        }
      });
    }

    // 2. Verificar si existe alguna Orden de Trabajo activa vinculada a esta área
    const todasLasOTs = await obtenerOrdenesTrabajoActivas();
    const otsVinculadas = todasLasOTs.filter((ot) => {
      const sedeOt = String(ot.sedeId || ot.zoneId || '');
      const ubicacionOt = String(ot.ubicacion || '').toLowerCase();
      if (idsArbol.has(sedeOt)) return true;
      for (const nom of nombresArbol) {
        if (nom && ubicacionOt.includes(nom)) return true;
      }
      return false;
    });

    if (otsVinculadas.length > 0) {
      const folios = otsVinculadas.map((o) => o.folio || o.id).join(', ');
      alert(
        `⛔ BLOQUEO DE INTEGRIDAD DE INGENIERÍA:\n\nNo puedes eliminar "${nodo.nombre}" (${nodo.codigo}) porque tiene ${otsVinculadas.length} Orden(es) de Trabajo activas (${folios}).\n\n👉 Ve primero al Módulo 4 (Centro de Operaciones y OTs), elimina la Orden de Trabajo y luego podrás eliminar esta área.`
      );
      return;
    }

    const tieneHijos = Array.isArray(nodo.children) && nodo.children.length > 0;
    const mensajeConfirm = tieneHijos
      ? `¿Seguro que deseas eliminar "${nodo.nombre}" y sus ${idsArbol.size - 1} sub-áreas dependientes?`
      : `¿Seguro que deseas eliminar la localización "${nodo.nombre}" (${nodo.codigo})?`;

    if (!window.confirm(mensajeConfirm)) return;

    await deleteZone(nodo.id);

    await ejecutarRegistroAuditoria({
      modulo: 'Módulo 2 - Clientes, Sedes y Arquitectura',
      tipoRegistro: !nodo.parentId ? 'Sede Principal / Cliente' : 'Área / Sub-Localización',
      codigo: nodo.codigo,
      nombre: nodo.nombre,
      detalle: `Eliminada localización "${nodo.nombre}" (${idsArbol.size} nodo(s) borrados del árbol)`
    });

    if (nodoSeleccionado && idsArbol.has(nodoSeleccionado.id)) {
      setNodoSeleccionado(null);
    }

    await cargarArbolZonas();
    if (onSedesChange) onSedesChange();
    mostrarMensaje(
      `🗑️ Localización "${nodo.nombre}" eliminada definitivamente de Firebase y registrada en Auditoría.`
    );
  };

  // Botón de reseteo a cero para el CEO
  const vaciarTodasLasSedesACero = async () => {
    const todasLasOTs = await obtenerOrdenesTrabajoActivas();
    if (todasLasOTs.length > 0) {
      const folios = todasLasOTs.map((o) => o.folio || o.id).join(', ');
      const forzar = window.confirm(
        `⚠️ Se detectaron ${todasLasOTs.length} Orden(es) de Trabajo (${folios}).\n\n¿Deseas forzar el vaciado total de TODAS las sedes y áreas a 0 absoluto de todas formas?`
      );
      if (!forzar) return;
    } else {
      if (
        !window.confirm(
          '⚠️ ¿Estás seguro de eliminar TODAS las sedes y áreas para dejar el Módulo 2 en 0 absoluto? Esta acción quedará registrada en la Bitácora de Auditoría.'
        )
      ) {
        return;
      }
    }

    await clearAllZonesToZero();
    await ejecutarRegistroAuditoria({
      modulo: 'Módulo 2 - Clientes, Sedes y Arquitectura',
      tipoRegistro: 'Vaciado Total de Sedes a Cero',
      codigo: 'RESET-ZONAS',
      nombre: 'Todas las Sedes y Sub-Áreas',
      detalle: `Se vaciaron las ${zonas.length} localizaciones dejando el árbol en 0.`
    });

    setZonas([]);
    setNodoSeleccionado(null);
    if (onSedesChange) onSedesChange();
    mostrarMensaje('✅ Todas las sedes y áreas han sido eliminadas de Firebase (Catastro en 0).');
  };

  // ============================================================================
  // EXPORTACIÓN A EXCEL (.XLSX) CON 2 HOJAS: SEDES FISCALES + ÁRBOL COMPLETO
  // ============================================================================
  const exportarLocalizacionesExcel = () => {
    const wb = XLSX.utils.book_new();

    const sedesRaiz = (listaPlanaJerarquica || []).filter(
      (n) => !n.parentId || n.parentId === 'ROOT' || n.tipo === 'SEDE'
    );
    const filasSedes = sedesRaiz.map((s) => ({
      Codigo_Cliente: s.codigo,
      Razon_Social_Sede: s.nombre,
      RIF_Fiscal: s.rifCliente || 'N/A',
      Contacto_Atencion: s.atencionContacto || 'N/A',
      Telefonos: s.telefonoCliente || 'N/A',
      Email: s.emailCliente || 'N/A',
      Direccion_Fiscal: s.direccionFiscal || 'N/A',
      Centro_Costos: s.centroCostos || 'CC-GEN',
      Superficie_M2: Number(s.areaM2 || 0)
    }));
    const wsSedes = XLSX.utils.json_to_sheet(filasSedes);
    XLSX.utils.book_append_sheet(wb, wsSedes, 'Clientes_Sedes_Fiscales');

    const filasArbol = (listaPlanaJerarquica || []).map((n) => ({
      Nivel_Profundidad: n.level,
      Ruta_Jerarquica_MP: n.breadcrumbText,
      Codigo: n.codigo,
      Nombre_Localizacion: n.nombre,
      Tipo_Ubicacion: n.tipo || 'ÁREA',
      Centro_De_Costos: n.centroCostos || 'CC-GEN',
      Plan_Preventivo_Asignado: n.planAsignado || 'Sin plan',
      Categoria_Norma_NFPA99: n.categoriaNFPA99 || 'Estándar',
      Presion_Diferencial_Sala: n.presionSala || 'Balanceada',
      Tipo_De_Pintura: n.tipoPintura || 'Estándar',
      Tipo_De_Piso: n.tipoPiso || 'Estándar',
      Superficie_M2: Number(n.areaM2 || 0),
      Gases_Medicinales: Array.isArray(n.gasesMedicinales)
        ? n.gasesMedicinales.join(', ')
        : '',
      Responsable: n.responsableArea || 'Ing. Deivy Meléndez'
    }));
    const wsArbol = XLSX.utils.json_to_sheet(filasArbol);
    XLSX.utils.book_append_sheet(wb, wsArbol, 'Arbol_Localizaciones_MP');

    XLSX.writeFile(
      wb,
      `CATASTRO_LOCALIZACIONES_IGC_INTEGRA_${new Date().toISOString().slice(0, 10)}.xlsx`
    );
    mostrarMensaje('Archivo Excel (.xlsx) de Clientes y Localizaciones descargado.');
  };

  const exportarArbolGeneralPDF = () => {
    setModoImpresionPDF('ARBOL_GENERAL');
    expandirTodo();
    setTimeout(() => {
      window.print();
    }, 200);
  };

  const exportarFichaTecnicaIndividualPDF = () => {
    if (!nodoSeleccionado) {
      alert('Selecciona primero una localización del árbol para exportar su Ficha Técnica.');
      return;
    }
    setModoImpresionPDF('FICHA_INDIVIDUAL');
    setTimeout(() => {
      window.print();
    }, 200);
  };

  const totalLocalizaciones = (listaPlanaJerarquica || []).length;
  const totalAreasCriticasCat1 = (listaPlanaJerarquica || []).filter((z) =>
    String(z?.categoriaNFPA99 || '').includes('Cat. 1')
  ).length;
  const totalMetrosCuadrados = (listaPlanaJerarquica || []).reduce(
    (acc, z) => acc + (Number(z?.areaM2) || 0),
    0
  );

  const esNodoSeleccionadoSedePrincipal =
    nodoSeleccionado &&
    (!nodoSeleccionado.parentId ||
      nodoSeleccionado.parentId === 'ROOT' ||
      nodoSeleccionado.tipo === 'SEDE');

  const firmaGuardadaCEO = localStorage.getItem('igc_firma_ceo_base64') || '';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', width: '100%' }}>
      {/* ========================================================================
          CONFIGURACIÓN DE IMPRESIÓN PDF LIMPIA AL 100% DE ANCHO
         ======================================================================== */}
      <style>{`
        @media print {
          @page {
            size: ${modoImpresionPDF === 'ARBOL_GENERAL' ? 'landscape' : 'portrait'};
            margin: 0mm;
          }
          html, body, #root {
            width: 100% !important;
            height: auto !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            overflow: visible !important;
            display: block !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .no-print {
            display: none !important;
          }
          .only-print {
            display: block !important;
            width: 100% !important;
            box-sizing: border-box !important;
            padding: 12mm 15mm !important;
            background: #ffffff !important;
            font-family: Calibri, 'Segoe UI', Arial, sans-serif !important;
            color: #000000 !important;
          }
        }
        .only-print {
          display: none;
        }
      `}</style>

      {/* ========================================================================
          PLANTILLA DE IMPRESIÓN PDF OFICIAL
         ======================================================================== */}
      <div className="only-print">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '16px',
            borderBottom: '2px solid #5b9bd5',
            paddingBottom: '10px'
          }}
        >
          <div>
            <CorporateLogo height={62} />
            <div
              style={{
                fontSize: '12px',
                fontWeight: '700',
                color: '#000000',
                marginTop: '2px',
                paddingLeft: '4px'
              }}
            >
              Rif: J-507899632
            </div>
          </div>

          <div style={{ textAlign: 'center' }}>
            <div
              style={{
                fontSize: '18px',
                fontWeight: '900',
                color: '#000000',
                letterSpacing: '0.5px'
              }}
            >
              {modoImpresionPDF === 'ARBOL_GENERAL'
                ? 'CATASTRO MAESTRO DE LOCALIZACIONES'
                : 'FICHA TÉCNICA DE INGENIERÍA (NFPA 99)'}
            </div>
            <div style={{ fontSize: '11.5px', fontWeight: '700', color: '#1e3a8a' }}>
              {sedeActivaNombre}
            </div>
          </div>

          <div
            style={{
              border: '1.5px solid #5b9bd5',
              borderRadius: '14px',
              padding: '8px 14px',
              minWidth: '210px',
              fontSize: '12px',
              lineHeight: '1.4',
              color: '#000000'
            }}
          >
            <div style={{ fontWeight: '800', textDecoration: 'underline' }}>
              Fecha: {formatearFechaHoyDDMMYYYY()}
            </div>
            <div style={{ fontWeight: '800' }}>
              Código:{' '}
              {modoImpresionPDF === 'ARBOL_GENERAL'
                ? `${totalLocalizaciones} Áreas (${totalMetrosCuadrados} m²)`
                : nodoSeleccionado?.codigo || 'NFPA-99'}
            </div>
            <div style={{ fontWeight: '800' }}>
              Norma: NFPA 99 / MP
            </div>
          </div>
        </div>

        {modoImpresionPDF === 'ARBOL_GENERAL' && (
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontSize: '11px',
              border: '1.5px solid #000000'
            }}
          >
            <thead>
              <tr
                style={{
                  backgroundColor: '#dce6f1',
                  borderBottom: '1.5px solid #000000',
                  color: '#000000',
                  textAlign: 'left'
                }}
              >
                <th style={thPrintStyle}>Estructura Jerárquica de Localizaciones (Árbol MP)</th>
                <th style={thPrintStyle}>Código</th>
                <th style={thPrintStyle}>RIF / Nivel</th>
                <th style={thPrintStyle}>Centro Costos</th>
                <th style={thPrintStyle}>Área (m²)</th>
                <th style={thPrintStyle}>Categoría Norma NFPA 99</th>
                <th style={thPrintStyle}>Presión de Sala / Piso</th>
                <th style={thPrintStyle}>Plan Preventivo</th>
              </tr>
            </thead>
            <tbody>
              {(listaPlanaJerarquica || []).map((nodo, idx) => (
                <tr
                  key={nodo.id}
                  style={{
                    borderBottom: '1px solid #000000',
                    backgroundColor: idx % 2 === 0 ? '#ffffff' : '#f8fafc'
                  }}
                >
                  <td style={{ ...tdPrintStyle, paddingLeft: `${8 + (nodo.level || 0) * 16}px` }}>
                    <span style={{ fontFamily: 'monospace', fontWeight: '900' }}>
                      {nodo.level === 0 ? '■ ' : '└─ '}
                    </span>
                    <strong>{nodo.nombre}</strong>
                  </td>
                  <td style={{ ...tdPrintStyle, fontWeight: '800' }}>{nodo.codigo}</td>
                  <td style={tdPrintStyle}>
                    {nodo.rifCliente ? `RIF: ${nodo.rifCliente}` : nodo.tipo || 'ÁREA'}
                  </td>
                  <td style={{ ...tdPrintStyle, fontWeight: '700' }}>
                    {nodo.centroCostos || 'CC-GEN'}
                  </td>
                  <td style={tdPrintStyle}>{nodo.areaM2 ? `${nodo.areaM2} m²` : 'S/D'}</td>
                  <td style={{ ...tdPrintStyle, fontWeight: '700' }}>
                    {nodo.categoriaNFPA99 || 'Estándar'}
                  </td>
                  <td style={tdPrintStyle}>{nodo.presionSala || 'Balanceada'}</td>
                  <td style={{ ...tdPrintStyle, fontWeight: '700' }}>
                    {nodo.planAsignado || 'Sin plan'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {modoImpresionPDF === 'FICHA_INDIVIDUAL' && nodoSeleccionado && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div
              style={{
                backgroundColor: '#dce6f1',
                border: '1.5px solid #5b9bd5',
                borderRadius: '10px',
                padding: '8px 14px',
                fontWeight: '800',
                fontSize: '12px',
                color: '#000000'
              }}
            >
              RUTA JERÁRQUICA MP: {nodoSeleccionado.breadcrumbText || nodoSeleccionado.nombre}
            </div>

            {esNodoSeleccionadoSedePrincipal && (
              <div
                style={{
                  border: '1.5px solid #5b9bd5',
                  borderRadius: '18px',
                  padding: '10px 16px',
                  fontSize: '12px',
                  lineHeight: '1.45',
                  color: '#000000'
                }}
              >
                <div style={{ fontWeight: '900', fontSize: '13px' }}>
                  CLIENTE / SEDE PRINCIPAL: {nodoSeleccionado.nombre}
                </div>
                <div>
                  <strong>Rif:</strong> {nodoSeleccionado.rifCliente || 'N/A'} •{' '}
                  <strong>At´n:</strong> {nodoSeleccionado.atencionContacto || 'Dirección'}
                </div>
                <div>
                  <strong>Dirección Fiscal:</strong>{' '}
                  {nodoSeleccionado.direccionFiscal || 'Caracas, Distrito Capital'}
                </div>
                <div>
                  <strong>Teléfonos:</strong> {nodoSeleccionado.telefonoCliente || 'N/A'} •{' '}
                  <strong>E-mail:</strong> {nodoSeleccionado.emailCliente || 'N/A'}
                </div>
              </div>
            )}

            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontSize: '11.5px',
                border: '1.5px solid #000000'
              }}
            >
              <tbody>
                <tr>
                  <td style={cellLabelPrint}>Nombre del Ambiente / Sede</td>
                  <td style={{ ...cellValuePrint, fontWeight: '900' }}>
                    {nodoSeleccionado.nombre}
                  </td>
                  <td style={cellLabelPrint}>Código / Centro Costos</td>
                  <td style={{ ...cellValuePrint, fontWeight: '800' }}>
                    {nodoSeleccionado.codigo} • {nodoSeleccionado.centroCostos || 'CC-GEN'}
                  </td>
                </tr>
                <tr>
                  <td style={cellLabelPrint}>Categoría Norma NFPA 99</td>
                  <td style={{ ...cellValuePrint, fontWeight: '800', color: '#991b1b' }}>
                    {nodoSeleccionado.categoriaNFPA99 || 'Estándar'}
                  </td>
                  <td style={cellLabelPrint}>Superficie Construida</td>
                  <td style={{ ...cellValuePrint, fontWeight: '800' }}>
                    {nodoSeleccionado.areaM2 ? `${nodoSeleccionado.areaM2} m²` : 'S/D'}
                  </td>
                </tr>
                <tr>
                  <td style={cellLabelPrint}>Régimen de Presión (HVAC)</td>
                  <td style={{ ...cellValuePrint, fontWeight: '700' }}>
                    {nodoSeleccionado.presionSala || 'Balanceada'}
                  </td>
                  <td style={cellLabelPrint}>Plan Preventivo Ligado</td>
                  <td style={{ ...cellValuePrint, fontWeight: '700' }}>
                    {nodoSeleccionado.planAsignado || 'Sin plan'}
                  </td>
                </tr>
                <tr>
                  <td style={cellLabelPrint}>Recubrimiento / Pintura</td>
                  <td style={cellValuePrint}>{nodoSeleccionado.tipoPintura || 'Estándar'}</td>
                  <td style={cellLabelPrint}>Especificación de Piso</td>
                  <td style={cellValuePrint}>{nodoSeleccionado.tipoPiso || 'Estándar'}</td>
                </tr>
                <tr>
                  <td style={cellLabelPrint}>Gases Medicinales NFPA 99</td>
                  <td style={{ ...cellValuePrint, fontWeight: '700' }} colSpan={3}>
                    {Array.isArray(nodoSeleccionado.gasesMedicinales) &&
                    nodoSeleccionado.gasesMedicinales.length > 0
                      ? nodoSeleccionado.gasesMedicinales.join('  |  ')
                      : 'Sin tomas de gases medicinales registradas en este espacio'}
                  </td>
                </tr>
                <tr>
                  <td style={cellLabelPrint}>Observaciones Técnicas</td>
                  <td style={cellValuePrint} colSpan={3}>
                    {nodoSeleccionado.observaciones ||
                      'Ambiente inspeccionado y auditado bajo protocolo de ingeniería hospitalaria NFPA 99.'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        <div style={{ marginTop: '34px', display: 'flex', justifyContent: 'center' }}>
          <div style={{ textAlign: 'center', width: '280px' }}>
            {firmaGuardadaCEO ? (
              <img
                src={firmaGuardadaCEO}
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
                width="180"
                height="48"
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
                fontSize: '12px',
                color: '#000000'
              }}
            >
              Ing. Deivy Meléndez
            </div>
            <div style={{ fontSize: '11px', fontWeight: '700', color: '#1e293b' }}>
              Presidente / CEO — IGC INTEGRA, C.A.
            </div>
            <div style={{ fontSize: '10.5px', color: '#334155' }}>
              Rif: J-507899632 • deivy.melendez@igcintegra.com
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================
          CABECERA INTERACTIVA EN PANTALLA
         ======================================================================== */}
      <div
        className="no-print"
        style={{
          background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
          borderRadius: '16px',
          padding: '20px 24px',
          color: '#ffffff',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '16px',
          boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.3)'
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
            <span
              style={{
                backgroundColor: '#0284c7',
                padding: '4px 10px',
                borderRadius: '999px',
                fontSize: '11px',
                fontWeight: '800'
              }}
            >
              MÓDULO 2 • CLIENTES, SEDES PRINCIPALES Y ÁRBOL DE LOCALIZACIONES (ESTILO MP)
            </span>
          </div>
          <h1 style={{ margin: 0, fontSize: '20px', fontWeight: '800' }}>
            Registro Fiscal de Clientes / Sedes Principales y Árbol de Espacios NFPA 99
          </h1>
          <p style={{ margin: '4px 0 0 0', fontSize: '12.5px', color: '#cbd5e1' }}>
            Protección relacional activa: un área con OTs abiertas no puede borrarse hasta cerrar o eliminar primero su OT
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            onClick={() => abrirModalCrear(null)}
            style={{
              padding: '10px 14px',
              backgroundColor: '#0284c7',
              color: '#ffffff',
              border: 'none',
              borderRadius: '10px',
              fontSize: '12px',
              fontWeight: '800',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <Plus size={16} /> + Nueva Sede Principal
          </button>

          {nodoSeleccionado && (
            <button
              onClick={() => abrirModalCrear(nodoSeleccionado)}
              style={{
                padding: '10px 14px',
                backgroundColor: '#10b981',
                color: '#ffffff',
                border: 'none',
                borderRadius: '10px',
                fontSize: '12px',
                fontWeight: '800',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <FolderPlus size={16} /> + Sub-Área en "{nodoSeleccionado.codigo}"
            </button>
          )}

          <button
            onClick={exportarLocalizacionesExcel}
            style={{
              padding: '10px 14px',
              backgroundColor: '#059669',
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
            <FileSpreadsheet size={16} /> Exportar Excel (.xlsx)
          </button>

          <button
            onClick={exportarArbolGeneralPDF}
            style={{
              padding: '10px 14px',
              backgroundColor: '#ffffff',
              color: '#0f172a',
              border: 'none',
              borderRadius: '10px',
              fontSize: '12px',
              fontWeight: '800',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <Printer size={16} color="#0284c7" /> PDF Árbol General
          </button>

          <button
            onClick={exportarFichaTecnicaIndividualPDF}
            style={{
              padding: '10px 14px',
              backgroundColor: '#f59e0b',
              color: '#0f172a',
              border: 'none',
              borderRadius: '10px',
              fontSize: '12px',
              fontWeight: '800',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <FileText size={16} color="#0f172a" /> PDF Ficha Técnica (1 Pág.)
          </button>

          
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

      {/* BARRA DE RUTA SUPERIOR ESTILO MP SOFTWARE */}
      <div
        className="no-print"
        style={{
          backgroundColor: '#1e293b',
          color: '#ffffff',
          borderRadius: '12px',
          padding: '12px 18px',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          borderLeft: '5px solid #38bdf8'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span
            style={{
              backgroundColor: '#0284c7',
              color: '#ffffff',
              padding: '3px 8px',
              borderRadius: '6px',
              fontSize: '11px',
              fontWeight: '800'
            }}
          >
            RUTA MP
          </span>
          <span style={{ fontFamily: 'monospace', fontSize: '13.5px', fontWeight: '700', color: '#e0f2fe' }}>
            {nodoSeleccionado && Array.isArray(nodoSeleccionado.breadcrumbIds) ? (
              (nodoSeleccionado.breadcrumbIds || []).map((idRuta, idx) => {
                const n = nodeMap[idRuta];
                if (!n) return null;
                return (
                  <span
                    key={idRuta}
                    onClick={() => setNodoSeleccionado(n)}
                    style={{ cursor: 'pointer' }}
                  >
                    {idx === 0 ? '\\ ' : ' ▸ '}
                    <span
                      style={{
                        textDecoration:
                          idRuta === nodoSeleccionado.id ? 'underline' : 'none',
                        color: idRuta === nodoSeleccionado.id ? '#38bdf8' : '#f8fafc'
                      }}
                    >
                      {String(n.nombre || '').toUpperCase()}
                    </span>
                  </span>
                );
              })
            ) : (
              '\\ CATASTRO EN CERO — REGISTRA TU PRIMERA SEDE PRINCIPAL'
            )}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11.5px' }}>
          <span style={{ color: '#94a3b8' }}>
            Localizaciones: <strong style={{ color: '#ffffff' }}>{totalLocalizaciones}</strong> |
            Cat. 1 Críticas: <strong style={{ color: '#f87171' }}>{totalAreasCriticasCat1}</strong>
          </span>
          <button onClick={expandirTodo} style={btnTreeControlStyle}>
            [+] Expandir Todo
          </button>
          <button onClick={colapsarTodo} style={btnTreeControlStyle}>
            [-] Colapsar Raíces
          </button>
        </div>
      </div>

      {/* PANEL PRINCIPAL EN PANTALLA */}
      <div
        className="no-print"
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(580px, 1.6fr) minmax(340px, 1fr)',
          gap: '18px',
          alignItems: 'start'
        }}
      >
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '14px',
            border: '1px solid #cbd5e1',
            overflow: 'hidden',
            boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)'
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
                placeholder="Buscar sede, cliente, RIF, edificio, quirófano o Centro de Costos..."
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 12px 8px 34px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '12.5px',
                  boxSizing: 'border-box'
                }}
              />
            </div>

            <button
              onClick={exportarLocalizacionesExcel}
              style={{
                padding: '8px 12px',
                backgroundColor: '#059669',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                fontSize: '11.5px',
                fontWeight: '800',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '5px'
              }}
            >
              <FileSpreadsheet size={14} /> Excel
            </button>

            <button
              onClick={() => cargarArbolZonas()}
              style={{
                padding: '8px 10px',
                backgroundColor: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                cursor: 'pointer'
              }}
              title="Refrescar árbol"
            >
              <RefreshCw size={15} color="#334155" />
            </button>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead>
                <tr style={{ backgroundColor: '#f1f5f9', textAlign: 'left' }}>
                  <th style={thStyle}>Localizaciones / Clientes (Árbol MP)</th>
                  <th style={thStyle}>Código</th>
                  <th style={thStyle}>Centro de Costos</th>
                  <th style={thStyle}>Plan Asignado</th>
                  <th style={thStyle}>Norma NFPA 99 / RIF</th>
                  <th style={thStyle}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {cargando ? (
                  <tr>
                    <td colSpan={6} style={{ padding: '30px', textAlign: 'center', color: '#64748b' }}>
                      Construyendo árbol jerárquico de localizaciones...
                    </td>
                  </tr>
                ) : (listaPlanaJerarquica || []).filter(esNodoVisibleEnArbol).length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ padding: '36px 20px', textAlign: 'center', color: '#64748b' }}>
                      No hay sedes ni áreas registradas (Catastro en 0). Haz clic en <strong>"+ Nueva Sede Principal"</strong> arriba a la derecha para crear la primera.
                    </td>
                  </tr>
                ) : (
                  (listaPlanaJerarquica || []).filter(esNodoVisibleEnArbol).map((nodo) => {
                    const tieneHijos = Array.isArray(nodo.children) && nodo.children.length > 0;
                    const estaExpandido = nodosExpandidos[nodo.id] !== false;
                    const esSeleccionado = nodoSeleccionado?.id === nodo.id;
                    const esCat1 = String(nodo.categoriaNFPA99 || '').includes('Cat. 1');
                    const esRaiz = !nodo.parentId || nodo.parentId === 'ROOT' || nodo.tipo === 'SEDE';

                    return (
                      <tr
                        key={nodo.id}
                        onClick={() => setNodoSeleccionado(nodo)}
                        style={{
                          borderBottom: '1px solid #e2e8f0',
                          backgroundColor: esSeleccionado ? '#e0f2fe' : '#ffffff',
                          cursor: 'pointer'
                        }}
                      >
                        <td style={{ padding: '10px 12px' }}>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              paddingLeft: `${(nodo.level || 0) * 22}px`,
                              gap: '8px'
                            }}
                          >
                            {tieneHijos ? (
                              <button
                                type="button"
                                onClick={(e) => alternarNodo(nodo.id, e)}
                                style={{
                                  width: '20px',
                                  height: '20px',
                                  borderRadius: '4px',
                                  border: '1px solid #64748b',
                                  backgroundColor: estaExpandido ? '#0f172a' : '#ffffff',
                                  color: estaExpandido ? '#ffffff' : '#0f172a',
                                  fontFamily: 'monospace',
                                  fontWeight: '900',
                                  fontSize: '12px',
                                  lineHeight: '1',
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  flexShrink: 0
                                }}
                              >
                                {estaExpandido ? '-' : '+'}
                              </button>
                            ) : (
                              <span
                                style={{
                                  width: '20px',
                                  display: 'inline-block',
                                  textAlign: 'center',
                                  color: '#94a3b8',
                                  fontFamily: 'monospace',
                                  fontWeight: '700'
                                }}
                              >
                                └─
                              </span>
                            )}

                            <div>
                              <div
                                style={{
                                  fontWeight: (nodo.level || 0) <= 1 ? '800' : '700',
                                  color: '#0f172a',
                                  fontSize: nodo.level === 0 ? '13px' : '12.5px'
                                }}
                              >
                                {nodo.nombre}
                              </div>
                              <div style={{ fontSize: '10.5px', color: '#64748b' }}>
                                {esRaiz
                                  ? `SEDE PRINCIPAL • At´n: ${
                                      nodo.atencionContacto || 'Sin asignar'
                                    }`
                                  : `${nodo.tipo || 'LOCALIZACIÓN'} • ${
                                      nodo.areaM2 ? `${nodo.areaM2} m²` : 'Área S/D'
                                    }`}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td style={{ padding: '10px 12px', fontWeight: '900', color: '#0369a1' }}>
                          {nodo.codigo}
                        </td>

                        <td style={{ padding: '10px 12px' }}>
                          <span
                            style={{
                              backgroundColor: '#f1f5f9',
                              border: '1px solid #cbd5e1',
                              padding: '3px 7px',
                              borderRadius: '6px',
                              fontWeight: '700',
                              fontSize: '11px',
                              color: '#334155'
                            }}
                          >
                            {nodo.centroCostos || 'CC-GEN'}
                          </span>
                        </td>

                        <td
                          style={{
                            padding: '10px 12px',
                            fontSize: '11.5px',
                            color: '#0f766e',
                            fontWeight: '700'
                          }}
                        >
                          {nodo.planAsignado || 'Sin plan'}
                        </td>

                        <td style={{ padding: '10px 12px' }}>
                          {esRaiz && nodo.rifCliente && (
                            <div
                              style={{
                                fontSize: '11px',
                                fontWeight: '900',
                                color: '#0f172a',
                                marginBottom: '2px'
                              }}
                            >
                              RIF: {nodo.rifCliente}
                            </div>
                          )}
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '2px 7px',
                              borderRadius: '6px',
                              fontSize: '10.5px',
                              fontWeight: '800',
                              backgroundColor: esCat1 ? '#fee2e2' : '#e0f2fe',
                              color: esCat1 ? '#991b1b' : '#0369a1'
                            }}
                          >
                            {esCat1 ? 'NFPA 99 Cat. 1' : nodo.categoriaNFPA99?.slice(0, 16) || 'Estándar'}
                          </span>
                        </td>

                        <td style={{ padding: '10px 12px' }}>
                          <div style={{ display: 'flex', gap: '5px' }}>
                            <button
                              type="button"
                              title="Agregar sub-localización hija"
                              onClick={(e) => {
                                e.stopPropagation();
                                abrirModalCrear(nodo);
                              }}
                              style={btnActionSmall('#dcfce7', '#166534')}
                            >
                              <Plus size={13} />
                            </button>

                            <button
                              type="button"
                              title="Editar datos fiscales o especificaciones"
                              onClick={(e) => abrirModalEditar(nodo, e)}
                              style={btnActionSmall('#e0f2fe', '#0369a1')}
                            >
                              <Edit3 size={13} />
                            </button>

                            <button
                              type="button"
                              title="Eliminar localización"
                              onClick={(e) => confirmarEliminarZona(nodo, e)}
                              style={btnActionSmall('#fee2e2', '#991b1b')}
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

        {/* COLUMNA DERECHA: FICHA DE DATOS FISCALES + INGENIERÍA NFPA 99 */}
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '14px',
            border: '1px solid #cbd5e1',
            overflow: 'hidden',
            boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)'
          }}
        >
          <div
            style={{
              background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
              color: '#ffffff',
              padding: '16px 18px',
              borderBottom: '3px solid #0284c7',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '10px'
            }}
          >
            <div>
              <div style={{ fontSize: '10.5px', color: '#38bdf8', fontWeight: '800' }}>
                {esNodoSeleccionadoSedePrincipal
                  ? 'FICHA FISCAL DE SEDE PRINCIPAL + INGENIERÍA'
                  : 'ESPECIFICACIONES TÉCNICAS DEL AMBIENTE'}
              </div>
              <h3 style={{ margin: '3px 0 0 0', fontSize: '15px', fontWeight: '800' }}>
                {nodoSeleccionado ? nodoSeleccionado.nombre : 'Selecciona una localización'}
              </h3>
            </div>

            {nodoSeleccionado && (
              <button
                onClick={exportarFichaTecnicaIndividualPDF}
                style={{
                  padding: '7px 11px',
                  backgroundColor: '#f59e0b',
                  color: '#0f172a',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '11px',
                  fontWeight: '800',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px',
                  flexShrink: 0
                }}
              >
                <FileText size={14} /> PDF Ficha
              </button>
            )}
          </div>

          {nodoSeleccionado ? (
            <div style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {esNodoSeleccionadoSedePrincipal && (
                <div
                  style={{
                    backgroundColor: '#eff6ff',
                    border: '1.5px solid #93c5fd',
                    borderRadius: '10px',
                    padding: '12px',
                    fontSize: '12px'
                  }}
                >
                  <div
                    style={{
                      fontSize: '10.5px',
                      fontWeight: '900',
                      color: '#1e3a8a',
                      textTransform: 'uppercase',
                      marginBottom: '6px'
                    }}
                  >
                    📋 Datos Fiscales por Defecto (Para Presupuestos e Informes)
                  </div>
                  <div style={{ display: 'grid', gap: '4px', color: '#0f172a' }}>
                    <div>
                      <strong>Código Cliente:</strong>{' '}
                      <span style={{ color: '#0369a1', fontWeight: '900' }}>
                        {nodoSeleccionado.codigo}
                      </span>{' '}
                      | <strong>RIF:</strong> {nodoSeleccionado.rifCliente || 'Sin registrar'}
                    </div>
                    <div>
                      <strong>Atención (At´n:):</strong>{' '}
                      {nodoSeleccionado.atencionContacto || 'Sin registrar'}
                    </div>
                    <div>
                      <strong>Dirección Fiscal:</strong>{' '}
                      {nodoSeleccionado.direccionFiscal || 'Sin registrar'}
                    </div>
                    <div>
                      <strong>Teléfonos:</strong> {nodoSeleccionado.telefonoCliente || 'N/A'} |{' '}
                      <strong>E-mail:</strong> {nodoSeleccionado.emailCliente || 'N/A'}
                    </div>
                  </div>
                </div>
              )}

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '10px',
                  fontSize: '12px'
                }}
              >
                <div style={specBoxStyle}>
                  <span style={specLabelStyle}>Código / Centro Costos</span>
                  <div style={specValueStyle}>
                    {nodoSeleccionado.codigo} • {nodoSeleccionado.centroCostos || 'CC-GEN'}
                  </div>
                </div>

                <div style={specBoxStyle}>
                  <span style={specLabelStyle}>Superficie Construida</span>
                  <div style={specValueStyle}>
                    {nodoSeleccionado.areaM2 ? `${nodoSeleccionado.areaM2} m²` : 'No especificada'}
                  </div>
                </div>

                <div
                  style={{
                    ...specBoxStyle,
                    gridColumn: '1 / -1',
                    backgroundColor: '#fef2f2',
                    borderColor: '#fecaca'
                  }}
                >
                  <span style={{ ...specLabelStyle, color: '#991b1b' }}>
                    Clasificación de Riesgo Norma NFPA 99
                  </span>
                  <div style={{ ...specValueStyle, color: '#7f1d1d' }}>
                    {nodoSeleccionado.categoriaNFPA99 || 'No clasificada'}
                  </div>
                </div>

                <div style={specBoxStyle}>
                  <span style={specLabelStyle}>Tipo de Recubrimiento / Pintura</span>
                  <div style={specValueStyle}>{nodoSeleccionado.tipoPintura || 'Estándar'}</div>
                </div>

                <div style={specBoxStyle}>
                  <span style={specLabelStyle}>Tipo de Piso Clínico</span>
                  <div style={specValueStyle}>{nodoSeleccionado.tipoPiso || 'Estándar'}</div>
                </div>

                <div style={{ ...specBoxStyle, gridColumn: '1 / -1' }}>
                  <span style={specLabelStyle}>Régimen de Presión Diferencial de Sala (HVAC)</span>
                  <div style={{ ...specValueStyle, color: '#0369a1' }}>
                    {nodoSeleccionado.presionSala || 'Balanceada / Neutra'}
                  </div>
                </div>
              </div>

              <div style={specBoxStyle}>
                <span style={specLabelStyle}>
                  Red de Gases Medicinales y Vacío Clínico en Sala (NFPA 99)
                </span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '6px' }}>
                  {Array.isArray(nodoSeleccionado.gasesMedicinales) &&
                  nodoSeleccionado.gasesMedicinales.length > 0 ? (
                    (nodoSeleccionado.gasesMedicinales || []).map((gas, i) => (
                      <span
                        key={i}
                        style={{
                          backgroundColor: '#dcfce7',
                          color: '#166534',
                          border: '1px solid #86efac',
                          padding: '3px 8px',
                          borderRadius: '999px',
                          fontSize: '11px',
                          fontWeight: '700'
                        }}
                      >
                        ✓ {gas}
                      </span>
                    ))
                  ) : (
                    <span style={{ fontSize: '11.5px', color: '#64748b' }}>
                      Sin tomas de gases medicinales registradas
                    </span>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
                <button
                  onClick={(e) => abrirModalEditar(nodoSeleccionado, e)}
                  style={{
                    flex: 1,
                    padding: '10px',
                    backgroundColor: '#0284c7',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    fontWeight: '800',
                    fontSize: '12px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px'
                  }}
                >
                  <Edit3 size={14} />{' '}
                  {esNodoSeleccionadoSedePrincipal
                    ? 'Editar Datos Fiscales / Sede'
                    : 'Editar Ficha Técnica'}
                </button>
              </div>
            </div>
          ) : (
            <div style={{ padding: '30px', textAlign: 'center', color: '#64748b', fontSize: '13px' }}>
              Haz clic sobre cualquier fila del árbol izquierdo para inspeccionar sus datos.
            </div>
          )}
        </div>
      </div>

      {/* MODAL DE CREACIÓN / EDICIÓN */}
      {modalAbierto && (
        <div
          className="no-print"
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.75)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '20px'
          }}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              width: '100%',
              maxWidth: '880px',
              maxHeight: '92vh',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)'
            }}
          >
            <div
              style={{
                background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
                color: '#ffffff',
                padding: '18px 24px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <div>
                <h2 style={{ margin: 0, fontSize: '17px', fontWeight: '800' }}>
                  {modoEdicion
                    ? `Editar ${
                        esFormularioSedePrincipal ? 'Sede Principal / Cliente' : 'Localización'
                      }: ${formZona.nombre}`
                    : esFormularioSedePrincipal
                    ? 'Registrar Nuevo Cliente / Sede Principal (Con Datos Fiscales)'
                    : 'Registrar Nueva Sub-Localización / Ambiente Clínico'}
                </h2>
              </div>
              <button
                onClick={() => setModalAbierto(false)}
                style={{
                  background: 'rgba(255,255,255,0.15)',
                  border: 'none',
                  color: '#ffffff',
                  padding: '8px',
                  borderRadius: '8px',
                  cursor: 'pointer'
                }}
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={guardarLocalizacion}
              style={{ padding: '22px 24px', overflowY: 'auto', flex: 1 }}
            >
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: '12px',
                  marginBottom: '18px'
                }}
              >
                <div>
                  <label style={labelFormStyle}>Ubicación Padre (Jerarquía)</label>
                  <select
                    value={formZona.parentId || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFormZona({
                        ...formZona,
                        parentId: val,
                        tipo: val === '' ? 'SEDE' : formZona.tipo === 'SEDE' ? 'EDIFICIO' : formZona.tipo
                      });
                    }}
                    style={inputFormStyle}
                  >
                    <option value="">🌐 NINGUNO (Es una Sede Principal / Cliente Raíz)</option>
                    {(listaPlanaJerarquica || [])
                      .filter((n) => n.id !== formZona.id)
                      .map((n) => (
                        <option key={n.id} value={n.id}>
                          {'\u00A0'.repeat((n.level || 0) * 3)}
                          {(n.level || 0) > 0 ? '└─ ' : '🏥 '}
                          {n.nombre} ({n.codigo})
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label style={labelFormStyle}>Nivel / Tipo de Registro</label>
                  <DynamicCatalogSelect
                    catalogKey="tiposLocalizacion"
                    value={formZona.tipo}
                    onChange={(val) => setFormZona({ ...formZona, tipo: val })}
                    options={listaTiposLocalizacion}
                    onCatalogUpdated={(cat) => cat?.listas && setCatalogos(cat.listas)}
                    placeholder="Nuevo tipo de espacio (ej: Azotea / Galpón)..."
                  />
                </div>

                <div>
                  <label style={labelFormStyle}>Sector / Perfil del Cliente</label>
                  <DynamicCatalogSelect
                    catalogKey="tiposClienteSede"
                    value={formZona.sectorCliente}
                    onChange={(val) => setFormZona({ ...formZona, sectorCliente: val })}
                    options={listaSectoresCliente}
                    onCatalogUpdated={(cat) => cat?.listas && setCatalogos(cat.listas)}
                    placeholder="Ej: Industrial / Condominio / Comercial..."
                  />
                </div>

                <div>
                  <label style={labelFormStyle}>
                    {esFormularioSedePrincipal
                      ? 'Código de Cliente (Ej: HCC, CMC) *'
                      : 'Código Técnico de Área *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={formZona.codigo}
                    onChange={(e) => setFormZona({ ...formZona, codigo: e.target.value })}
                    style={{ ...inputFormStyle, fontWeight: '900', color: '#0369a1' }}
                  />
                </div>

                <div style={{ gridColumn: 'span 2' }}>
                  <label style={labelFormStyle}>
                    {esFormularioSedePrincipal
                      ? 'Razón Social / Nombre del Cliente o Sede Principal *'
                      : 'Nombre del Edificio, Piso o Área Clínica *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={formZona.nombre}
                    onChange={(e) => setFormZona({ ...formZona, nombre: e.target.value })}
                    style={{ ...inputFormStyle, fontWeight: '800' }}
                  />
                </div>

                <div>
                  <label style={labelFormStyle}>Centro de Costos Contable</label>
                  <input
                    type="text"
                    value={formZona.centroCostos}
                    onChange={(e) => setFormZona({ ...formZona, centroCostos: e.target.value })}
                    style={inputFormStyle}
                  />
                </div>
              </div>

              {esFormularioSedePrincipal && (
                <div
                  style={{
                    backgroundColor: '#eff6ff',
                    border: '2px solid #60a5fa',
                    borderRadius: '12px',
                    padding: '16px',
                    marginBottom: '18px'
                  }}
                >
                  <div
                    style={{
                      fontSize: '12px',
                      fontWeight: '900',
                      color: '#1e3a8a',
                      textTransform: 'uppercase',
                      marginBottom: '12px'
                    }}
                  >
                    📋 Datos Fiscales y Contacto del Cliente (Se cargan solos al crear Presupuestos)
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                      gap: '12px'
                    }}
                  >
                    <div>
                      <label style={labelFormStyle}>RIF Fiscal del Cliente *</label>
                      <input
                        type="text"
                        required={false}
                        placeholder="Ej: J 00107494-5"
                        value={formZona.rifCliente}
                        onChange={(e) =>
                          setFormZona({ ...formZona, rifCliente: e.target.value })
                        }
                        style={{ ...inputFormStyle, backgroundColor: '#ffffff', fontWeight: '800' }}
                      />
                    </div>

                    <div>
                      <label style={labelFormStyle}>Persona Contacto / Atención (At´n:) *</label>
                      <input
                        type="text"
                        required={false}
                        placeholder="Ej: Ing. Eddy Perez"
                        value={formZona.atencionContacto}
                        onChange={(e) =>
                          setFormZona({ ...formZona, atencionContacto: e.target.value })
                        }
                        style={{ ...inputFormStyle, backgroundColor: '#ffffff', fontWeight: '800' }}
                      />
                    </div>

                    <div>
                      <label style={labelFormStyle}>Teléfonos del Cliente *</label>
                      <input
                        type="text"
                        value={formZona.telefonoCliente}
                        onChange={(e) =>
                          setFormZona({ ...formZona, telefonoCliente: e.target.value })
                        }
                        style={{ ...inputFormStyle, backgroundColor: '#ffffff' }}
                      />
                    </div>

                    <div>
                      <label style={labelFormStyle}>Correo Electrónico (E-mail)</label>
                      <input
                        type="email"
                        value={formZona.emailCliente}
                        onChange={(e) =>
                          setFormZona({ ...formZona, emailCliente: e.target.value })
                        }
                        style={{ ...inputFormStyle, backgroundColor: '#ffffff' }}
                      />
                    </div>

                    <div style={{ gridColumn: '1 / -1' }}>
                      <label style={labelFormStyle}>Dirección Fiscal Completa *</label>
                      <input
                        type="text"
                        required={false}
                        value={formZona.direccionFiscal}
                        onChange={(e) =>
                          setFormZona({ ...formZona, direccionFiscal: e.target.value })
                        }
                        style={{ ...inputFormStyle, backgroundColor: '#ffffff' }}
                      />
                    </div>
                  </div>
                </div>
              )}

              {esPerfilClinico ? (
                <>
                  <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: '12px',
                  marginBottom: '14px'
                }}
              >
                <div style={{ gridColumn: 'span 2' }}>
                  <label style={labelFormStyle}>Categoría de Riesgo según Norma NFPA 99</label>
                  <select
                    value={formZona.categoriaNFPA99}
                    onChange={(e) =>
                      setFormZona({ ...formZona, categoriaNFPA99: e.target.value })
                    }
                    style={inputFormStyle}
                  >
                    {CATEGORIAS_NFPA99.map((cat, idx) => (
                      <option key={idx} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={labelFormStyle}>Área / Superficie en m²</label>
                  <input
                    type="number"
                    step="0.01"
                    value={formZona.areaM2}
                    onChange={(e) => setFormZona({ ...formZona, areaM2: e.target.value })}
                    style={inputFormStyle}
                  />
                </div>

                <div>
                  <label style={labelFormStyle}>Tipo de Pintura / Recubrimiento</label>
                  <select
                    value={formZona.tipoPintura}
                    onChange={(e) => setFormZona({ ...formZona, tipoPintura: e.target.value })}
                    style={inputFormStyle}
                  >
                    {TIPOS_PINTURA.map((p, idx) => (
                      <option key={idx} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={labelFormStyle}>Tipo de Piso Clínico</label>
                  <select
                    value={formZona.tipoPiso}
                    onChange={(e) => setFormZona({ ...formZona, tipoPiso: e.target.value })}
                    style={inputFormStyle}
                  >
                    {TIPOS_PISO.map((piso, idx) => (
                      <option key={idx} value={piso}>
                        {piso}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={labelFormStyle}>Presión Diferencial de Sala (HVAC)</label>
                  <select
                    value={formZona.presionSala}
                    onChange={(e) => setFormZona({ ...formZona, presionSala: e.target.value })}
                    style={inputFormStyle}
                  >
                    {PRESIONES_SALA.map((pr, idx) => (
                      <option key={idx} value={pr}>
                        {pr}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ marginBottom: '16px' }}>
                <label style={labelFormStyle}>Gases Medicinales Disponibles</label>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '8px',
                    padding: '10px',
                    backgroundColor: '#f8fafc',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1'
                  }}
                >
                  {CATALOGO_GASES_NFPA99.map((gas) => {
                    const activo = (formZona.gasesMedicinales || []).includes(gas);
                    return (
                      <button
                        type="button"
                        key={gas}
                        onClick={() => toggleGasMedicinal(gas)}
                        style={{
                          padding: '6px 12px',
                          borderRadius: '999px',
                          fontSize: '11.5px',
                          fontWeight: '700',
                          cursor: 'pointer',
                          border: activo ? '1px solid #059669' : '1px solid #cbd5e1',
                          backgroundColor: activo ? '#dcfce7' : '#ffffff',
                          color: activo ? '#065f46' : '#475569'
                        }}
                      >
                        {activo ? '✓ ' : '+ '}
                        {gas}
                      </button>
                    );
                  })}
                </div>
              </div>

              
                </>
              ) : (
                <div
                  style={{
                    backgroundColor: '#f8fafc',
                    border: '1px solid #cbd5e1',
                    borderRadius: '10px',
                    padding: '14px',
                    marginBottom: '16px',
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                    gap: '12px'
                  }}
                >
                  <div style={{ gridColumn: '1 / -1', fontSize: '11.5px', color: '#0369a1', fontWeight: '700' }}>
                    Perfil "{formZona.sectorCliente}" activo: campos hospitalarios NFPA 99 (gases medicinales, presión diferencial y pisos clínicos) ocultos automáticamente.
                  </div>
                  <div>
                    <label style={labelFormStyle}>Área / Superficie en m² (Opcional)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={formZona.areaM2}
                      onChange={(e) => setFormZona({ ...formZona, areaM2: e.target.value })}
                      style={inputFormStyle}
                    />
                  </div>
                  <div>
                    <label style={labelFormStyle}>Observaciones Técnicas / Alcance</label>
                    <input
                      type="text"
                      placeholder="Ej: Torres A y B, cuarto de bombas, juntas..."
                      value={formZona.observaciones}
                      onChange={(e) => setFormZona({ ...formZona, observaciones: e.target.value })}
                      style={inputFormStyle}
                    />
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => setModalAbierto(false)}
                  style={{
                    padding: '10px 18px',
                    backgroundColor: '#f1f5f9',
                    color: '#334155',
                    border: '1px solid #cbd5e1',
                    borderRadius: '8px',
                    fontWeight: '700',
                    cursor: 'pointer'
                  }}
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
                    fontWeight: '800',
                    cursor: 'pointer'
                  }}
                >
                  Guardar en Árbol
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

const thStyle = {
  padding: '10px 12px',
  borderBottom: '2px solid #cbd5e1',
  fontSize: '11px',
  fontWeight: '800',
  color: '#334155',
  textTransform: 'uppercase'
};

const thPrintStyle = {
  padding: '7px 8px',
  border: '1.5px solid #000000',
  fontSize: '10.5px',
  fontWeight: '800',
  textTransform: 'uppercase'
};

const tdPrintStyle = {
  padding: '6px 8px',
  border: '1px solid #000000',
  verticalAlign: 'middle'
};

const cellLabelPrint = {
  padding: '8px 10px',
  backgroundColor: '#dce6f1',
  border: '1.5px solid #000000',
  fontWeight: '800',
  fontSize: '11px',
  color: '#000000',
  width: '22%',
  textTransform: 'uppercase'
};

const cellValuePrint = {
  padding: '8px 10px',
  backgroundColor: '#ffffff',
  border: '1.5px solid #000000',
  fontSize: '11.5px',
  color: '#000000',
  width: '28%'
};

const btnTreeControlStyle = {
  padding: '5px 10px',
  backgroundColor: 'rgba(255,255,255,0.12)',
  color: '#ffffff',
  border: '1px solid rgba(255,255,255,0.2)',
  borderRadius: '6px',
  fontSize: '11px',
  fontWeight: '700',
  cursor: 'pointer'
};

const btnActionSmall = (bg, color) => ({
  padding: '5px 7px',
  backgroundColor: bg,
  color: color,
  border: 'none',
  borderRadius: '6px',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center'
});

const specBoxStyle = {
  backgroundColor: '#f8fafc',
  border: '1px solid #e2e8f0',
  borderRadius: '8px',
  padding: '9px 11px'
};

const specLabelStyle = {
  display: 'block',
  fontSize: '10px',
  fontWeight: '800',
  color: '#64748b',
  textTransform: 'uppercase',
  marginBottom: '2px'
};

const specValueStyle = {
  fontSize: '12px',
  fontWeight: '800',
  color: '#0f172a'
};

const labelFormStyle = {
  display: 'block',
  fontSize: '11px',
  fontWeight: '700',
  color: '#334155',
  marginBottom: '4px',
  textTransform: 'uppercase'
};

const inputFormStyle = {
  width: '100%',
  padding: '8px 11px',
  borderRadius: '8px',
  border: '1px solid #cbd5e1',
  fontSize: '12.5px',
  boxSizing: 'border-box'
};