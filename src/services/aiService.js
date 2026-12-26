// ============================================================================
// SERVICIO DE INTELIGENCIA ARTIFICIAL APLICADA A INGENIERÍA HOSPITALARIA
// IGC INTEGRA, C.A. (RIF: J-507899632) • Normas NFPA 99 / COVENIN / ASHRAE 170
// ============================================================================

const GEMINI_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';
const GEMINI_TIMEOUT_MS = 20000;

export function resolveGeminiApiKey() {
  const envKey =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_GEMINI_API_KEY === 'string'
      ? import.meta.env.VITE_GEMINI_API_KEY.trim()
      : '';
  if (envKey) {
    return envKey;
  }

  try {
    if (typeof globalThis.localStorage !== 'undefined') {
      return String(globalThis.localStorage.getItem('igc_gemini_api_key') || '').trim();
    }
  } catch {
    // Ignorar entornos sin acceso a localStorage
  }

  return '';
}

function parseGeminiJsonSafe(rawText) {
  if (typeof rawText !== 'string') return null;
  let cleaned = rawText.trim();
  if (!cleaned) return null;

  if (cleaned.startsWith('```')) {
    const firstNewline = cleaned.indexOf('\n');
    const closingFence = cleaned.lastIndexOf('```');
    if (firstNewline !== -1 && closingFence > firstNewline) {
      cleaned = cleaned.slice(firstNewline + 1, closingFence).trim();
    }
  }

  try {
    return JSON.parse(cleaned);
  } catch {
    return null;
  }
}

async function requestGeminiJson(prompt, apiKey, temperature = 0.25) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

  try {
    const res = await fetch(GEMINI_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature,
          responseMimeType: 'application/json'
        }
      })
    });

    if (!res.ok) {
      return null;
    }

    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    return parseGeminiJsonSafe(rawText);
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Analiza inteligentemente el Equipo (Tipo, Marca, Clasificación, Especificaciones)
 * y la Falla Específica reportada para generar un diagnóstico real, protocolo técnico
 * paso a paso y lista de actividades verificables (Checklist) sin textos genéricos.
 */
