import React, { useEffect, useState } from 'react';
import { Printer } from 'lucide-react';
import CorporateLogo from '../../../components/CorporateLogo';
import { formatUSD } from '../../../domain/finance/formatters';
import {
  fromMinorUnits,
  toMinorUnits
} from '../../../domain/finance/treasuryMath.js';
import { getAuthorizedSigners } from '../../../services/financeService';
import { Button, Modal } from '../../../shared/ui';
import type {
  QuoteBuilderLineItem,
  QuoteProfitabilitySummary
} from '../catalogViewModel';

interface SignerRecord {
  id: string;
  nombre?: string;
  cargo?: string;
  email?: string;
  permisoFirma?: boolean;
  firmaImagenBase64?: string;
}

export interface QuoteClientMetadata {
  codigo: string;
  fechaEmision: string;
  clienteNombre: string;
  clienteRif: string;
  atencionA: string;
  cargoAtencion: string;
  telefonoCliente: string;
  direccionFiscal: string;
  titulo: string;
  condicionPago: string;
  validezDias: string;
  garantiaGeneral: string;
  tiempoEntregaGeneral: string;
  notas: string;
}

export interface QuotePrintModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clientMeta: QuoteClientMetadata;
  items: QuoteBuilderLineItem[];
  profitability: QuoteProfitabilitySummary;
  aplicaIva: boolean;
  showPhotos: boolean;
}

function lineSubtotalUsd(item: QuoteBuilderLineItem): number {
  try {
    const unitCents = toMinorUnits(item.precioUnitarioOfertaUSD || 0);
    const qtyScaled = BigInt(Math.round((Number(item.cantidad) || 0) * 10_000));
    const totalCents = Number((BigInt(unitCents) * qtyScaled + 5_000n) / 10_000n);
    return fromMinorUnits(totalCents);
  } catch {
    return 0;
  }
}

