import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  FileSpreadsheet,
  Package,
  Plus,
  RefreshCw,
  Users,
  Wallet
} from 'lucide-react';
import { toast } from 'sonner';
import { formatUSD } from '../../domain/finance/formatters';
import { hoyCaracasISO } from '../../domain/finance/treasuryMath.js';
import { useUrlState } from '../../shared/hooks/useUrlState';
import { exportSheetsToExcel } from '../../shared/lib/exportExcel';
import {
  Badge,
  Button,
  KpiCard,
  PageHeader,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger
} from '../../shared/ui';
import { DeleteResourceModal } from './components/DeleteResourceModal';
import { KardexItemFormModal } from './components/KardexItemFormModal';
import { KardexMovementModal } from './components/KardexMovementModal';
import { KardexTable } from './components/KardexTable';
import {
  ResourceDetailDrawer,
  type SelectedResourceEntity
} from './components/ResourceDetailDrawer';
import { StaffFormModal } from './components/StaffFormModal';
import { StaffTable } from './components/StaffTable';
import { SupplierFormModal } from './components/SupplierFormModal';
import { SuppliersTable } from './components/SuppliersTable';
import {
  applyKardexMovementRecord,
  deleteKardexItemRecord,
  deleteStaffRecord,
  deleteSupplierRecord,
  fetchResourcesWorkspaceBundle,
  saveKardexItemRecord,
  saveStaffRecord,
  saveSupplierRecord,
  type ApplyKardexMovementInput,
  type SaveKardexItemInput,
  type SaveStaffInput,
  type SaveSupplierInput
} from './resourcesRepository';
import {
  buildResourcesExportSheets,
  canUserDeleteResource,
  canUserManageHr,
  canUserManageKardex,
  canUserManageSuppliers,
  computeResourcesKpis,
  DEFAULT_KARDEX_CATEGORIES,
  DEFAULT_SUPPLIER_SPECIALTIES,
  enrichKardexItems,
  enrichStaffRecords,
  enrichSuppliers,
  filterKardexItems,
  filterStaffRecords,
  filterSuppliers,
  type EnrichedKardexItem,
  type EnrichedStaffRecord,
  type EnrichedSupplierRecord,
  type KardexFilterCriteria,
  type ResourceEntityKind,
  type ResourcesTabKey,
  type ResourcesUserSessionLike,
  type StaffFilterCriteria,
  type SupplierFilterCriteria
} from './resourcesViewModel';

export interface ResourcesWorkspaceProps {
  sedeActivaId?: string | null;
  sedeActivaNombre?: string | null;
  selectedZoneId?: string | null;
  sedeActiva?: string | { id?: string; nombre?: string } | null;
  sedesGlobales?: Array<Record<string, unknown>>;
  usuarioActivo?: ResourcesUserSessionLike | null;
  esCEO?: boolean;
}

const EMPTY_RESOURCES_ZONES: Array<Record<string, unknown>> = [];

function sanitizeResourcesTab(raw: string | null): ResourcesTabKey {
  if (raw === 'proveedores' || raw === 'rrhh' || raw === 'kardex') return raw;
  return 'kardex';
}