export const generateTechnicalDiagnosis = async ({
  equipoNombre = '',
  equipoClasificacion = '',
  equipoMarcaModelo = '',
  equipoEspecificaciones = '',
  fallaReportada = '',
  tipoMantenimiento = 'Correctivo Emergencia'
} = {}) => {
  const textoEquipo = `${equipoNombre} ${equipoClasificacion} ${equipoMarcaModelo}`.toLowerCase();
  const textoFalla = `${fallaReportada}`.toLowerCase();
  const apiKey = resolveGeminiApiKey();

  // 1. Intento de consulta en vivo a Google Gemini 2.5 Flash si existe API Key configurada
  if (apiKey && apiKey.length > 15) {
    try {
      const prompt = `Actúa como Director de Ingeniería Hospitalaria y Electromedicina de IGC INTEGRA, C.A. (RIF: J-507899632).
Analiza el siguiente caso técnico real y responde exclusivamente con un objeto JSON válido:
- Equipo: ${equipoNombre} (${equipoMarcaModelo})
- Clasificación: ${equipoClasificacion}
- Especificaciones: ${equipoEspecificaciones}
- Falla o Solicitud Reportada: ${fallaReportada}
- Tipo de Intervención: ${tipoMantenimiento}

Devuelve un objeto JSON con estas claves exactas:
{
  "diagnosticoCausaRaiz": "Análisis técnico preciso de causa raíz adaptado específicamente al equipo y falla",
  "protocoloIntervencion": "Pasos numerados técnicos (mecánicos, eléctricos, neumáticos o civiles) con rangos de medida y norma NFPA 99 / COVENIN",
  "normativaAplicable": "Norma específica aplicable (NFPA 99, ASHRAE 170, COVENIN)",
  "seguridadLOTO": "Medidas de bloqueo LOTO y EPP requeridos",
  "actividadesChecklist": ["Tarea técnica 1", "Tarea técnica 2", "Tarea técnica 3", "Tarea técnica 4", "Tarea técnica 5"]
}`;

      const parsed = await requestGeminiJson(prompt, apiKey, 0.25);
      if (
        parsed &&
        typeof parsed === 'object' &&
        !Array.isArray(parsed) &&
        typeof parsed.diagnosticoCausaRaiz === 'string' &&
        parsed.diagnosticoCausaRaiz.trim() &&
        typeof parsed.protocoloIntervencion === 'string' &&
        parsed.protocoloIntervencion.trim()
      ) {
        const checklistNormalizado = Array.isArray(parsed.actividadesChecklist)
          ? parsed.actividadesChecklist
              .map((item) => String(item ?? '').trim())
              .filter(Boolean)
          : [];
        return formatearRespuestaDiagnostico(
          {
            diagnosticoCausaRaiz: parsed.diagnosticoCausaRaiz.trim(),
            protocoloIntervencion: parsed.protocoloIntervencion.trim(),
            normativaAplicable:
              typeof parsed.normativaAplicable === 'string' && parsed.normativaAplicable.trim()
                ? parsed.normativaAplicable.trim()
                : 'Norma NFPA 99 / COVENIN',
            seguridadLOTO:
              typeof parsed.seguridadLOTO === 'string' && parsed.seguridadLOTO.trim()
                ? parsed.seguridadLOTO.trim()
                : 'Bloqueo LOTO y EPP reglamentario',
            actividadesChecklist: checklistNormalizado
          },
          equipoNombre,
          fallaReportada
        );
      }
    } catch (err) {
      console.warn('Usando motor experto local NFPA 99 / COVENIN por latencia de red:', err);
    }
  }

  // 2. MOTOR EXPERTO CONTEXTUALIZADO POR FAMILIA DE ACTIVO Y SÍNTOMA ESPECÍFICO
  const resultadoExperto = construirDiagnosticoContextualExperto({
    equipoNombre,
    equipoClasificacion,
    equipoMarcaModelo,
    textoEquipo,
    textoFalla,
    fallaReportada,
    tipoMantenimiento
  });

  return formatearRespuestaDiagnostico(resultadoExperto, equipoNombre, fallaReportada);
};