export function QuotePrintModal({
  open,
  onOpenChange,
  clientMeta,
  items,
  profitability,
  aplicaIva,
  showPhotos
}: QuotePrintModalProps) {
  const [signers, setSigners] = useState<SignerRecord[]>([]);
  const [selectedSignerId, setSelectedSignerId] = useState<string>('');

  useEffect(() => {
    if (!open) return;
    let active = true;
    getAuthorizedSigners()
      .then((list) => {
        if (!active || !Array.isArray(list)) return;
        const eligible = (list as SignerRecord[]).filter(
          (u) => u.permisoFirma && u.firmaImagenBase64
        );
        setSigners(eligible);
        if (eligible.length > 0 && !selectedSignerId) {
          setSelectedSignerId(eligible[0].id);
        }
      })
      .catch(() => {
        if (active) setSigners([]);
      });
    return () => {
      active = false;
    };
  }, [open, selectedSignerId]);

  const activeSigner =
    signers.find((s) => s.id === selectedSignerId) || null;

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="xl"
      title={`Vista previa de Propuesta Comercial · ${
        clientMeta.codigo || 'BORRADOR'
      }`}
      description="Documento comercial limpio para el cliente (sin costos ni márgenes internos)"
      headerActions={
        <div className="no-print flex items-center gap-2">
          {signers.length > 0 && (
            <select
              aria-label="Seleccionar firmante autorizado"
              value={selectedSignerId}
              onChange={(e) => setSelectedSignerId(e.target.value)}
              className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
            >
              <option value="">Sin firma digital</option>
              {signers.map((s) => (
                <option key={s.id} value={s.id}>
                  Firma: {s.nombre || s.email}
                </option>
              ))}
            </select>
          )}

          <Button
            variant="primary"
            size="sm"
            leftIcon={<Printer className="h-3.5 w-3.5" />}
            onClick={() => window.print()}
          >
            Imprimir / Guardar PDF
          </Button>
        </div>
      }
    >
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-slate-900 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-3">
            <CorporateLogo maxHeight="46px" maxWidth="150px" />
            <div>
              <h2 className="text-sm font-bold tracking-tight text-slate-900">
                IGC INTEGRA, C.A.
              </h2>
              <p className="text-xs text-slate-500">
                RIF: J-507899632 · Ingeniería Clínica, Industrial y Suministro
              </p>
            </div>
          </div>

          <div className="text-right">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600 block">
              Propuesta Comercial B2B
            </span>
            <span className="text-sm font-bold text-slate-900 tabular-nums whitespace-nowrap block">
              {clientMeta.codigo || 'COT-BORRADOR'}
            </span>
            <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap block">
              Fecha: {clientMeta.fechaEmision}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 text-xs">
          <div className="space-y-1">
            <p>
              <span className="font-semibold text-slate-600">Cliente:</span>{' '}
              <strong className="text-slate-900">
                {clientMeta.clienteNombre || 'Por definir'}
              </strong>
            </p>
            {clientMeta.clienteRif && (
              <p className="tabular-nums">
                <span className="font-semibold text-slate-600">RIF:</span>{' '}
                {clientMeta.clienteRif}
              </p>
            )}
            {clientMeta.direccionFiscal && (
              <p className="text-slate-600">{clientMeta.direccionFiscal}</p>
            )}
          </div>
          <div className="space-y-1">
            {clientMeta.atencionA && (
              <p>
                <span className="font-semibold text-slate-600">Atención:</span>{' '}
                {clientMeta.atencionA}{' '}
                {clientMeta.cargoAtencion ? `(${clientMeta.cargoAtencion})` : ''}
              </p>
            )}
            {clientMeta.telefonoCliente && (
              <p className="tabular-nums">
                <span className="font-semibold text-slate-600">Teléfono:</span>{' '}
                {clientMeta.telefonoCliente}
              </p>
            )}
            <p>
              <span className="font-semibold text-slate-600">Objeto:</span>{' '}
              {clientMeta.titulo || 'Suministro de Equipos'}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                <th className="py-2.5 pl-3 pr-2">#</th>
                {showPhotos && <th className="px-2 py-2.5">Ref.</th>}
                <th className="px-2 py-2.5">Equipo / Especificación</th>
                <th className="px-2 py-2.5 text-right whitespace-nowrap">Cant.</th>
                <th className="px-2 py-2.5 text-right whitespace-nowrap">
                  Unitario USD
                </th>
                <th className="py-2.5 pl-2 pr-3 text-right whitespace-nowrap">
                  Subtotal USD
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((it, idx) => (
                <tr key={`${it.id}-${idx}`}>
                  <td className="py-2.5 pl-3 pr-2 text-slate-500 tabular-nums">
                    {idx + 1}
                  </td>
                  {showPhotos && (
                    <td className="px-2 py-2">
                      {it.fotoUrl ? (
                        <img
                          src={it.fotoUrl}
                          alt={it.nombre}
                          className="h-10 w-12 rounded border border-slate-200 object-contain bg-white"
                        />
                      ) : (
                        <div className="h-10 w-12 rounded border border-slate-100 bg-slate-50" />
                      )}
                    </td>
                  )}
                  <td className="px-2 py-2.5">
                    <div className="font-semibold text-slate-900">
                      [{it.codigo}] {it.nombre}
                    </div>
                    {it.marcaModelo && (
                      <div className="text-[11px] text-slate-600">
                        Marca / Modelo: {it.marcaModelo}
                      </div>
                    )}
                    {it.incluyeEspecificaciones && (
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {it.incluyeEspecificaciones}
                      </div>
                    )}
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      Garantía: {it.garantia || clientMeta.garantiaGeneral} · Entrega:{' '}
                      {it.tiempoEntrega || clientMeta.tiempoEntregaGeneral}
                    </div>
                  </td>
                  <td className="px-2 py-2.5 text-right font-semibold tabular-nums whitespace-nowrap">
                    {it.cantidad} {it.unidad}
                  </td>
                  <td className="px-2 py-2.5 text-right tabular-nums whitespace-nowrap">
                    {formatUSD(it.precioUnitarioOfertaUSD)}
                  </td>
                  <td className="py-2.5 pl-2 pr-3 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                    {formatUSD(lineSubtotalUsd(it))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
          <div className="sm:col-span-7 rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 text-xs space-y-1 text-slate-600">
            <p className="font-semibold text-slate-800">
              Condiciones Comerciales
            </p>
            <p>• Condición de pago: {clientMeta.condicionPago}</p>
            <p>• Validez de la oferta: {clientMeta.validezDias}</p>
            <p>• Garantía técnica: {clientMeta.garantiaGeneral}</p>
            <p>• Tiempo estimado de entrega: {clientMeta.tiempoEntregaGeneral}</p>
            {clientMeta.notas && <p>• Observaciones: {clientMeta.notas}</p>}
          </div>

          <div className="sm:col-span-5 rounded-xl border border-slate-200 bg-white p-3.5 text-xs space-y-1.5">
            <div className="flex justify-between text-slate-600 tabular-nums">
              <span>Subtotal partidas:</span>
              <span>{formatUSD(profitability.subtotalBrutoUsd)}</span>
            </div>
            {profitability.discountAppliedUsd > 0 && (
              <div className="flex justify-between text-emerald-700 tabular-nums">
                <span>Descuento comercial:</span>
                <span>-{formatUSD(profitability.discountAppliedUsd)}</span>
              </div>
            )}
            <div className="flex justify-between font-semibold text-slate-800 tabular-nums">
              <span>Base imponible neta:</span>
              <span>{formatUSD(profitability.ventaNetaSinIvaUsd)}</span>
            </div>
            {aplicaIva && (
              <div className="flex justify-between text-slate-600 tabular-nums">
                <span>IVA (16%):</span>
                <span>{formatUSD(profitability.ivaUsd)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900 tabular-nums">
              <span>Total Oferta USD:</span>
              <span>{formatUSD(profitability.totalConIvaUsd)}</span>
            </div>
          </div>
        </div>

        {activeSigner && activeSigner.firmaImagenBase64 && (
          <div className="pt-4 flex justify-end">
            <div className="text-center border-t border-slate-300 pt-2 px-6">
              <img
                src={activeSigner.firmaImagenBase64}
                alt={`Firma ${activeSigner.nombre || 'Autorizada'}`}
                className="mx-auto h-14 object-contain -mt-10 bg-white/80"
              />
              <p className="text-xs font-bold text-slate-900 mt-1">
                {activeSigner.nombre}
              </p>
              <p className="text-[11px] text-slate-500">
                {activeSigner.cargo || 'Dirección Ejecutiva'} · IGC INTEGRA, C.A.
              </p>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
