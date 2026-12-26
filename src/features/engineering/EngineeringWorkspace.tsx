import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BookOpen,
  Building2,
  FileSpreadsheet,
  FolderOpen,
  Printer,
  RotateCcw,
  Save,
  Trash2,
  Wind
} from 'lucide-react';
import { toast } from 'sonner';
import { hoyCaracasISO } from '../../domain/finance/treasuryMath.js';
import { useUrlState } from '../../shared/hooks/useUrlState';
import { exportSheetsToExcel } from '../../shared/lib/exportExcel';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger
} from '../../shared/ui';
import { EngineeringReportPrintModal } from './components/EngineeringReportPrintModal';
import { HvacCalculatorPanel } from './components/HvacCalculatorPanel';
import { MedicalGasesCalculatorPanel } from './components/MedicalGasesCalculatorPanel';
import {
  buildEngineeringExportSheets,
  calculateHvacThermalLoad,
  calculateMedicalGasNetwork,
  DEFAULT_HVAC_INPUT,
  DEFAULT_MEDICAL_GASES_INPUT,
  HVAC_ROOM_PRESETS,
  type EngineeringProjectMetadata,
  type HvacCalculationInput,
  type HvacRoomPresetId,
  type MedicalGasCalculationInput
} from './engineeringCalculators';
import {
  canUserDeleteEngineeringMemory,
  canUserSaveEngineeringMemory,
  deleteEngineeringMemoryRecord,
  fetchEngineeringWorkspaceBundle,
  resolveEngineeringActiveSedeId,
  saveEngineeringMemoryRecord,
  type EngineeringSedeOption,
  type SavedEngineeringMemoryRecord
} from './engineeringRepository';

export interface EngineeringWorkspaceProps {
  sedeActivaId?: string | null;
  sedeActivaNombre?: string | null;
  selectedZoneId?: string | null;
  sedeActiva?: string | { id?: string | null; nombre?: string | null } | null;
  sedesDisponibles?: Array<Record<string, unknown>>;
  usuarioActivo?: Record<string, unknown> | null;
  currentUser?: Record<string, unknown> | null;
  esCEO?: boolean;
}

type EngineeringTabKey = 'hvac' | 'gases' | 'memorias';

const EMPTY_RECORDS: Array<Record<string, unknown>> = [];
const EMPTY_SEDES: EngineeringSedeOption[] = [];
const EMPTY_MEMORIES: SavedEngineeringMemoryRecord[] = [];

function sanitizeEngineeringTab(raw: string | null): EngineeringTabKey {
  if (raw === 'gases' || raw === 'memorias') return raw;
  return 'hvac';
}

function buildDefaultProjectMetadata(
  authorName: string
): EngineeringProjectMetadata {
  return {
    codigoMemoria: 'MEM-ENG-001',
    sedeId: '',
    codigoCliente: 'IGC',
    clienteNombre: 'Proyecto Institucional / Sede Clínica',
    clienteRif: 'J-00000000-0',
    direccionFiscal: 'Caracas, Distrito Capital',
    atencionA: 'Gerencia de Ingeniería y Mantenimiento',
    nombreEspacioEvaluado: 'Quirófano Hospitalario Nro. 1',
    fechaCalculo: hoyCaracasISO(),
    ingenieroAutor: authorName,
    observacionesIngenieria: ''
  };
}