function construirDiagnosticoContextualExperto({
  equipoNombre,
  textoEquipo,
  textoFalla,
  fallaReportada
}) {
  const nombreActivo = equipoNombre || 'Activo Hospitalario';
  const fallaDesc = fallaReportada || 'Inspección y restablecimiento de parámetros nominales';

  // CASO A: PLANTAS DE VACÍO MÉDICO / COMPRESORES DE AIRE MEDICINAL / GASES NFPA 99
  if (
    textoEquipo.includes('vacío') ||
    textoEquipo.includes('vacio') ||
    textoEquipo.includes('gases') ||
    textoEquipo.includes('compresor') ||
    textoEquipo.includes('manifold') ||
    textoEquipo.includes('oxígeno') ||
    textoEquipo.includes('oxigeno')
  ) {
    const esSelloOFuga =
      textoFalla.includes('sello') ||
      textoFalla.includes('fuga') ||
      textoFalla.includes('caída') ||
      textoFalla.includes('presion') ||
      textoFalla.includes('presión') ||
      textoFalla.includes('inhg');

    return {
      diagnosticoCausaRaiz: esSelloOFuga
        ? `Pérdida de hermeticidad y degradación del régimen de presión/vacío en ${nombreActivo} motivada a fatiga mecánica en sellos rotativos, desajuste de histéresis en presostato diferencial o asiento defectuoso en válvula de retención (check), comprometiendo el umbral mínimo de 19 inHg (vacío) / 50-55 PSI (red positiva) exigido por NFPA 99.`
        : `Desviación operativa en ${nombreActivo} respecto a la demanda simultánea de puntos de consumo clínico (${fallaDesc}). Requiere compensación de alternancia en cabezales dúplex y verificación de alarmas maestras y de área.`,
      protocoloIntervencion: `1. Aislar mecánicamente el cabezal a intervenir cerrando válvula de bola de corte sin interrumpir el suministro de respaldo (redundancia obligatoria NFPA 99 Cat. 1) y aplicar bloqueo eléctrico LOTO.\n2. Desmontar acoplamiento y alojamiento de sello mecánico / válvula check; limpiar superficies de asiento, instalar repuesto grado médico y verificar alineación axial.\n3. Calibrar presostatos de arranque/parada y alternador automático (rango Vacío Clínico: arranque 19 inHg / parada 25 inHg; Aire/O2: 50–55 PSI constantes).\n4. Inspeccionar filtros bacteriológicos coalescentes, purgar condensados del tanque pulmón y medir consumo amperimétrico por fase con pinza True-RMS.\n5. Ejecutar prueba de caída de presión durante 15 minutos y certificar disparo de alarma maestra en panel de enfermería.`,
      normativaAplicable:
        'Norma NFPA 99 (Health Care Facilities Code - Cap. 5 Gas and Vacuum Systems) y COVENIN 253 (Codificación de Tuberías)',
      seguridadLOTO:
        'Bloqueo LOTO en seccionador tripolar, prohibición estricta de hidrocarburos/grasas en líneas de O2, guantes de nitrilo y protección auditiva.',
      actividadesChecklist: [
        `Aislar cabezal en ${nombreActivo} garantizando continuidad por línea de respaldo NFPA 99`,
        `Intervenir componente afectado (${fallaDesc}) y verificar estanqueidad en uniones y sellos`,
        'Calibrar presostato diferencial y validar alternancia automática entre bombas N° 1 y N° 2',
        'Medir corriente por fase (L1, L2, L3) y temperatura de carcasa en régimen de carga',
        'Certificar presión/vacío nominal en manómetro patrón y restablecer alarma maestra'
      ]
    };
  }

  // CASO B: CHILLERS / AGUA HELADA / UNIDADES MANEJADORAS DE AIRE (UMA) / CLIMATIZACIÓN QUIRÓFANOS
  if (
    textoEquipo.includes('chiller') ||
    textoEquipo.includes('uma') ||
    textoEquipo.includes('manejadora') ||
    textoEquipo.includes('hvac') ||
    textoEquipo.includes('aire acondicionado') ||
    textoEquipo.includes('condensador') ||
    textoEquipo.includes('hepa')
  ) {
    const esPresionOFlujo =
      textoFalla.includes('hepa') ||
      textoFalla.includes('presión') ||
      textoFalla.includes('presion') ||
      textoFalla.includes('caudal') ||
      textoFalla.includes('temperatura') ||
      textoFalla.includes('alta');

    return {
      diagnosticoCausaRaiz: esPresionOFlujo
        ? `Alteración del balance termohigrométrico y transferencia térmica en ${nombreActivo} (${fallaDesc}), originada por saturación de etapas de filtración (G4/F8/HEPA H14) o ensuciamiento en serpentines de intercambio, elevando el diferencial de presión estática y reduciendo el subenfriamiento/sobrecalentamiento.`
        : `Anomalía electromecánica y de control en ${nombreActivo} ante el reporte "${fallaDesc}". Se requiere diagnóstico de circuito frigorífico, variador de frecuencia (VFD), actuadores de agua helada y sensores de entalpía.`,
      protocoloIntervencion: `1. Verificar parámetros de entrada/salida en controlador microprocesado y registrar presiones de succión/descarga (o diferencial de agua helada 7°C entrada / 12°C retorno).\n2. Desenergizar unidad bajo protocolo LOTO; inspeccionar contactores, relés térmicos, tensión de correas/poleas y rodamientos de turbina impulsora.\n3. Realizar limpieza hidroquímica controlada de serpentines condensador/evaporador y drenaje de bandeja aséptica.\n4. En áreas quirúrgicas/críticas: auditar saturación de filtro absoluto HEPA 99.97% con manómetro diferencial (reemplazar si supera 250–300 Pa) y certificar presión positiva en sala (+5.0 a +7.5 Pa).\n5. Arrancar equipo, registrar consumo amperimétrico nominal, temperatura de suministro (18°C–21°C) y humedad relativa (45%–55% según ASHRAE 170).`,
      normativaAplicable:
        'ASHRAE Standard 170 (Ventilation of Health Care Facilities), Norma NFPA 99 Cap. 9 (HVAC) y COVENIN 1565',
      seguridadLOTO:
        'Bloqueo LOTO en interruptor principal, lentes de seguridad para manejo de químicos desincrustantes, mascarilla N95 para cambio de filtros biológicos.',
      actividadesChecklist: [
        `Inspeccionar parámetros operativos iniciales en ${nombreActivo} (${fallaDesc})`,
        'Limpiar intercambiadores térmicos / verificar estado de filtros G4, F8 y absoluto HEPA H14',
        'Revisar ajuste de borneras de potencia, contactores, variador VFD y consumo por fase',
        'Validar presiones de trabajo (Refrigerante / Agua Helada / Diferencial de Sala en Pa)',
        'Entregar activo en parámetros nominales de temperatura (18-21°C) y humedad relativa (45-55%)'
      ]
    };
  }

  // CASO C: POTENCIA ELÉCTRICA / PLANTAS DE EMERGENCIA / TRANSFERENCIAS ATS / TABLEROS AISLAMIENTO
  if (
    textoEquipo.includes('planta') ||
    textoEquipo.includes('generador') ||
    textoEquipo.includes('ups') ||
    textoEquipo.includes('tablero') ||
    textoEquipo.includes('aislamiento') ||
    textoEquipo.includes('eléctric') ||
    textoEquipo.includes('electric') ||
    textoEquipo.includes('ats')
  ) {
    return {
      diagnosticoCausaRaiz: `Perturbación en el sistema de potencia esencial y respaldo eléctrico de ${nombreActivo} (${fallaDesc}). En instalaciones hospitalarias Cat. 1, la transferencia al ramal crítico debe ejecutarse en menos de 10 segundos (Type 10 EES según NFPA 99) manteniendo el monitoreo de corriente de fuga en tableros de aislamiento quirúrgico (< 5 mA).`,
      protocoloIntervencion: `1. Ejecutar medición de calidad de energía: tensión fase-fase y fase-neutro, frecuencia (60 Hz), desbalance de corriente y temperatura de barras con cámara termográfica.\n2. Inspeccionar y reapretar con torquímetro las conexiones de potencia en interruptores termomagnéticos, contactores de transferencia (ATS) y embarrados.\n3. En grupos electrógenos/UPS: verificar estado de banco de baterías (voltaje en flotación y resistencia interna), precalentador de bloque, nivel de refrigerante/combustible y sensor de velocidad.\n4. En tableros de aislamiento de quirófanos (LIM): probar monitor de aislamiento de línea y verificar impedancia de puesta a tierra equipotencial (< 0.1 Ohm).\n5. Realizar prueba funcional de conmutación y restablecimiento bajo carga controlada.`,
      normativaAplicable:
        'Norma NFPA 99 Cap. 6 (Electrical Systems - Essential Electrical System Type 10), NFPA 70 (NEC Art. 517) y Código Eléctrico Nacional COVENIN 200',
      seguridadLOTO:
        'Guantes dieléctricos clase 00/0, calzado aislante, herramientas aisladas 1000V VDE y bloqueo LOTO con candado dieléctrico.',
      actividadesChecklist: [
        `Efectuar inspección termográfica y medición de tensión/corriente en ${nombreActivo}`,
        `Corregir condición reportada (${fallaDesc}) y aplicar torque reglamentario en borneras`,
        'Verificar sistema de control, baterías de arranque/respaldo y protecciones diferenciales',
        'Comprobar continuidad de puesta a tierra equipotencial y monitor de aislamiento (LIM)',
        'Ejecutar prueba de operación en carga y registrar parámetros eléctricos finales'
      ]
    };
  }

  // CASO D: ELECTROMEDICINA / EQUIPOS BIOMÉDICOS (MONITORES, ANESTESIA, VENTILADORES, DESFIBRILADORES)
  if (
    textoEquipo.includes('biomédic') ||
    textoEquipo.includes('biomedic') ||
    textoEquipo.includes('anestesia') ||
    textoEquipo.includes('monitor') ||
    textoEquipo.includes('ventilador') ||
    textoEquipo.includes('desfibrilador') ||
    textoEquipo.includes('autoclave') ||
    textoEquipo.includes('esteriliz')
  ) {
    return {
      diagnosticoCausaRaiz: `Desviación funcional o metrológica detectada en equipo de soporte clínico ${nombreActivo} (${fallaDesc}). Requiere intervención bajo protocolo de ingeniería biomédica, verificación de sensores transductores, fuente conmutada y prueba de seguridad eléctrica según IEC 60601-1 / NFPA 99.`,
      protocoloIntervencion: `1. Retirar temporalmente el equipo de uso con paciente y colocar etiqueta de "En Revisión Electromédica".\n2. Ejecutar autodiagnóstico interno (Self-Test) y auditar registro de errores (Error Log) en memoria no volátil.\n3. Inspeccionar tarjetas electrónicas de adquisición, fuente de alimentación AC/DC, batería interna de respaldo, válvulas proporcionales y líneas neumáticas internas.\n4. Realizar calibración funcional con simulador de paciente / analizador de flujo certificando exactitud dentro de tolerancia del fabricante (±2%).\n5. Ejecutar prueba de seguridad eléctrica (corriente de fuga a chasis y paciente < 100 µA, resistencia de tierra protectora < 0.2 Ohm).`,
      normativaAplicable:
        'Norma NFPA 99 Cap. 10 (Electrical Equipment), IEC 60601-1 (Seguridad Eléctrica de Equipos Médicos) y ISO 13485',
      seguridadLOTO:
        'Pulsera antiestática ESD, desinfección previa de superficies clínicas con amonio cuaternario y banco de pruebas aislado.',
      actividadesChecklist: [
        `Ejecutar autodiagnóstico electrónico y revisión física de ${nombreActivo}`,
        `Intervenir módulo/componente asociado a: ${fallaDesc}`,
        'Verificar batería interna de respaldo y estabilidad de fuente de poder',
        'Realizar calibración metrológica con patrón / simulador biomédico',
        'Certificar prueba de seguridad eléctrica (IEC 60601-1) y liberar para uso clínico'
      ]
    };
  }

  // CASO E: INFRAESTRUCTURA CIVIL HOSPITALARIA / DRENAJES / BOMBAS HIDRONEUMÁTICAS / RECUBRIMIENTOS
  return {
    diagnosticoCausaRaiz: `Requerimiento técnico de infraestructura e instalaciones en ${nombreActivo} originado por: "${fallaDesc}". La intervención debe garantizar la integridad estructural, estanqueidad hidráulica y asepsia de superficies clínicas exigidas en centros de salud.`,
    protocoloIntervencion: `1. Delimitar y señalizar el área de trabajo aplicando barreras de contención de polvo/partículas (ICRA Hospitalario) para proteger los servicios clínicos adyacentes.\n2. Inspeccionar el estado físico, mecánico o hidráulico de ${nombreActivo}, verificando presiones de prueba, pendientes de escorrentía, anclajes o adherencia de sustrato.\n3. Ejecutar la corrección técnica de "${fallaDesc}" empleando materiales grado hospitalario / industrial de alta resistencia (tuberías certificadas, selladores elastoméricos o recubrimiento epóxico antibacteriano).\n4. Realizar prueba hidráulica de estanqueidad / prueba de funcionamiento mecánico continuo sin fugas ni vibraciones.\n5. Efectuar limpieza profunda, sanitización del área intervenida y entrega formal a la coordinación de sede.`,
    normativaAplicable:
      'Normas Sanitarias de Proyecto y Construcción de Establecimientos de Salud, COVENIN 1753 / NFPA 99',
    seguridadLOTO:
      'Casco de seguridad, botas de seguridad con puntera, guantes de protección mecánica, señalización perimetral y barrera sanitaria.',
    actividadesChecklist: [
      `Acondicionar área y aplicar protocolo de contención sanitaria en ${nombreActivo}`,
      `Ejecutar desmontaje, preparación de superficie o apertura técnica para atender: ${fallaDesc}`,
      'Instalar componentes, tuberías, sellos o recubrimientos especificados',
      'Efectuar prueba de carga / estanqueidad / operación continua sin fugas',
      'Sanitizar el ambiente y firmar Acta de Conformidad Técnica con el cliente'
    ]
  };
}

