import React, { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  ArrowRightCircle,
  Eye,
  Inbox,
  Search
} from 'lucide-react';
import { formatUSD } from '../../../domain/finance/formatters';
import {
  Badge,
  type BadgeVariant,
  Button,
  Card,
  Drawer,
  EmptyState
} from '../../../shared/ui';
import { updatePublicQuoteRequestStatus } from '../catalogService';
import type { PublicQuoteRequestRecord } from '../catalogViewModel';

export interface PublicRequestsPanelProps {
  requests: PublicQuoteRequestRecord[];
  onLoadIntoQuoteBuilder: (request: PublicQuoteRequestRecord) => void;
  onRefresh: () => Promise<void> | void;
}

const REQUEST_STATUS_OPTIONS = [
  'Solicitud Web Cliente',
  'En Revisión Comercial',
  'CONVERTIDA',
  'DESCARTADA'
] as const;

function getRequestBadge(status = ''): {
  label: string;
  variant: BadgeVariant;
} {
  const upper = status.toUpperCase();
  if (upper.includes('CONVERT')) return { label: 'Convertida', variant: 'success' };
  if (upper.includes('DESCART') || upper.includes('ANUL')) {
    return { label: 'Descartada', variant: 'neutral' };
  }
  if (upper.includes('REVIS')) return { label: 'En revisión', variant: 'sky' };
  return { label: 'Pendiente web', variant: 'warning' };
}