export function EngineeringWorkspace(props: EngineeringWorkspaceProps) {
  const activeSedeId = resolveEngineeringActiveSedeId(props);
  const activeUser = props.usuarioActivo ?? props.currentUser ?? null;
  const isCeo = Boolean(props.esCEO);
  const defaultAuthor =
    typeof activeUser?.nombre === 'string' && activeUser.nombre.trim()
      ? activeUser.nombre.trim()
      : 'Ing. Deivy Meléndez';

  const canSave = useMemo(
    () => canUserSaveEngineeringMemory(activeUser, isCeo),
    [activeUser, isCeo]
  );
  const canDelete = useMemo(
    () => canUserDeleteEngineeringMemory(activeUser, isCeo),
    [activeUser, isCeo]
  );

  const sedesFallbackRef = useRef<Array<Record<string, unknown>>>(
    props.sedesDisponibles ?? EMPTY_RECORDS
  );
  useEffect(() => {
    sedesFallbackRef.current = props.sedesDisponibles ?? EMPTY_RECORDS;
  }, [props.sedesDisponibles]);

  const [activeTab, setActiveTab] = useUrlState<EngineeringTabKey>(
    'etab',
    'hvac',
    { sanitize: sanitizeEngineeringTab }
  );

  const [sedes, setSedes] = useState<EngineeringSedeOption[]>(EMPTY_SEDES);
  const [savedMemories, setSavedMemories] =
    useState<SavedEngineeringMemoryRecord[]>(EMPTY_MEMORIES);
  const [project, setProject] = useState<EngineeringProjectMetadata>(() =>
    buildDefaultProjectMetadata(defaultAuthor)
  );
  const [hvacInput, setHvacInput] = useState<HvacCalculationInput>(
    () => ({ ...DEFAULT_HVAC_INPUT })
  );
  const [gasesInput, setGasesInput] = useState<MedicalGasCalculationInput>(
    () => ({ ...DEFAULT_MEDICAL_GASES_INPUT })
  );

  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [savingMemory, setSavingMemory] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const applySedeToProject = useCallback(
    (sedeObj: EngineeringSedeOption, nextCorrelative: number) => {
      const corr = String(Math.max(1, nextCorrelative)).padStart(3, '0');
      setProject((prev) => ({
        ...prev,
        sedeId: sedeObj.id,
        codigoCliente: sedeObj.codigo,
        codigoMemoria: `MEM-ENG-${corr}-${sedeObj.codigo}`,
        clienteNombre: sedeObj.nombre,
        clienteRif: sedeObj.rifCliente,
        direccionFiscal: sedeObj.direccionFiscal,
        atencionA: sedeObj.atencionContacto
      }));
    },
    []
  );

  useEffect(() => {
    let mounted = true;
    fetchEngineeringWorkspaceBundle(sedesFallbackRef.current)
      .then((bundle) => {
        if (!mounted) return;
        setSedes(bundle.sedes);
        setSavedMemories(bundle.savedMemories);
        if (bundle.sedes.length > 0) {
          const matched =
            activeSedeId !== 'TODAS'
              ? bundle.sedes.find((s) => s.id === activeSedeId) || bundle.sedes[0]
              : bundle.sedes[0];
          if (matched) {
            applySedeToProject(matched, bundle.savedMemories.length + 1);
          }
        }
      })
      .catch(() => {
        // Modo offline tolerante
      });
    return () => {
      mounted = false;
    };
  }, [activeSedeId, applySedeToProject]);

  const hvacResult = useMemo(
    () => calculateHvacThermalLoad(hvacInput),
    [hvacInput]
  );

  const gasesResult = useMemo(
    () => calculateMedicalGasNetwork(gasesInput),
    [gasesInput]
  );

  const scopedMemories = useMemo(() => {
    if (!activeSedeId || activeSedeId === 'TODAS') return savedMemories;
    return savedMemories.filter(
      (m) => !m.sedeId || m.sedeId === activeSedeId
    );
  }, [savedMemories, activeSedeId]);

  const handlePatchHvac = useCallback((patch: Partial<HvacCalculationInput>) => {
    setHvacInput((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSelectHvacPreset = useCallback((presetId: HvacRoomPresetId) => {
    const preset = HVAC_ROOM_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setHvacInput((prev) => ({
      ...prev,
      tipoAmbienteId: preset.id,
      tempInteriorC: preset.tempInteriorC,
      achRenovacionesHora: preset.achRenovaciones,
      pctAireExterior: preset.pctAireExterior,
      wIluminacionM2: preset.wIluminacionM2,
      calorPorPersonaBTU: preset.calorPersonaBTU
    }));
  }, []);

  const handlePatchGases = useCallback(
    (patch: Partial<MedicalGasCalculationInput>) => {
      setGasesInput((prev) => ({ ...prev, ...patch }));
    },
    []
  );

  const handleReset = useCallback(() => {
    setHvacInput({ ...DEFAULT_HVAC_INPUT });
    setGasesInput({ ...DEFAULT_MEDICAL_GASES_INPUT });
    toast.info('Parámetros restablecidos a valores normativos base.');
  }, []);

  const handleExportExcel = useCallback(async () => {
    setExportingExcel(true);
    try {
      const sheets = buildEngineeringExportSheets({
        activeCalculator: activeTab === 'gases' ? 'gases' : 'hvac',
        project,
        hvacResult,
        gasesResult
      });
      await exportSheetsToExcel(
        `IGC_Memoria_Ingenieria_${project.codigoCliente || 'IGC'}_${hoyCaracasISO()}.xlsx`,
        sheets
      );
      toast.success('Memoria de cálculo exportada a Excel.');
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Error al generar archivo Excel.'
      );
    } finally {
      setExportingExcel(false);
    }
  }, [activeTab, project, hvacResult, gasesResult]);

  const handleSaveMemory = useCallback(async () => {
    setSavingMemory(true);
    try {
      const saved = await saveEngineeringMemoryRecord({
        project,
        activeCalculator: activeTab === 'gases' ? 'gases' : 'hvac',
        hvacInput,
        gasesInput,
        hvacResult,
        gasesResult,
        existingMemories: savedMemories,
        usuarioActivo: activeUser,
        esCEO: isCeo
      });
      setSavedMemories((prev) => [
        saved,
        ...prev.filter((m) => m.id !== saved.id)
      ]);
      toast.success(`Memoria ${saved.codigoMemoria} guardada en el expediente.`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'No se pudo guardar la memoria.'
      );
    } finally {
      setSavingMemory(false);
    }
  }, [
    project,
    activeTab,
    hvacInput,
    gasesInput,
    hvacResult,
    gasesResult,
    savedMemories,
    activeUser,
    isCeo
  ]);

  const handleLoadMemory = useCallback(
    (mem: SavedEngineeringMemoryRecord) => {
      setProject({
        codigoMemoria: mem.codigoMemoria,
        sedeId: mem.sedeId,
        codigoCliente: mem.codigoCliente,
        clienteNombre: mem.clienteNombre,
        clienteRif: mem.clienteRif,
        direccionFiscal: mem.direccionFiscal,
        atencionA: mem.atencionA,
        nombreEspacioEvaluado: mem.nombreEspacioEvaluado,
        fechaCalculo: mem.fechaCalculo || hoyCaracasISO(),
        ingenieroAutor: mem.ingenieroAutor,
        observacionesIngenieria: mem.observacionesIngenieria
      });
      if (Object.keys(mem.hvacInput || {}).length > 0) {
        setHvacInput({ ...DEFAULT_HVAC_INPUT, ...mem.hvacInput });
      }
      if (Object.keys(mem.gasesInput || {}).length > 0) {
        setGasesInput({ ...DEFAULT_MEDICAL_GASES_INPUT, ...mem.gasesInput });
      }
      setActiveTab(mem.activeCalculator);
      toast.success(`Memoria ${mem.codigoMemoria} cargada en calculadora.`);
    },
    [setActiveTab]
  );

  const handleDeleteMemory = useCallback(
    async (mem: SavedEngineeringMemoryRecord) => {
      try {
        await deleteEngineeringMemoryRecord({
          memory: mem,
          existingMemories: savedMemories,
          usuarioActivo: activeUser,
          esCEO: isCeo
        });
        setSavedMemories((prev) => prev.filter((m) => m.id !== mem.id));
        setConfirmDeleteId(null);
        toast.success(`Memoria ${mem.codigoMemoria} eliminada y auditada.`);
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : 'No se pudo eliminar la memoria.'
        );
      }
    },
    [savedMemories, activeUser, isCeo]
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title="Ingeniería HVAC y Gases"
        subtitle="Memorias de cálculo térmico (ASHRAE) y redes de gases medicinales (NFPA 99)"
        badge={!canSave ? <Badge variant="neutral">Solo lectura</Badge> : undefined}
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
              onClick={handleReset}
            >
              Restablecer
            </Button>
            <Button
              variant="secondary"
              size="sm"
              loading={exportingExcel}
              leftIcon={<FileSpreadsheet className="h-3.5 w-3.5" />}
              onClick={() => void handleExportExcel()}
            >
              Exportar Excel
            </Button>
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Printer className="h-3.5 w-3.5" />}
              onClick={() => setPrintModalOpen(true)}
            >
              Memoria imprimible / PDF
            </Button>
          </>
        }
      />

      {/* Barra de Contexto de Proyecto / Sede */}
      <Card className="p-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-12 gap-3 items-end">
          <div className="xl:col-span-3">
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              <span className="inline-flex items-center gap-1">
                <Building2 className="h-3 w-3 text-indigo-600" />
                Sede / Proyecto (opcional)
              </span>
            </label>
            <select
              value={project.sedeId}
              onChange={(e) => {
                const val = e.target.value;
                const found = sedes.find((s) => s.id === val);
                if (found) {
                  applySedeToProject(found, savedMemories.length + 1);
                } else {
                  setProject((prev) => ({
                    ...prev,
                    sedeId: '',
                    codigoCliente: 'IGC',
                    clienteNombre: 'Proyecto Institucional / Sede Clínica'
                  }));
                }
              }}
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              <option value="">Proyecto libre / Sin sede vinculada</option>
              {sedes.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.codigo} — {s.nombre}
                </option>
              ))}
            </select>
          </div>

          <div className="xl:col-span-3">
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Recinto o sistema evaluado
            </label>
            <input
              type="text"
              value={project.nombreEspacioEvaluado}
              onChange={(e) =>
                setProject((prev) => ({
                  ...prev,
                  nombreEspacioEvaluado: e.target.value
                }))
              }
              placeholder="Ej: Quirófano 1, UCI Adultos, Red Troncal O2..."
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="xl:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Código memoria
            </label>
            <input
              type="text"
              value={project.codigoMemoria}
              onChange={(e) =>
                setProject((prev) => ({
                  ...prev,
                  codigoMemoria: e.target.value
                }))
              }
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs font-semibold text-slate-900 tabular-nums focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="xl:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Observaciones / Nota PDF
            </label>
            <input
              type="text"
              value={project.observacionesIngenieria}
              onChange={(e) =>
                setProject((prev) => ({
                  ...prev,
                  observacionesIngenieria: e.target.value
                }))
              }
              placeholder="Nota técnica opcional..."
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="xl:col-span-2 flex justify-end">
            {canSave && (
              <Button
                variant="secondary"
                size="md"
                className="w-full"
                loading={savingMemory}
                leftIcon={<Save className="h-3.5 w-3.5 text-indigo-600" />}
                onClick={() => void handleSaveMemory()}
              >
                Guardar memoria
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Pestañas Sincronizadas en URL (?etab=) */}
      <Tabs
        value={activeTab}
        onValueChange={(val) => setActiveTab(sanitizeEngineeringTab(val))}
      >
        <TabsList>
          <TabsTrigger
            value="hvac"
            icon={<Wind className="h-3.5 w-3.5" />}
          >
            Carga Térmica HVAC (ASHRAE 170)
          </TabsTrigger>
          <TabsTrigger
            value="gases"
            icon={<Activity className="h-3.5 w-3.5" />}
          >
            Gases Medicinales y Vacío (NFPA 99)
          </TabsTrigger>
          <TabsTrigger
            value="memorias"
            icon={<BookOpen className="h-3.5 w-3.5" />}
            count={scopedMemories.length}
          >
            Memorias Guardadas
          </TabsTrigger>
        </TabsList>

        <TabsContent value="hvac">
          <HvacCalculatorPanel
            input={hvacInput}
            result={hvacResult}
            onChange={handlePatchHvac}
            onSelectPreset={handleSelectHvacPreset}
          />
        </TabsContent>

        <TabsContent value="gases">
          <MedicalGasesCalculatorPanel
            input={gasesInput}
            result={gasesResult}
            onChange={handlePatchGases}
          />
        </TabsContent>

        <TabsContent value="memorias">
          {scopedMemories.length === 0 ? (
            <Card>
              <EmptyState
                icon={<BookOpen className="h-5 w-5" />}
                title="No hay memorias técnicas guardadas en este alcance"
                description="Configura un cálculo HVAC o de Gases Medicinales y presiona Guardar memoria para respaldarlo en el expediente."
              />
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {scopedMemories.map((mem) => (
                <Card key={mem.id} className="p-4 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-indigo-700 tabular-nums whitespace-nowrap">
                        {mem.codigoMemoria}
                      </span>
                      <span className="text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
                        {mem.fechaCalculo}
                      </span>
                    </div>
                    <h4 className="text-xs font-semibold text-slate-900">
                      {mem.nombreEspacioEvaluado}
                    </h4>
                    <p className="text-[11px] text-slate-600 truncate">
                      {mem.clienteNombre}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <Badge variant="indigo">
                        <span className="tabular-nums whitespace-nowrap">
                          {mem.totalBTU.toLocaleString('en-US')} BTU/h ({mem.totalTR} TR)
                        </span>
                      </Badge>
                      <Badge variant="sky">
                        <span className="tabular-nums whitespace-nowrap">
                          {mem.gasShortLabel}: {mem.caudalLPM} LPM · Ø {mem.diametroNominal}
                        </span>
                      </Badge>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<FolderOpen className="h-3.5 w-3.5" />}
                      onClick={() => handleLoadMemory(mem)}
                    >
                      Cargar en pantalla
                    </Button>

                    {canDelete &&
                      (confirmDeleteId === mem.id ? (
                        <div className="flex items-center gap-1.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setConfirmDeleteId(null)}
                          >
                            Cancelar
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => void handleDeleteMemory(mem)}
                          >
                            Confirmar
                          </Button>
                        </div>
                      ) : (
                        <Button
                          variant="ghost"
                          size="sm"
                          leftIcon={<Trash2 className="h-3.5 w-3.5 text-red-600" />}
                          onClick={() => setConfirmDeleteId(mem.id)}
                        >
                          Eliminar
                        </Button>
                      ))}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <EngineeringReportPrintModal
        open={printModalOpen}
        onOpenChange={setPrintModalOpen}
        activeCalculator={activeTab === 'gases' ? 'gases' : 'hvac'}
        project={project}
        hvacResult={hvacResult}
        gasesResult={gasesResult}
      />
    </div>
  );
}
