import { describe, expect, it } from 'vitest';
import {
  buildHelpdeskExportSheets,
  buildHelpdeskQrUrl,
  canUserConvertTicketToOt,
  canUserDeleteTicket,
  canUserManageHelpdesk,
  computeHelpdeskKpis,
  enrichTicketsWithContext,
  evaluateTicketSla,
  filterTickets,
  generateNextTicketCode,
  generateNextWorkOrderFolio,
  normalizeTicketPriority,
  normalizeTicketStatus,
  resolveActiveSedeIdFromProps
} from './helpdeskViewModel';

const BASE_NOW_MS = Date.parse('2026-11-15T14:00:00.000Z');

describe('helpdeskViewModel — SLA, estados legacy, contexto O(n), RBAC y Excel', () => {
  it('evalúa SLA EN_TIEMPO cuando el tiempo transcurrido está holgadamente dentro de la meta', () => {
    const createdOneHourAgo = BASE_NOW_MS - 60 * 60 * 1000;
    const sla = evaluateTicketSla(
      {
        estadoTicket: 'ABIERTO',
        nivelUrgenciaId: 'ALTA_OPERATIVA',
        slaHorasMax: 4,
        timestampCreacion: createdOneHourAgo
      },
      BASE_NOW_MS
    );

    expect(sla.slaStatus).toBe('EN_TIEMPO');
    expect(sla.isBreached).toBe(false);
    expect(sla.targetHours).toBe(4);
    expect(sla.elapsedHours).toBe(1);
    expect(sla.remainingHours).toBe(3);
  });

  it('evalúa SLA POR_VENCER cuando resta el 25% o menos del margen objetivo', () => {
    const createdThreeHoursTwentyAgo = BASE_NOW_MS - 200 * 60 * 1000;
    const sla = evaluateTicketSla(
      {
        estadoTicket: 'EN_ATENCION',
        prioridad: 'ALTA',
        timestampCreacion: createdThreeHoursTwentyAgo
      },
      BASE_NOW_MS
    );

    expect(sla.slaStatus).toBe('POR_VENCER');
    expect(sla.isDueSoon).toBe(true);
    expect(sla.isBreached).toBe(false);
    expect(sla.remainingMinutes).toBe(40);
  });

  it('evalúa SLA VENCIDO cuando un ticket abierto supera las horas objetivo NFPA 99', () => {
    const createdThreeHoursAgo = BASE_NOW_MS - 180 * 60 * 1000;
    const sla = evaluateTicketSla(
      {
        estadoTicket: 'ABIERTO',
        nivelUrgenciaId: 'CRITICA_NFPA99',
        timestampCreacion: createdThreeHoursAgo
      },
      BASE_NOW_MS
    );

    expect(sla.targetHours).toBe(2);
    expect(sla.slaStatus).toBe('VENCIDO');
    expect(sla.isBreached).toBe(true);
    expect(sla.remainingHours).toBe(-1);
  });

  it('evalúa SLA CUMPLIDO en tickets RESUELTO o CERRADO dentro del tiempo objetivo incluso días después', () => {
    const createdTenDaysAgo = BASE_NOW_MS - 10 * 24 * 60 * 60 * 1000;
    const sla = evaluateTicketSla(
      {
        estadoTicket: 'CERRADO',
        nivelUrgenciaId: 'CRITICA_NFPA99',
        slaHorasMax: 2,
        tiempoRespuestaMinutos: 35,
        cumpleSLA: true,
        timestampCreacion: createdTenDaysAgo
      },
      BASE_NOW_MS
    );

    expect(sla.slaStatus).toBe('CUMPLIDO');
    expect(sla.isBreached).toBe(false);
    expect(sla.elapsedMinutes).toBe(35);
  });

  it('normaliza etiquetas legacy y canónicas de estados y prioridades de Firestore', () => {
    expect(normalizeTicketStatus('ABIERTO')).toBe('ABIERTO');
    expect(normalizeTicketStatus('EN_ATENCION')).toBe('EN_ATENCION');
    expect(normalizeTicketStatus('EN_ATENCION_OT')).toBe('ESCALADO_OT');
    expect(normalizeTicketStatus('ESCALADO_OT')).toBe('ESCALADO_OT');
    expect(normalizeTicketStatus('RESUELTO')).toBe('RESUELTO');
    expect(normalizeTicketStatus('CERRADO')).toBe('CERRADO');

    expect(normalizeTicketPriority('CRITICA_NFPA99')).toBe('CRITICA');
    expect(normalizeTicketPriority('ALTA_OPERATIVA')).toBe('ALTA');
    expect(normalizeTicketPriority('MEDIA_PROGRAMADA')).toBe('MEDIA');
    expect(normalizeTicketPriority('BAJA_SOLICITUD')).toBe('BAJA');
  });

  it('enriquece tickets en O(n) resolviendo sede raíz, equipo, OT vinculada y KPIs', () => {
    const zones = [
      { id: 'sede-hcc', codigo: 'HCC', nombre: 'Hospital de Clínicas Caracas', tipo: 'SEDE' },
      { id: 'sede-cmc', codigo: 'CMC', nombre: 'Centro Médico de Caracas', tipo: 'SEDE' }
    ];
    const equipment = [
      { id: 'eq-1', codigo: 'CH-01', nombre: 'Chiller Quirófanos', sedeId: 'sede-hcc', ubicacion: 'Azotea' }
    ];
    const workOrders = [
      { id: 'ot-100', folio: 'OT-00100', estado: 'En Ejecución', ticketOrigenId: 'tkt-1' },
      { id: 'ot-101', folio: 'OT-00101', estado: 'Terminada', ticketOrigenId: 'tkt-2' }
    ];
    const rawTickets = [
      {
        id: 'tkt-1',
        codigoTicket: 'TKT-00100',
        sedeId: 'sede-hcc',
        equipoId: 'eq-1',
        tituloFalla: 'Alarma de alta presión en condensador',
        solicitanteNombre: 'Dra. Salazar',
        nivelUrgenciaId: 'CRITICA_NFPA99',
        estadoTicket: 'EN_ATENCION_OT',
        folioOTVinculada: 'OT-00100',
        timestampCreacion: BASE_NOW_MS - 30 * 60 * 1000
      },
      {
        id: 'tkt-2',
        codigoTicket: 'TKT-00101',
        sedeId: 'sede-cmc',
        tituloFalla: 'Baja presión de vacío en UCI',
        solicitanteNombre: 'Lic. Rivas',
        nivelUrgenciaId: 'ALTA_OPERATIVA',
        estadoTicket: 'EN_ATENCION_OT',
        folioOTVinculada: 'OT-00101',
        tiempoRespuestaMinutos: 45,
        timestampCreacion: BASE_NOW_MS - 300 * 60 * 1000
      },
      {
        id: 'tkt-3',
        codigoTicket: 'TKT-00102',
        sedeId: 'sede-hcc',
        tituloFalla: 'Fuga en toma mural O2',
        solicitanteNombre: 'Enf. Méndez',
        nivelUrgenciaId: 'CRITICA_NFPA99',
        estadoTicket: 'ABIERTO',
        timestampCreacion: BASE_NOW_MS - 240 * 60 * 1000
      }
    ];

    const enriched = enrichTicketsWithContext(
      rawTickets,
      zones,
      equipment,
      workOrders,
      BASE_NOW_MS
    );

    const t1 = enriched.find((x) => x.id === 'tkt-1')!;
    const t2 = enriched.find((x) => x.id === 'tkt-2')!;

    expect(t1.sedeNombre).toBe('Hospital de Clínicas Caracas');
    expect(t1.equipoCodigo).toBe('CH-01');
    expect(t1.statusKey).toBe('ESCALADO_OT');
    expect(t1.otStatusLabel).toBe('En Ejecución');

    // Ticket cuya OT vinculada ya está Terminada se sincroniza como RESUELTO conservando vínculo OT
    expect(t2.statusKey).toBe('RESUELTO');
    expect(t2.isEscalatedToOt).toBe(true);

    const hccFiltered = filterTickets(enriched, { activeSedeId: 'sede-hcc' });
    expect(hccFiltered).toHaveLength(2);

    const breachedOnly = filterTickets(enriched, {
      activeSedeId: 'TODAS',
      onlySlaBreached: true
    });
    expect(breachedOnly.map((x) => x.id)).toEqual(['tkt-3']);

    const kpis = computeHelpdeskKpis(enriched);
    expect(kpis.totalTickets).toBe(3);
    expect(kpis.openTicketsCount).toBe(2);
    expect(kpis.slaBreachedCount).toBe(1);
    expect(kpis.escalatedToOtCount).toBe(2);
    expect(kpis.slaCompliancePct).toBe(66.7);
  });

  it('valida segregación RBAC alineada 100% con firestore.rules', () => {
    const tecnico = { uid: 'u1', rol: 'TECNICO_CAMPO', aprobado: true, estado: 'ACTIVO' };
    const coordinador = { uid: 'u2', rol: 'COORDINADOR_SEDE', aprobado: true, estado: 'ACTIVO' };
    const auditor = { uid: 'u3', rol: 'AUDITOR_CLIENTE', aprobado: true, estado: 'ACTIVO' };
    const suspendido = { uid: 'u4', rol: 'DIRECTOR_OPERACIONES', aprobado: true, estado: 'SUSPENDIDO' };

    expect(canUserManageHelpdesk(tecnico)).toBe(true);
    expect(canUserConvertTicketToOt(tecnico)).toBe(true);
    expect(canUserDeleteTicket(tecnico)).toBe(false);

    expect(canUserManageHelpdesk(coordinador)).toBe(true);
    expect(canUserDeleteTicket(coordinador)).toBe(true);

    expect(canUserManageHelpdesk(auditor)).toBe(false);
    expect(canUserConvertTicketToOt(auditor)).toBe(false);
    expect(canUserDeleteTicket(auditor)).toBe(false);

    expect(canUserManageHelpdesk(suspendido)).toBe(false);
    expect(canUserDeleteTicket(suspendido)).toBe(false);
  });

  it('resuelve sedeActiva objeto/string, genera folios correlativos, URL QR productiva y hojas Excel', () => {
    expect(
      resolveActiveSedeIdFromProps({
        sedeActiva: { id: 'sede-hcc', nombre: 'HCC' }
      })
    ).toBe('sede-hcc');

    expect(generateNextTicketCode([])).toBe('TKT-00100');
    expect(
      generateNextTicketCode([{ codigoTicket: 'TKT-00104' }, { codigoTicket: 'TKT-00101' }])
    ).toBe('TKT-00105');

    expect(generateNextWorkOrderFolio([{ folio: 'OT-00112' }])).toBe('OT-00113');

    const qrUrl = buildHelpdeskQrUrl({
      sedeId: 'sede-hcc',
      originUrl: 'http://localhost:5173'
    });
    expect(qrUrl).toBe('https://app.igcintegra.com/?module=MOD_10_HELPDESK&sede=sede-hcc');
    expect(qrUrl.includes('localhost')).toBe(false);

    const enriched = enrichTicketsWithContext(
      [
        {
          id: 'tkt-9',
          codigoTicket: 'TKT-00109',
          tituloFalla: 'Revisión UMA Quirófano',
          solicitanteNombre: 'Dr. León',
          estadoTicket: 'ABIERTO',
          timestampCreacion: BASE_NOW_MS
        }
      ],
      [],
      [],
      [],
      BASE_NOW_MS
    );

    const sheets = buildHelpdeskExportSheets(enriched);
    expect(sheets).toHaveLength(1);
    expect(sheets[0].name).toBe('Mesa de Ayuda y SLA');
    expect(sheets[0].rows).toHaveLength(1);
    expect(sheets[0].rows[0].codigoTicket).toBe('TKT-00109');
  });
});