function formatearRespuestaDiagnostico(datos, equipoNombre, fallaReportada) {
  const checklistFormateado = (datos.actividadesChecklist || []).map((desc, idx) => ({
    id: `act-${Date.now()}-${idx}`,
    descripcion: desc,
    completada: false
  }));

  const textoConsolidado = [
    `■ DIAGNÓSTICO DE CAUSA RAÍZ (${equipoNombre || 'ACTIVO'}):`,
    datos.diagnosticoCausaRaiz,
    '',
    `■ PROTOCOLO DE INTERVENCIÓN PASO A PASO:`,
    datos.protocoloIntervencion,
    '',
    `■ NORMATIVA TÉCNICA Y SEGURIDAD LOTO:`,
    `• Norma aplicable: ${datos.normativaAplicable}`,
    `• Seguridad / EPP: ${datos.seguridadLOTO}`
  ].join('\n');

  return {
    textoCompleto: textoConsolidado,
    diagnosticoCausaRaiz: datos.diagnosticoCausaRaiz,
    protocoloIntervencion: datos.protocoloIntervencion,
    normativaAplicable: datos.normativaAplicable,
    seguridadLOTO: datos.seguridadLOTO,
    actividadesChecklist: checklistFormateado,
    fallaAnalizada: fallaReportada
  };
}