export function ResourcesWorkspace({
  sedesGlobales = EMPTY_RESOURCES_ZONES,
  usuarioActivo = null,
  esCEO = false
}: ResourcesWorkspaceProps) {
  const sedesGlobalesRef = useRef(sedesGlobales);
  sedesGlobalesRef.current = sedesGlobales;
  const [activeTab, setActiveTab] = useUrlState<ResourcesTabKey>('rtab', 'kardex', {
    sanitize: sanitizeResourcesTab
  });
  const [selectedRItemToken, setSelectedRItemToken] = useUrlState<string>('ritem', '');

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [kardexRaw, setKardexRaw] = useState<Array<Record<string, unknown>>>([]);
  const [suppliersRaw, setSuppliersRaw] = useState<Array<Record<string, unknown>>>([]);
  const [staffRaw, setStaffRaw] = useState<Array<Record<string, unknown>>>([]);
  const [zonesRaw, setZonesRaw] = useState<Array<Record<string, unknown>>>(sedesGlobales);
  const [workOrdersRaw, setWorkOrdersRaw] = useState<Array<Record<string, unknown>>>([]);
  const [localMovementLogs, setLocalMovementLogs] = useState<Array<Record<string, unknown>>>([]);
  const [kardexCategories, setKardexCategories] = useState<string[]>([
    ...DEFAULT_KARDEX_CATEGORIES
  ]);
  const [supplierSpecialties, setSupplierSpecialties] = useState<string[]>([
    ...DEFAULT_SUPPLIER_SPECIALTIES
  ]);

  const [kardexFilters, setKardexFilters] = useState<KardexFilterCriteria>({
    search: '',
    category: 'ALL',
    stockStatus: 'ALL',
    lowOrOutOnly: false
  });
  const [supplierFilters, setSupplierFilters] = useState<SupplierFilterCriteria>({
    search: '',
    category: 'ALL',
    onlyActive: false
  });
  const [staffFilters, setStaffFilters] = useState<StaffFilterCriteria>({
    search: '',
    status: 'ALL',
    specialty: 'ALL'
  });

  // Estados de modales
  const [kardexFormOpen, setKardexFormOpen] = useState(false);
  const [editingKardex, setEditingKardex] = useState<EnrichedKardexItem | null>(null);
  const [savingKardex, setSavingKardex] = useState(false);

  const [movementTarget, setMovementTarget] = useState<EnrichedKardexItem | null>(null);
  const [savingMovement, setSavingMovement] = useState(false);

  const [supplierFormOpen, setSupplierFormOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<EnrichedSupplierRecord | null>(null);
  const [savingSupplier, setSavingSupplier] = useState(false);

  const [staffFormOpen, setStaffFormOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<EnrichedStaffRecord | null>(null);
  const [savingStaff, setSavingStaff] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<SelectedResourceEntity | null>(null);
  const [deletingResource, setDeletingResource] = useState(false);

  const canManageKardex = useMemo(
    () => canUserManageKardex(usuarioActivo, esCEO),
    [esCEO, usuarioActivo]
  );
  const canManageSuppliers = useMemo(
    () => canUserManageSuppliers(usuarioActivo, esCEO),
    [esCEO, usuarioActivo]
  );
  const canManageHr = useMemo(
    () => canUserManageHr(usuarioActivo, esCEO),
    [esCEO, usuarioActivo]
  );
  const canDelete = useMemo(
    () => canUserDeleteResource(usuarioActivo, esCEO),
    [esCEO, usuarioActivo]
  );

  const canWriteActiveTab =
    activeTab === 'kardex'
      ? canManageKardex
      : activeTab === 'proveedores'
        ? canManageSuppliers
        : canManageHr;

  const loadAllResources = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      try {
        const bundle = await fetchResourcesWorkspaceBundle(sedesGlobalesRef.current);
        setKardexRaw(bundle.kardexRaw);
        setSuppliersRaw(bundle.suppliersRaw);
        setStaffRaw(bundle.staffRaw);
        setZonesRaw(bundle.zonesRaw);
        setWorkOrdersRaw(bundle.workOrdersRaw);
        setLocalMovementLogs(bundle.localMovementLogs);
        setKardexCategories(bundle.kardexCategories);
        setSupplierSpecialties(bundle.supplierSpecialties);

        if (isManualRefresh) {
          toast.success('Inventario Kardex, proveedores y RRHH actualizados.');
        }
      } catch (err: unknown) {
        const msg =
          err instanceof Error ? err.message : 'No fue posible cargar los recursos operativos.';
        toast.error(msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadAllResources(false);
  }, [loadAllResources]);

  const enrichedKardex = useMemo(
    () => enrichKardexItems(kardexRaw, suppliersRaw, localMovementLogs, workOrdersRaw),
    [kardexRaw, localMovementLogs, suppliersRaw, workOrdersRaw]
  );

  const enrichedSuppliers = useMemo(
    () => enrichSuppliers(suppliersRaw, enrichedKardex),
    [enrichedKardex, suppliersRaw]
  );

  const enrichedStaff = useMemo(
    () => enrichStaffRecords(staffRaw, zonesRaw, hoyCaracasISO()),
    [staffRaw, zonesRaw]
  );

  const visibleKardex = useMemo(
    () => filterKardexItems(enrichedKardex, kardexFilters),
    [enrichedKardex, kardexFilters]
  );

  const visibleSuppliers = useMemo(
    () => filterSuppliers(enrichedSuppliers, supplierFilters),
    [enrichedSuppliers, supplierFilters]
  );

  const visibleStaff = useMemo(
    () => filterStaffRecords(enrichedStaff, staffFilters),
    [enrichedStaff, staffFilters]
  );

  const kpis = useMemo(
    () => computeResourcesKpis(enrichedKardex, enrichedSuppliers, enrichedStaff),
    [enrichedKardex, enrichedStaff, enrichedSuppliers]
  );

  const openResourceDetail = useCallback(
    (kind: ResourceEntityKind, id: string) => {
      setSelectedRItemToken(`${kind}:${id}`);
    },
    [setSelectedRItemToken]
  );

  const selectedEntity = useMemo<SelectedResourceEntity | null>(() => {
    const token = selectedRItemToken.trim();
    if (!token) return null;

    if (token.includes(':')) {
      const [prefix, rawId] = token.split(':');
      if (prefix === 'kardex') {
        const found = enrichedKardex.find((it) => it.id === rawId);
        return found ? { kind: 'kardex', data: found } : null;
      }
      if (prefix === 'supplier') {
        const found = enrichedSuppliers.find((s) => s.id === rawId);
        return found ? { kind: 'supplier', data: found } : null;
      }
      if (prefix === 'staff') {
        const found = enrichedStaff.find((m) => m.id === rawId);
        return found ? { kind: 'staff', data: found } : null;
      }
    }

    const asKardex = enrichedKardex.find((it) => it.id === token);
    if (asKardex) return { kind: 'kardex', data: asKardex };
    const asSupplier = enrichedSuppliers.find((s) => s.id === token);
    if (asSupplier) return { kind: 'supplier', data: asSupplier };
    const asStaff = enrichedStaff.find((m) => m.id === token);
    if (asStaff) return { kind: 'staff', data: asStaff };

    return null;
  }, [enrichedKardex, enrichedStaff, enrichedSuppliers, selectedRItemToken]);

  const supplierLinkedItems = useMemo(() => {
    if (!selectedEntity || selectedEntity.kind !== 'supplier') return [];
    return enrichedKardex.filter((it) => it.proveedorId === selectedEntity.data.id);
  }, [enrichedKardex, selectedEntity]);

  const handlePrimaryCreateClick = () => {
    if (activeTab === 'kardex' && canManageKardex) {
      setEditingKardex(null);
      setKardexFormOpen(true);
    } else if (activeTab === 'proveedores' && canManageSuppliers) {
      setEditingSupplier(null);
      setSupplierFormOpen(true);
    } else if (activeTab === 'rrhh' && canManageHr) {
      setEditingStaff(null);
      setStaffFormOpen(true);
    }
  };

  const handleJumpToStockAlerts = () => {
    setActiveTab('kardex');
    setKardexFilters((prev) => ({
      ...prev,
      stockStatus: 'ALL',
      lowOrOutOnly: !prev.lowOrOutOnly
    }));
  };

  const handleSaveKardexItem = async (
    input: SaveKardexItemInput,
    existingRawDoc?: Record<string, unknown> | null
  ) => {
    setSavingKardex(true);
    try {
      const saved = await saveKardexItemRecord(input, kardexRaw, existingRawDoc);
      setKardexRaw((prev) => [
        saved,
        ...prev.filter((it) => String(it.id || '') !== String(saved.id || ''))
      ]);
      setKardexFormOpen(false);
      setEditingKardex(null);
      toast.success(
        existingRawDoc
          ? `SKU ${String(saved.codigo)} actualizado.`
          : `SKU ${String(saved.codigo)} registrado en Kardex.`
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Error al guardar ítem en Kardex.');
    } finally {
      setSavingKardex(false);
    }
  };

  const handleConfirmMovement = async (
    item: EnrichedKardexItem,
    input: ApplyKardexMovementInput
  ) => {
    setSavingMovement(true);
    try {
      const updated = await applyKardexMovementRecord(item, input, kardexRaw, usuarioActivo);
      setKardexRaw((prev) =>
        prev.map((raw) => (String(raw.id || '') === item.id ? updated : raw))
      );
      setMovementTarget(null);
      toast.success(
        `${input.tipo} aplicada en ${item.codigo}. Nuevo stock: ${String(updated.stockActual)} ${
          item.unidad
        }.`
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Error al registrar movimiento.');
    } finally {
      setSavingMovement(false);
    }
  };

  const handleSaveSupplier = async (
    input: SaveSupplierInput,
    existingRawDoc?: Record<string, unknown> | null
  ) => {
    setSavingSupplier(true);
    try {
      const saved = await saveSupplierRecord(input, suppliersRaw, existingRawDoc);
      setSuppliersRaw((prev) => [
        saved,
        ...prev.filter((s) => String(s.id || '') !== String(saved.id || ''))
      ]);
      setSupplierFormOpen(false);
      setEditingSupplier(null);
      toast.success(
        existingRawDoc
          ? `Proveedor ${String(saved.razonSocial)} actualizado.`
          : `Proveedor ${String(saved.razonSocial)} registrado.`
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Error al guardar proveedor.');
    } finally {
      setSavingSupplier(false);
    }
  };

  const handleSaveStaff = async (
    input: SaveStaffInput,
    existingRawDoc?: Record<string, unknown> | null
  ) => {
    setSavingStaff(true);
    try {
      const saved = await saveStaffRecord(input, staffRaw, existingRawDoc);
      setStaffRaw((prev) => [
        saved,
        ...prev.filter((m) => String(m.id || '') !== String(saved.id || ''))
      ]);
      setStaffFormOpen(false);
      setEditingStaff(null);
      toast.success(
        existingRawDoc
          ? `Ficha de ${String(saved.nombre)} actualizada.`
          : `Colaborador ${String(saved.nombre)} registrado.`
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Error al guardar colaborador.');
    } finally {
      setSavingStaff(false);
    }
  };

  const handleConfirmDelete = async (
    target: SelectedResourceEntity,
    motivo: string
  ) => {
    setDeletingResource(true);
    try {
      if (target.kind === 'kardex') {
        await deleteKardexItemRecord(target.data, motivo, kardexRaw, usuarioActivo);
        setKardexRaw((prev) => prev.filter((x) => String(x.id || '') !== target.data.id));
        toast.success(`SKU ${target.data.codigo} eliminado y auditado.`);
      } else if (target.kind === 'supplier') {
        await deleteSupplierRecord(target.data, motivo, suppliersRaw, usuarioActivo);
        setSuppliersRaw((prev) => prev.filter((x) => String(x.id || '') !== target.data.id));
        toast.success(`Proveedor ${target.data.razonSocial} eliminado y auditado.`);
      } else {
        await deleteStaffRecord(target.data, motivo, staffRaw, usuarioActivo);
        setStaffRaw((prev) => prev.filter((x) => String(x.id || '') !== target.data.id));
        toast.success(`Colaborador ${target.data.nombre} eliminado y auditado.`);
      }

      setSelectedRItemToken('');
      setDeleteTarget(null);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'No fue posible eliminar el registro.');
    } finally {
      setDeletingResource(false);
    }
  };

  const handleExportExcel = async () => {
    if (
      enrichedKardex.length === 0 &&
      enrichedSuppliers.length === 0 &&
      enrichedStaff.length === 0
    ) {
      toast.warning('No hay registros disponibles para exportar.');
      return;
    }
    setExporting(true);
    try {
      const sheets = buildResourcesExportSheets(
        visibleKardex,
        visibleSuppliers,
        visibleStaff,
        { includeSensitiveHr: canManageHr }
      );
      await exportSheetsToExcel(`IGC_Recursos_Kardex_Proveedores_${hoyCaracasISO()}`, sheets);
      toast.success('Libro Excel de 3 hojas (Kardex, Proveedores y RRHH) descargado.');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Error al exportar a Excel.');
    } finally {
      setExporting(false);
    }
  };

  const primaryButtonLabel =
    activeTab === 'kardex'
      ? 'Nuevo repuesto'
      : activeTab === 'proveedores'
        ? 'Nuevo proveedor'
        : 'Nuevo colaborador';

  return (
    <div className="space-y-5">
      <PageHeader
        title="Proveedores, Kardex y RRHH"
        subtitle={`${kpis.totalSkus} ítems en inventario · ${kpis.activeSuppliersCount} proveedores · ${kpis.activeStaffCount} colaboradores`}
        badge={!canWriteActiveTab ? <Badge variant="neutral">Solo lectura</Badge> : undefined}
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              loading={refreshing}
              onClick={() => void loadAllResources(true)}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Actualizar
            </Button>

            <Button
              variant="secondary"
              size="sm"
              loading={exporting}
              onClick={() => void handleExportExcel()}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Exportar Excel
            </Button>

            {canWriteActiveTab && (
              <Button variant="primary" size="sm" onClick={handlePrimaryCreateClick}>
                <Plus className="h-4 w-4" />
                {primaryButtonLabel}
              </Button>
            )}
          </>
        }
      />

      {loading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
          </div>
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-80 w-full rounded-xl" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <KpiCard
              label="Valorización Kardex"
              value={formatUSD(kpis.inventoryValueUsd)}
              subtext={`${kpis.totalSkus} SKUs registrados en almacén`}
              icon={<Wallet className="h-4 w-4" />}
            />

            <div
              role="button"
              tabIndex={0}
              onClick={handleJumpToStockAlerts}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleJumpToStockAlerts();
                }
              }}
              className="rounded-xl text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 transition-transform active:scale-[0.99]"
            >
              <KpiCard
                label="Alertas de Stock"
                value={String(kpis.lowOrOutStockCount)}
                subtext={`${kpis.outOfStockCount} en cero · Clic para filtrar reposición`}
                icon={<AlertTriangle className="h-4 w-4" />}
                delta={
                  kpis.lowOrOutStockCount > 0
                    ? {
                        label: kardexFilters.lowOrOutOnly ? 'Filtrando' : 'Reponer',
                        tone: 'negative'
                      }
                    : { label: 'Saludable', tone: 'positive' }
                }
              />
            </div>

            <KpiCard
              label="Proveedores Activos"
              value={String(kpis.activeSuppliersCount)}
              subtext={`De ${kpis.totalSuppliersCount} aliados registrados`}
              icon={<Building2 className="h-4 w-4" />}
            />

            <KpiCard
              label="Personal Activo"
              value={String(kpis.activeStaffCount)}
              subtext={
                kpis.expiringCertsCount > 0
                  ? `${kpis.expiringCertsCount} cert. por renovar · ${kpis.totalStaffCount} total`
                  : `De ${kpis.totalStaffCount} colaboradores registrados`
              }
              icon={<Users className="h-4 w-4" />}
            />
          </div>

          <Tabs
            value={activeTab}
            onValueChange={(val) => setActiveTab(sanitizeResourcesTab(val))}
          >
            <TabsList>
              <TabsTrigger
                value="kardex"
                count={kpis.totalSkus}
                icon={<Package className="h-3.5 w-3.5" />}
              >
                Almacén y Kardex
              </TabsTrigger>
              <TabsTrigger
                value="proveedores"
                count={kpis.totalSuppliersCount}
                icon={<Building2 className="h-3.5 w-3.5" />}
              >
                Proveedores Homologados
              </TabsTrigger>
              <TabsTrigger
                value="rrhh"
                count={kpis.totalStaffCount}
                icon={<Users className="h-3.5 w-3.5" />}
              >
                Talento Humano y HH
              </TabsTrigger>
            </TabsList>

            <TabsContent value="kardex">
              <KardexTable
                items={visibleKardex}
                totalCount={enrichedKardex.length}
                categories={kardexCategories}
                filters={kardexFilters}
                onFiltersChange={setKardexFilters}
                canManageKardex={canManageKardex}
                onOpenDetail={(item) => openResourceDetail('kardex', item.id)}
                onOpenMovement={(item) => setMovementTarget(item)}
                onOpenEdit={(item) => {
                  setEditingKardex(item);
                  setKardexFormOpen(true);
                }}
                onOpenNewItem={() => {
                  setEditingKardex(null);
                  setKardexFormOpen(true);
                }}
              />
            </TabsContent>

            <TabsContent value="proveedores">
              <SuppliersTable
                suppliers={visibleSuppliers}
                totalCount={enrichedSuppliers.length}
                specialties={supplierSpecialties}
                filters={supplierFilters}
                onFiltersChange={setSupplierFilters}
                canManageSuppliers={canManageSuppliers}
                onOpenDetail={(sup) => openResourceDetail('supplier', sup.id)}
                onOpenEdit={(sup) => {
                  setEditingSupplier(sup);
                  setSupplierFormOpen(true);
                }}
                onOpenNewSupplier={() => {
                  setEditingSupplier(null);
                  setSupplierFormOpen(true);
                }}
              />
            </TabsContent>

            <TabsContent value="rrhh">
              <StaffTable
                staff={visibleStaff}
                totalCount={enrichedStaff.length}
                specialties={supplierSpecialties}
                filters={staffFilters}
                onFiltersChange={setStaffFilters}
                canManageHr={canManageHr}
                onOpenDetail={(member) => openResourceDetail('staff', member.id)}
                onOpenEdit={(member) => {
                  setEditingStaff(member);
                  setStaffFormOpen(true);
                }}
                onOpenNewStaff={() => {
                  setEditingStaff(null);
                  setStaffFormOpen(true);
                }}
              />
            </TabsContent>
          </Tabs>
        </>
      )}

      <ResourceDetailDrawer
        selected={selectedEntity}
        open={Boolean(selectedEntity)}
        onOpenChange={(open) => {
          if (!open) setSelectedRItemToken('');
        }}
        supplierLinkedItems={supplierLinkedItems}
        canManageKardex={canManageKardex}
        canManageSuppliers={canManageSuppliers}
        canManageHr={canManageHr}
        canDelete={canDelete}
        onOpenKardexMovement={(item) => setMovementTarget(item)}
        onEditEntity={(entity) => {
          if (entity.kind === 'kardex') {
            setEditingKardex(entity.data);
            setKardexFormOpen(true);
          } else if (entity.kind === 'supplier') {
            setEditingSupplier(entity.data);
            setSupplierFormOpen(true);
          } else {
            setEditingStaff(entity.data);
            setStaffFormOpen(true);
          }
        }}
        onDeleteEntity={(entity) => setDeleteTarget(entity)}
        onSelectResource={openResourceDetail}
      />

      {canManageKardex && (
        <>
          <KardexItemFormModal
            open={kardexFormOpen}
            onOpenChange={(open) => {
              setKardexFormOpen(open);
              if (!open) setEditingKardex(null);
            }}
            editingItem={editingKardex}
            allItems={enrichedKardex}
            suppliers={enrichedSuppliers}
            categories={kardexCategories}
            saving={savingKardex}
            onSubmit={handleSaveKardexItem}
          />

          <KardexMovementModal
            item={movementTarget}
            open={Boolean(movementTarget)}
            onOpenChange={(open) => {
              if (!open) setMovementTarget(null);
            }}
            saving={savingMovement}
            onConfirm={handleConfirmMovement}
          />
        </>
      )}

      {canManageSuppliers && (
        <SupplierFormModal
          open={supplierFormOpen}
          onOpenChange={(open) => {
            setSupplierFormOpen(open);
            if (!open) setEditingSupplier(null);
          }}
          editingSupplier={editingSupplier}
          allSuppliers={enrichedSuppliers}
          specialties={supplierSpecialties}
          saving={savingSupplier}
          onSubmit={handleSaveSupplier}
        />
      )}

      {canManageHr && (
        <StaffFormModal
          open={staffFormOpen}
          onOpenChange={(open) => {
            setStaffFormOpen(open);
            if (!open) setEditingStaff(null);
          }}
          editingStaff={editingStaff}
          zones={zonesRaw}
          specialties={supplierSpecialties}
          saving={savingStaff}
          onSubmit={handleSaveStaff}
        />
      )}

      {canDelete && (
        <DeleteResourceModal
          target={deleteTarget}
          open={Boolean(deleteTarget)}
          onOpenChange={(open) => {
            if (!open) setDeleteTarget(null);
          }}
          deleting={deletingResource}
          onConfirmDelete={handleConfirmDelete}
        />
      )}
    </div>
  );
}

export default ResourcesWorkspace;
