import React from 'react';
import {
  ArrowDownUp,
  Award,
  Building2,
  History,
  Mail,
  MapPin,
  Package,
  Pencil,
  Phone,
  Trash2,
  UserCheck
} from 'lucide-react';
import { formatUSD } from '../../../domain/finance/formatters';
import { Badge, Button, Drawer, EmptyState } from '../../../shared/ui';
import type {
  EnrichedKardexItem,
  EnrichedStaffRecord,
  EnrichedSupplierRecord,
  ResourceEntityKind
} from '../resourcesViewModel';

export type SelectedResourceEntity =
  | { kind: 'kardex'; data: EnrichedKardexItem }
  | { kind: 'supplier'; data: EnrichedSupplierRecord }
  | { kind: 'staff'; data: EnrichedStaffRecord };

export interface ResourceDetailDrawerProps {
  selected: SelectedResourceEntity | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  supplierLinkedItems: EnrichedKardexItem[];
  canManageKardex: boolean;
  canManageSuppliers: boolean;
  canManageHr: boolean;
  canDelete: boolean;
  onOpenKardexMovement: (item: EnrichedKardexItem) => void;
  onEditEntity: (entity: SelectedResourceEntity) => void;
  onDeleteEntity: (entity: SelectedResourceEntity) => void;
  onSelectResource: (kind: ResourceEntityKind, id: string) => void;
}

