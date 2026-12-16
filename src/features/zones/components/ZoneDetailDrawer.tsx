import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Building2,
  Cpu,
  FileText,
  Flame,
  Gauge,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  Wind,
  Zap
} from 'lucide-react';
import { toast } from 'sonner';
import {
  FACILITY_TYPES,
  NFPA99_RISK_CATEGORIES,
  type CmmsAreaRecord
} from '../../../domain/cmms/cmmsCore';
import {
  Badge,
  Button,
  Card,
  Drawer,
  EmptyState,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger
} from '../../../shared/ui';
import type { EnrichedZoneRecord } from '../zonesViewModel';

export interface ZoneDetailDrawerProps {
  zone: EnrichedZoneRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canManageZones: boolean;
  onEditZone: (zone: EnrichedZoneRecord) => void;
  onDeleteZone: (zone: EnrichedZoneRecord) => void;
  onAddArea: (zone: EnrichedZoneRecord) => void;
  onEditArea: (zone: EnrichedZoneRecord, area: CmmsAreaRecord) => void;
  onRemoveArea: (zone: EnrichedZoneRecord, area: CmmsAreaRecord) => Promise<void>;
}

export function ZoneDetailDrawer({
  zone,
  open,
  onOpenChange,
  canManageZones,
  onEditZone,
  onDeleteZone,
  onAddArea,
  onEditArea,
  onRemoveArea
}: ZoneDetailDrawerProps) {
  const [activeTab, setActiveTab] = useState('areas');
  const [areaSearch, setAreaSearch] = useState('');
  const [equipmentSearch, setEquipmentSearch] = useState('');
  const [confirmRemoveAreaId, setConfirmRemoveAreaId] = useState<string | null>(null);
  const [removingAreaId, setRemovingAreaId] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setActiveTab('areas');
      setAreaSearch('');
      setEquipmentSearch('');
      setConfirmRemoveAreaId(null);
    }
  }, [open, zone?.id]);

  const filteredAreas = useMemo(() => {
    if (!zone) return [];
    const q = areaSearch.trim().toLowerCase();
    if (!q) return zone.areas;
    return zone.areas.filter(
      (a) =>
        a.nombre.toLowerCase().includes(q) ||
        a.codigo.toLowerCase().includes(q) ||
        a.pisoNivel.toLowerCase().includes(q) ||
        NFPA99_RISK_CATEGORIES[a.nfpaCategory].label.toLowerCase().includes(q)
    );
  }, [areaSearch, zone]);

  const filteredEquipment = useMemo(() => {
    if (!zone) return [];
    const q = equipmentSearch.trim().toLowerCase();
    if (!q) return zone.equipmentList;
    return zone.equipmentList.filter(
      (eq) =>
        eq.nombre.toLowerCase().includes(q) ||
        eq.codigo.toLowerCase().includes(q) ||
        eq.ubicacion.toLowerCase().includes(q) ||
        eq.estado.toLowerCase().includes(q)
    );
  }, [equipmentSearch, zone]);

  if (!zone) return null;

  const profile = FACILITY_TYPES[zone.facilityType];

  const handleConfirmRemoveArea = async (area: CmmsAreaRecord) => {
    try {
      setRemovingAreaId(area.id);
      await onRemoveArea(zone, area);
      toast.success(`Área "${area.nombre}" retirada de la sede.`);
      setConfirmRemoveAreaId(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No fue posible retirar el área.');
    } finally {
      setRemovingAreaId(null);
    }
  };

  const summaryItems = [
    { label: 'Áreas registradas', value: zone.areasCount, tone: 'text-slate-900' },
    { label: 'Áreas críticas NFPA 99', value: zone.criticalAreasCount, tone: 'text-rose-600' },
    { label: 'Equipos instalados', value: zone.equipmentCount, tone: 'text-slate-900' },
    { label: 'OTs abiertas', value: zone.openWorkOrdersCount, tone: 'text-amber-700' }
  ];

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      size="2xl"
      title={zone.nombre}
      description={[zone.codigo, zone.rifCliente || null, zone.ciudadEstado || zone.direccionFiscal || null]
        .filter(Boolean)
        .join(' · ')}
      headerActions={
        <div className="flex items-center gap-1.5 whitespace-nowrap">
          <Badge variant={profile.badgeVariant}>{profile.shortLabel}</Badge>
          {!canManageZones ? (
            <Badge variant="neutral">Solo lectura</Badge>
          ) : (
            <>
              <Button variant="secondary" size="sm" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => onAddArea(zone)}>
                Agregar área
              </Button>
              <Button variant="secondary" size="sm" leftIcon={<Pencil className="h-3.5 w-3.5" />} onClick={() => onEditZone(zone)}>
                Editar sede
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="text-red-600 hover:bg-red-50 hover:text-red-700"
                leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                onClick={() => onDeleteZone(zone)}
              >
                Eliminar
              </Button>
            </>
          )}
        </div>
      }
    >
      <div className="space-y-5">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {summaryItems.map((m) => (
            <Card key={m.label} className="p-3">
              <span className="text-[11px] font-medium text-slate-500 block">{m.label}</span>
              <span className={`mt-1 block text-lg font-bold tabular-nums whitespace-nowrap ${m.tone}`}>
                {m.value}
              </span>
            </Card>
          ))}
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList>
            <TabsTrigger value="areas">Mapa de Áreas y NFPA 99 ({zone.areasCount})</TabsTrigger>
            <TabsTrigger value="equipment">Equipos de la Sede ({zone.equipmentCount})</TabsTrigger>
            <TabsTrigger value="profile">Ficha Cliente y Contrato</TabsTrigger>
          </TabsList>

          <TabsContent value="areas" className="pt-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={areaSearch}
                  onChange={(e) => setAreaSearch(e.target.value)}
                  placeholder="Buscar área, piso o categoría NFPA 99..."
                  className="h-8 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              {canManageZones && (
                <Button variant="primary" size="sm" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => onAddArea(zone)}>
                  Nueva área
                </Button>
              )}
            </div>

            {filteredAreas.length === 0 ? (
              <EmptyState
                icon={<Building2 className="h-5 w-5" />}
                title={zone.areasCount === 0 ? 'Sin áreas técnicas configuradas' : 'Sin áreas que coincidan'}
                description="Agrega pisos, quirófanos, salas de máquinas o naves operativas con su clasificación de criticidad."
                action={
                  zone.areasCount === 0 && canManageZones ? (
                    <Button variant="primary" size="sm" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => onAddArea(zone)}>
                      Agregar primera área
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="space-y-2.5">
                {filteredAreas.map((area) => {
                  const nfpa = NFPA99_RISK_CATEGORIES[area.nfpaCategory];
                  const isConfirming = confirmRemoveAreaId === area.id;
                  return (
                    <Card key={area.id} className="p-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-semibold text-slate-900">{area.nombre}</span>
                            <span className="text-[11px] font-medium text-slate-500 tabular-nums whitespace-nowrap">
                              {area.codigo}
                            </span>
                            {area.pisoNivel && <Badge variant="neutral">{area.pisoNivel}</Badge>}
                            <Badge variant={nfpa.badgeVariant}>
                              {nfpa.isCritical && <ShieldAlert className="h-3 w-3" />}
                              {nfpa.shortLabel}
                            </Badge>
                          </div>

                          <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                            {area.criticalSystems.gasesMedicinales && (
                              <Badge variant="sky"><Flame className="h-3 w-3" />Gases Medicinales</Badge>
                            )}
                            {area.criticalSystems.hvacCritico && (
                              <Badge variant="indigo"><Wind className="h-3 w-3" />HVAC Crítico</Badge>
                            )}
                            {area.criticalSystems.energiaRespaldo && (
                              <Badge variant="warning"><Zap className="h-3 w-3" />Energía Respaldo</Badge>
                            )}
                            {area.criticalSystems.presionDiferencial === 'POSITIVA' && (
                              <Badge variant="success"><Gauge className="h-3 w-3" />Presión Positiva</Badge>
                            )}
                            {area.criticalSystems.presionDiferencial === 'NEGATIVA' && (
                              <Badge variant="danger"><Gauge className="h-3 w-3" />Presión Negativa</Badge>
                            )}
                            {area.areaM2 > 0 && (
                              <span className="text-[11px] text-slate-500 tabular-nums whitespace-nowrap">· {area.areaM2} m²</span>
                            )}
                          </div>
                          {area.observaciones && (
                            <p className="text-xs text-slate-500 leading-relaxed pt-0.5">{area.observaciones}</p>
                          )}
                        </div>

                        {canManageZones && (
                          <div className="flex items-center gap-1 shrink-0 whitespace-nowrap">
                            {isConfirming ? (
                              <>
                                <Button
                                  variant="danger"
                                  size="sm"
                                  loading={removingAreaId === area.id}
                                  onClick={() => handleConfirmRemoveArea(area)}
                                >
                                  Confirmar
                                </Button>
                                <Button variant="secondary" size="sm" onClick={() => setConfirmRemoveAreaId(null)}>
                                  No
                                </Button>
                              </>
                            ) : (
                              <>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  leftIcon={<Pencil className="h-3.5 w-3.5" />}
                                  onClick={() => onEditArea(zone, area)}
                                >
                                  Editar
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="text-red-600 hover:bg-red-50 hover:text-red-700"
                                  onClick={() => setConfirmRemoveAreaId(area.id)}
                                >
                                  Quitar
                                </Button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </TabsContent>

          <TabsContent value="equipment" className="pt-3 space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={equipmentSearch}
                onChange={(e) => setEquipmentSearch(e.target.value)}
                placeholder="Filtrar equipos por código, nombre, área o estado..."
                className="h-8 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            {filteredEquipment.length === 0 ? (
              <EmptyState
                icon={<Cpu className="h-5 w-5" />}
                title={zone.equipmentCount === 0 ? 'No hay equipos vinculados a esta sede' : 'Sin equipos para el filtro'}
                description="Los activos registrados en el Catálogo de Equipos con esta sede aparecerán aquí automáticamente."
              />
            ) : (
              <Card className="divide-y divide-slate-100 overflow-hidden">
                {filteredEquipment.map((eq) => {
                  const isDown = eq.estado.toLowerCase().includes('fuera') || eq.estado.toLowerCase().includes('falla');
                  return (
                    <div key={eq.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-slate-900 truncate">{eq.nombre}</span>
                          <span className="text-[11px] text-slate-500 tabular-nums whitespace-nowrap">{eq.codigo}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">{eq.ubicacion} · {eq.marcaModelo}</div>
                      </div>
                      <Badge variant={isDown ? 'danger' : 'success'}>
                        <Activity className="h-3 w-3" />
                        {eq.estado}
                      </Badge>
                    </div>
                  );
                })}
              </Card>
            )}
          </TabsContent>

          <TabsContent value="profile" className="pt-3 space-y-3">
            <Card className="p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                <FileText className="h-4 w-4 text-indigo-600" />
                <span>Datos fiscales, contacto y contrato operativo</span>
              </div>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 text-xs">
                <div>
                  <dt className="text-slate-500">Razón social / Cliente</dt>
                  <dd className="font-semibold text-slate-900 mt-0.5">{zone.clienteRazonSocial}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">RIF Fiscal</dt>
                  <dd className="font-semibold text-slate-900 mt-0.5 tabular-nums whitespace-nowrap">
                    {zone.rifCliente || 'No registrado'}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-slate-500 flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />Ciudad y dirección fiscal
                  </dt>
                  <dd className="text-slate-800 mt-0.5">
                    {[zone.ciudadEstado, zone.direccionFiscal].filter(Boolean).join(' — ') || 'No registrada'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Contacto principal</dt>
                  <dd className="text-slate-800 mt-0.5">
                    {[zone.atencionContacto, zone.cargoContacto].filter(Boolean).join(' · ') || 'No asignado'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 flex items-center gap-1">
                    <Phone className="h-3.5 w-3.5 text-slate-400" />Teléfono / Correo
                  </dt>
                  <dd className="text-slate-800 mt-0.5">
                    {[zone.telefonoCliente, zone.emailCliente].filter(Boolean).join(' · ') || 'No registrado'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Plan / Contrato SLA</dt>
                  <dd className="text-slate-800 mt-0.5">{zone.planAsignado || 'Estándar'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Centro de costos</dt>
                  <dd className="text-slate-800 mt-0.5 tabular-nums">{zone.centroCostos || '—'}</dd>
                </div>
                {zone.observaciones && (
                  <div className="sm:col-span-2">
                    <dt className="text-slate-500">Notas operativas</dt>
                    <dd className="text-slate-700 mt-0.5 leading-relaxed">{zone.observaciones}</dd>
                  </div>
                )}
              </dl>
            </Card>

            <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <span className="tabular-nums whitespace-nowrap">ID Firestore: {zone.id}</span>
              {zone.updatedAt && (
                <span className="tabular-nums whitespace-nowrap">
                  Última actualización: {zone.updatedAt.slice(0, 19).replace('T', ' ')}
                </span>
              )}
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </Drawer>
  );
}