// ============================================================================
// GENERADORES ADICIONALES PARA MÓDULOS 5 (PREVENTIVOS) Y 6 (PRESUPUESTOS APU)
// ============================================================================
export const generatePreventiveChecklist = async ({
  nombrePlan = '',
  especialidad = '',
  frecuencia = 'Mensual'
} = {}) => {
  const resultado = await generateTechnicalDiagnosis({
    equipoNombre: nombrePlan || especialidad,
    equipoClasificacion: especialidad,
    fallaReportada: `Rutina de Mantenimiento Preventivo (${frecuencia})`,
    tipoMantenimiento: 'Preventivo Programado'
  });
  return resultado;
};

function buildLocalFallbackAPUBudgetItems({
  descripcionProyecto = '',
  sedeNombre = ''
} = {}) {
  const desc = String(descripcionProyecto || 'Intervención de Ingeniería').trim();
  const sedeSuffix = String(sedeNombre || '').trim() ? ` (${String(sedeNombre).trim()})` : '';

  return [
    {
      codigo: 'IGC-APU-01',
      descripcion: `Levantamiento técnico, diagnóstico instrumental y protocolo de seguridad NFPA 99 para: ${desc}${sedeSuffix}`,
      unidad: 'SERV',
      cantidad: 1,
      precioUnitarioUSD: 185.0
    },
    {
      codigo: 'IGC-APU-02',
      descripcion: `Suministro de consumibles técnicos, kits de sellos/filtros e intervención electromecánica especializada en: ${desc}`,
      unidad: 'UND',
      cantidad: 1,
      precioUnitarioUSD: 420.0
    },
    {
      codigo: 'IGC-APU-03',
      descripcion:
        'Pruebas de carga, certificación de parámetros normativos y emisión de Acta Técnica de Conformidad IGC INTEGRA, C.A.',
      unidad: 'CERT',
      cantidad: 1,
      precioUnitarioUSD: 140.0
    }
  ];
}