export function PublicRequestsPanel({
  requests,
  onLoadIntoQuoteBuilder,
  onRefresh
}: PublicRequestsPanelProps) {
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'CONVERTIDA'>(
    'ALL'
  );
  const [search, setSearch] = useState('');
  const [selectedReq, setSelectedReq] =
    useState<PublicQuoteRequestRecord | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const filteredRequests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((r) => {
      const upper = String(r.estadoCotizacion || '').toUpperCase();
      if (statusFilter === 'PENDING') {
        if (upper.includes('CONVERT') || upper.includes('DESCART')) return false;
      } else if (statusFilter === 'CONVERTIDA') {
        if (!upper.includes('CONVERT')) return false;
      }

      if (q) {
        const text = [
          r.codigoOferta,
          r.clienteNombre,
          r.clienteRif,
          r.atencionA,
          r.telefonoCliente
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [requests, statusFilter, search]);

  const handleStatusChange = async (
    req: PublicQuoteRequestRecord,
    nextStatus: string
  ) => {
    if (updatingStatus) return;
    setUpdatingStatus(true);
    try {
      await updatePublicQuoteRequestStatus(req.id, nextStatus);
      toast.success(`Estado de solicitud actualizado a «${nextStatus}».`);
      setSelectedReq((prev) =>
        prev && prev.id === req.id
          ? { ...prev, estadoCotizacion: nextStatus as 'Solicitud Web Cliente' }
          : prev
      );
      await onRefresh();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'No se pudo actualizar el estado de la solicitud.'
      );
    } finally {
      setUpdatingStatus(false);
    }
  };

  return (
    <>
      <Card className="overflow-hidden">
        <div className="border-b border-slate-200 bg-slate-50/60 px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/60 p-0.5">
            {(
              [
                { key: 'ALL', label: 'Todas' },
                { key: 'PENDING', label: 'Pendientes' },
                { key: 'CONVERTIDA', label: 'Convertidas' }
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setStatusFilter(opt.key)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                  statusFilter === opt.key
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar solicitud web..."
              className="h-8 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        {filteredRequests.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Inbox className="h-5 w-5" />}
              title="Sin solicitudes web en este filtro"
              description="Las solicitudes enviadas por clientes desde catalogo.igcintegra.com aparecerán aquí listas para recalcularse con precios internos."
            />
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pl-5 pr-3">Código / Fecha</th>
                  <th className="px-3 py-2.5">Cliente / RIF</th>
                  <th className="px-3 py-2.5">Contacto</th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">
                    Ítems / Ref. Web
                  </th>
                  <th className="px-3 py-2.5">Estado</th>
                  <th className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRequests.map((req) => {
                  const badge = getRequestBadge(req.estadoCotizacion);
                  return (
                    <tr
                      key={req.id}
                      onClick={() => setSelectedReq(req)}
                      className="cursor-pointer hover:bg-slate-50/90 transition-colors"
                    >
                      <td className="py-3 pl-5 pr-3 whitespace-nowrap">
                        <div className="font-bold text-slate-900 tabular-nums">
                          {req.codigoOferta || req.id}
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          {req.fechaEmision}
                        </div>
                      </td>
                      <td className="px-3 py-3 max-w-xs">
                        <div className="font-semibold text-slate-900 truncate">
                          {req.clienteNombre}
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums truncate">
                          {req.clienteRif || 'RIF por confirmar'}
                        </div>
                      </td>
                      <td className="px-3 py-3 max-w-[180px]">
                        <div className="text-slate-800 truncate">
                          {req.atencionA || '—'}
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums truncate">
                          {req.telefonoCliente || 'Sin teléfono'}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap tabular-nums">
                        <div className="font-semibold text-slate-900">
                          {(req.items || []).length} ítems
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Ref. {formatUSD(req.totalUSD)}
                        </div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <Badge variant={badge.variant}>{badge.label}</Badge>
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            variant="secondary"
                            size="sm"
                            leftIcon={<Eye className="h-3.5 w-3.5" />}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedReq(req);
                            }}
                          >
                            Detalle
                          </Button>
                          <Button
                            variant="primary"
                            size="sm"
                            leftIcon={<ArrowRightCircle className="h-3.5 w-3.5" />}
                            onClick={(e) => {
                              e.stopPropagation();
                              onLoadIntoQuoteBuilder(req);
                            }}
                          >
                            Cargar en Cotizador B2B
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Drawer
        open={Boolean(selectedReq)}
        onOpenChange={(open) => {
          if (!open) setSelectedReq(null);
        }}
        size="xl"
        title={
          selectedReq
            ? `Solicitud Web · ${selectedReq.codigoOferta}`
            : 'Detalle de solicitud web'
        }
        description={selectedReq?.clienteNombre}
        footer={
          selectedReq ? (
            <>
              <Button
                variant="secondary"
                size="md"
                onClick={() => setSelectedReq(null)}
              >
                Cerrar
              </Button>
              <Button
                variant="primary"
                size="md"
                leftIcon={<ArrowRightCircle className="h-4 w-4" />}
                onClick={() => {
                  const target = selectedReq;
                  setSelectedReq(null);
                  onLoadIntoQuoteBuilder(target);
                }}
              >
                Cargar en Cotizador B2B
              </Button>
            </>
          ) : undefined
        }
      >
        {selectedReq && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
              <span className="font-semibold text-slate-700">
                Estado de atención comercial
              </span>
              <select
                disabled={updatingStatus}
                value={selectedReq.estadoCotizacion || 'Solicitud Web Cliente'}
                onChange={(e) =>
                  void handleStatusChange(selectedReq, e.target.value)
                }
                className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
              >
                {REQUEST_STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-white p-3.5">
              <div>
                <span className="text-slate-500 block">Empresa / Clínica</span>
                <strong className="text-slate-900">
                  {selectedReq.clienteNombre}
                </strong>
                <span className="block text-slate-500 tabular-nums">
                  RIF: {selectedReq.clienteRif || 'Por confirmar'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Solicitante</span>
                <strong className="text-slate-900">
                  {selectedReq.atencionA || '—'}
                </strong>
                <span className="block text-slate-500 tabular-nums">
                  Tel: {selectedReq.telefonoCliente || '—'}
                </span>
              </div>
              <div className="sm:col-span-2 border-t border-slate-100 pt-2">
                <span className="text-slate-500 block">Observaciones / Dirección</span>
                <p className="text-slate-700">
                  {selectedReq.tituloGeneralOferta} · {selectedReq.direccionFiscal}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="font-semibold uppercase tracking-wider text-slate-500 text-[11px]">
                Equipos solicitados ({(selectedReq.items || []).length})
              </h4>
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white overflow-hidden">
                {(selectedReq.items || []).map((it, idx) => (
                  <div
                    key={`${it.codigo}-${idx}`}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">
                        [{it.codigo}] {it.nombre}
                      </p>
                      {it.marcaModelo && (
                        <p className="text-[11px] text-slate-500 truncate">
                          {it.marcaModelo}
                        </p>
                      )}
                    </div>
                    <div className="text-right shrink-0 tabular-nums whitespace-nowrap">
                      <span className="font-bold text-slate-900 block">
                        {it.cantidad} {it.unidad || 'UND'}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {Number(it.precioUnitarioOfertaUSD) > 0
                          ? `Ref. ${formatUSD(it.precioUnitarioOfertaUSD)}`
                          : 'Bajo cotización'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Drawer>
    </>
  );
}