export function ResourceDetailDrawer({
  selected,
  open,
  onOpenChange,
  supplierLinkedItems,
  canManageKardex,
  canManageSuppliers,
  canManageHr,
  canDelete,
  onOpenKardexMovement,
  onEditEntity,
  onDeleteEntity,
  onSelectResource
}: ResourceDetailDrawerProps) {
  if (!selected) return null;

  if (selected.kind === 'kardex') {
    const item = selected.data;
    return (
      <Drawer
        open={open}
        onOpenChange={onOpenChange}
        size="xl"
        title={`${item.codigo} · ${item.nombre}`}
        description={`${item.categoria} · ${item.ubicacionAlmacen}`}
      >
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant={item.stockBadgeVariant}>{item.stockStatusLabel}</Badge>
              <Badge variant="neutral">{item.tipoRecursoLabel}</Badge>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {canManageKardex && (
                <>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => onOpenKardexMovement(item)}
                  >
                    <ArrowDownUp className="h-3.5 w-3.5" />
                    Registrar movimiento
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => onEditEntity(selected)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Editar
                  </Button>
                </>
              )}
              {canDelete && (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => onDeleteEntity(selected)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Eliminar
                </Button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
              <p className="text-[11px] font-medium text-slate-500">Existencia actual</p>
              <p className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums whitespace-nowrap">
                {item.stockActual} {item.unidad}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
              <p className="text-[11px] font-medium text-slate-500">Punto de reorden</p>
              <p className="mt-0.5 text-sm font-semibold text-slate-800 tabular-nums whitespace-nowrap">
                {item.stockMinimo} {item.unidad}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
              <p className="text-[11px] font-medium text-slate-500">Costo unitario</p>
              <p className="mt-0.5 text-sm font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                {formatUSD(item.costoUnitarioUsd)}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
              <p className="text-[11px] font-medium text-slate-500">Valorización total</p>
              <p className="mt-0.5 text-sm font-bold text-indigo-700 tabular-nums whitespace-nowrap">
                {formatUSD(item.valorizacionUsd)}
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 p-3.5 text-xs space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Proveedor habitual:</span>
              {item.proveedorId ? (
                <button
                  type="button"
                  onClick={() => onSelectResource('supplier', item.proveedorId)}
                  className="font-semibold text-indigo-600 hover:text-indigo-800 truncate"
                >
                  {item.proveedorNombre} {item.proveedorRif ? `(${item.proveedorRif})` : ''}
                </button>
              ) : (
                <span className="font-medium text-slate-800">{item.proveedorNombre}</span>
              )}
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Ubicación física:</span>
              <span className="font-medium text-slate-800">{item.ubicacionAlmacen}</span>
            </div>
            {item.notas && (
              <div className="pt-1.5 border-t border-slate-100 text-slate-600">
                {item.notas}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <h4 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
              <History className="h-3.5 w-3.5 text-slate-500" />
              Historial de Movimientos y Consumos OT ({item.movimientos.length})
            </h4>

            {item.movimientos.length === 0 ? (
              <EmptyState
                icon={<Package className="h-5 w-5" />}
                title="Sin movimientos históricos registrados"
                description="Las entradas, salidas manuales y consumos de Órdenes de Trabajo aparecerán aquí."
                className="py-6"
              />
            ) : (
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                {item.movimientos.map((mov) => (
                  <div
                    key={mov.id}
                    className="flex items-start justify-between gap-3 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <Badge
                          variant={
                            mov.tipo === 'ENTRADA'
                              ? 'success'
                              : mov.tipo === 'AJUSTE'
                                ? 'sky'
                                : 'warning'
                          }
                        >
                          {mov.tipo}
                        </Badge>
                        <span className="font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                          {mov.cantidad} {item.unidad}
                        </span>
                        {mov.referenciaOt && (
                          <Badge variant="indigo" className="tabular-nums">
                            {mov.referenciaOt}
                          </Badge>
                        )}
                      </div>
                      <p className="text-slate-700">{mov.motivo}</p>
                      <p className="text-[11px] text-slate-500">Por: {mov.responsable}</p>
                    </div>

                    <div className="text-right shrink-0 space-y-0.5">
                      <p className="font-medium text-slate-700 tabular-nums whitespace-nowrap">
                        {mov.fecha || 'S/F'}
                      </p>
                      <p className="text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                        {formatUSD(mov.costoTotalUsd)}
                      </p>
                      {mov.stockResultante !== null && (
                        <p className="text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
                          Saldo: {mov.stockResultante}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </Drawer>
    );
  }

  if (selected.kind === 'supplier') {
    const sup = selected.data;
    return (
      <Drawer
        open={open}
        onOpenChange={onOpenChange}
        size="xl"
        title={`${sup.codigo} · ${sup.razonSocial}`}
        description={`RIF: ${sup.rif} · ${sup.especialidad}`}
      >
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div className="flex items-center gap-1.5">
              <Badge variant={sup.isActive ? 'success' : 'neutral'}>
                {sup.isActive ? 'Activo' : 'Inactivo'}
              </Badge>
              <Badge variant="indigo">{sup.calificacion}</Badge>
            </div>
            <div className="flex items-center gap-1.5">
              {canManageSuppliers && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onEditEntity(selected)}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Editar
                </Button>
              )}
              {canDelete && (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => onDeleteEntity(selected)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Eliminar
                </Button>
              )}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 p-4 space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <p className="text-[11px] font-medium text-slate-500">Persona de contacto</p>
                <p className="mt-0.5 font-semibold text-slate-900">
                  {sup.atencionContacto || 'Gerencia Comercial'}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-500">Condición comercial</p>
                <p className="mt-0.5 font-semibold text-slate-900">{sup.condicionPago}</p>
              </div>
              <div className="flex items-center gap-2 text-slate-700">
                <Phone className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span className="tabular-nums">{sup.telefono || 'No registrado'}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700">
                <Mail className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span className="truncate">{sup.email || 'No registrado'}</span>
              </div>
            </div>

            {sup.direccionFiscal && (
              <div className="pt-2 border-t border-slate-100 flex items-start gap-2 text-slate-700">
                <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
                <span>{sup.direccionFiscal}</span>
              </div>
            )}

            {sup.datosBancarios && (
              <div className="pt-2 border-t border-slate-100">
                <p className="text-[11px] font-medium text-slate-500">
                  Instrucciones de pago / Datos bancarios
                </p>
                <p className="mt-0.5 text-slate-800 whitespace-pre-line">{sup.datosBancarios}</p>
              </div>
            )}

            {sup.notas && (
              <div className="pt-2 border-t border-slate-100 text-slate-600">{sup.notas}</div>
            )}
          </div>

          <div className="space-y-2">
            <h4 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
              <Building2 className="h-3.5 w-3.5 text-slate-500" />
              SKUs Suministrados en Kardex ({supplierLinkedItems.length})
            </h4>

            {supplierLinkedItems.length === 0 ? (
              <EmptyState
                icon={<Package className="h-5 w-5" />}
                title="Sin ítems asociados en Kardex"
                description="Al vincular este proveedor en un repuesto de Kardex aparecerá listado aquí."
                className="py-5"
              />
            ) : (
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                {supplierLinkedItems.map((it) => (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => onSelectResource('kardex', it.id)}
                    className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left text-xs hover:bg-slate-50 transition-colors"
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-semibold text-indigo-700 tabular-nums">
                        {it.codigo}
                      </span>
                      <p className="text-slate-900 font-medium truncate">{it.nombre}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {it.stockActual} {it.unidad}
                      </p>
                      <p className="text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                        {formatUSD(it.costoUnitarioUsd)} c/u
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </Drawer>
    );
  }

  const member = selected.data;
  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      size="xl"
      title={member.nombre}
      description={`${member.cargo} · ${member.especialidad}`}
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant={member.isActive ? 'success' : 'neutral'}>
              {member.estadoLabel}
            </Badge>
            <Badge variant={member.certBadgeVariant}>{member.certStatusLabel}</Badge>
          </div>
          <div className="flex items-center gap-1.5">
            {canManageHr && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onEditEntity(selected)}
              >
                <Pencil className="h-3.5 w-3.5" />
                Editar
              </Button>
            )}
            {canDelete && (
              <Button
                variant="danger"
                size="sm"
                onClick={() => onDeleteEntity(selected)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Eliminar
              </Button>
            )}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 p-4 space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <p className="text-[11px] font-medium text-slate-500">Sede asignada</p>
              <p className="mt-0.5 font-semibold text-slate-900 flex items-center gap-1.5">
                <UserCheck className="h-3.5 w-3.5 text-indigo-600" />
                {member.sedeNombre}
              </p>
            </div>
            {canManageHr && member.cedula && (
              <div>
                <p className="text-[11px] font-medium text-slate-500">Documento de identidad</p>
                <p className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                  {member.cedula}
                </p>
              </div>
            )}
            {member.fechaIngreso && (
              <div>
                <p className="text-[11px] font-medium text-slate-500">Fecha de ingreso</p>
                <p className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                  {member.fechaIngreso}
                </p>
              </div>
            )}
            <div className="flex items-center gap-2 text-slate-700">
              <Phone className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              <span className="tabular-nums">{member.telefono || 'No registrado'}</span>
            </div>
            <div className="flex items-center gap-2 text-slate-700">
              <Mail className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              <span className="truncate">{member.email || 'No registrado'}</span>
            </div>
          </div>

          {canManageHr && member.direccion && (
            <div className="pt-2 border-t border-slate-100 flex items-start gap-2 text-slate-700">
              <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
              <span>{member.direccion}</span>
            </div>
          )}
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5 text-xs space-y-1.5">
          <p className="font-semibold text-slate-900 flex items-center gap-1.5">
            <Award className="h-3.5 w-3.5 text-indigo-600" />
            Certificaciones y Habilitaciones Técnicas
          </p>
          <p className="text-slate-700">
            {member.certificaciones || 'Sin certificaciones específicas registradas.'}
          </p>
          {member.fechaVencimientoCertificacion && (
            <p className="text-[11px] text-slate-500 tabular-nums">
              Vencimiento registrado: <strong>{member.fechaVencimientoCertificacion}</strong>
            </p>
          )}
        </div>

        {canManageHr && (
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-slate-200 p-3">
              <p className="text-[11px] font-medium text-slate-500">Costo Hora-Hombre Interno</p>
              <p className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums whitespace-nowrap">
                {formatUSD(member.costoHoraUsd)} / h
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 p-3">
              <p className="text-[11px] font-medium text-slate-500">Tarifa Hora-Hombre B2B</p>
              <p className="mt-0.5 text-sm font-bold text-indigo-700 tabular-nums whitespace-nowrap">
                {formatUSD(member.tarifaVentaHoraUsd)} / h
              </p>
            </div>
          </div>
        )}

        {member.notas && (
          <div className="rounded-lg border border-slate-200 p-3.5 text-xs text-slate-600">
            {member.notas}
          </div>
        )}
      </div>
    </Drawer>
  );
}