function normalizeValidatedApuItems(candidate) {
  const rawArray = Array.isArray(candidate)
    ? candidate
    : Array.isArray(candidate?.items)
    ? candidate.items
    : Array.isArray(candidate?.partidas)
    ? candidate.partidas
    : null;

  if (!Array.isArray(rawArray) || rawArray.length === 0 || rawArray.length > 50) {
    return null;
  }

  const normalized = [];
  for (let i = 0; i < rawArray.length; i += 1) {
    const item = rawArray[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return null;
    }

    const descripcion = typeof item.descripcion === 'string' ? item.descripcion.trim() : '';
    const cantidadNum = Number(item.cantidad ?? 1);
    const precioNum = Number(item.precioUnitarioUSD);

    if (
      !descripcion ||
      !Number.isFinite(cantidadNum) ||
      cantidadNum <= 0 ||
      !Number.isFinite(precioNum) ||
      precioNum < 0
    ) {
      return null;
    }

    const codigoRaw = typeof item.codigo === 'string' ? item.codigo.trim().toUpperCase() : '';
    const unidadRaw = typeof item.unidad === 'string' ? item.unidad.trim().toUpperCase() : '';

    normalized.push({
      codigo: codigoRaw || `IGC-APU-${String(i + 1).padStart(2, '0')}`,
      descripcion,
      unidad: unidadRaw || 'UND',
      cantidad: Number(cantidadNum.toFixed(2)),
      precioUnitarioUSD: Number(precioNum.toFixed(2))
    });
  }

  return normalized.length > 0 ? normalized : null;
}

export const generateAPUBudgetItems = async ({
  descripcionProyecto = '',
  sedeNombre = ''
} = {}) => {
  const apiKey = resolveGeminiApiKey();

  if (apiKey && apiKey.length > 15) {
    try {
      const prompt = `Actúa como Director de Costos y Presupuestos APU de Ingeniería Hospitalaria en IGC INTEGRA, C.A. (RIF: J-507899632).
Genera entre 3 y 6 partidas técnicas de Análisis de Precios Unitarios (APU) bajo normas NFPA 99 / ASHRAE 170 / COVENIN para el siguiente alcance:
- Proyecto / Requerimiento: ${descripcionProyecto || 'Servicio técnico hospitalario'}
- Cliente / Sede: ${sedeNombre || 'Sede Principal'}

Devuelve exclusivamente un arreglo JSON con objetos que cumplan exactamente este esquema:
[
  {
    "codigo": "IGC-APU-01",
    "descripcion": "Descripción técnica detallada de la partida",
    "unidad": "SERV",
    "cantidad": 1,
    "precioUnitarioUSD": 185.0
  }
]`;

      const parsed = await requestGeminiJson(prompt, apiKey, 0.25);
      const validItems = normalizeValidatedApuItems(parsed);
      if (validItems) {
        return validItems;
      }
    } catch (err) {
      console.warn('Usando respaldo local APU por error o timeout en Gemini:', err);
    }
  }

  return buildLocalFallbackAPUBudgetItems({ descripcionProyecto, sedeNombre });
};

// Alias universales en Español e Inglés para compatibilidad total entre los módulos
export const generarDiagnosticoIA = generateTechnicalDiagnosis;
export const diagnoseWorkOrderWithAI = generateTechnicalDiagnosis;
export const generateWorkOrderDiagnosis = generateTechnicalDiagnosis;
export const getAIDiagnosis = generateTechnicalDiagnosis;

export const generarChecklistPreventivoIA = generatePreventiveChecklist;
export const generatePreventivePlanWithAI = generatePreventiveChecklist;

export const generarPartidasPresupuestoIA = generateAPUBudgetItems;
export const generateBudgetWithAI = generateAPUBudgetItems;
export const suggestAPUItemsWithAI = generateAPUBudgetItems;

export default {
  resolveGeminiApiKey,
  generateTechnicalDiagnosis,
  generarDiagnosticoIA,
  diagnoseWorkOrderWithAI,
  generateWorkOrderDiagnosis,
  getAIDiagnosis,
  generatePreventiveChecklist,
  generarChecklistPreventivoIA,
  generatePreventivePlanWithAI,
  generateAPUBudgetItems,
  generarPartidasPresupuestoIA,
  generateBudgetWithAI,
  suggestAPUItemsWithAI
};
