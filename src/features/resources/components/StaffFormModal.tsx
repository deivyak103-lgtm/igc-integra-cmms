import React, { useEffect, useMemo, useState } from 'react';
import { isRootZoneNode } from '../../../domain/cmms/cmmsCore';
import { hoyCaracasISO } from '../../../domain/finance/treasuryMath.js';
import { Button, Modal } from '../../../shared/ui';
import type { SaveStaffInput } from '../resourcesRepository';
import {
  DEFAULT_SUPPLIER_SPECIALTIES,
  type EnrichedStaffRecord
} from '../resourcesViewModel';

export interface StaffFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingStaff: EnrichedStaffRecord | null;
  zones: Array<Record<string, unknown>>;
  specialties: string[];
  saving: boolean;
  onSubmit: (
    input: SaveStaffInput,
    existingRawDoc?: Record<string, unknown> | null
  ) => Promise<void>;
}

export function StaffFormModal({
  open,
  onOpenChange,
  editingStaff,
  zones,
  specialties,
  saving,
  onSubmit
}: StaffFormModalProps) {
  const zoneOptions = useMemo(() => {
    const out: Array<{ id: string; label: string }> = [];
    for (const z of zones) {
      if (!z || typeof z !== 'object' || !isRootZoneNode(z)) continue;
      const id = String(z.id || z._firestoreId || '').trim();
      if (!id) continue;
      const label = String(z.nombre || z.sede || z.cliente || id).trim();
      out.push({ id, label });
    }
    return out;
  }, [zones]);

  const [nombre, setNombre] = useState('');
  const [cedula, setCedula] = useState('V-');
  const [cargo, setCargo] = useState('');
  const [especialidad, setEspecialidad] = useState(DEFAULT_SUPPLIER_SPECIALTIES[0]);
  const [telefono, setTelefono] = useState('');
  const [email, setEmail] = useState('');
  const [direccion, setDireccion] = useState('');
  const [sedeId, setSedeId] = useState('');
  const [fechaIngreso, setFechaIngreso] = useState(hoyCaracasISO());
  const [certificaciones, setCertificaciones] = useState('');
  const [fechaVencimientoCertificacion, setFechaVencimientoCertificacion] = useState('');
  const [costoHoraUsd, setCostoHoraUsd] = useState('15');
  const [tarifaVentaHoraUsd, setTarifaVentaHoraUsd] = useState('35');
  const [isActive, setIsActive] = useState(true);
  const [notas, setNotas] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingStaff) {
      setNombre(editingStaff.nombre);
      setCedula(editingStaff.cedula || 'V-');
      setCargo(editingStaff.cargo);
      setEspecialidad(editingStaff.especialidad);
      setTelefono(editingStaff.telefono);
      setEmail(editingStaff.email);
      setDireccion(editingStaff.direccion);
      setSedeId(editingStaff.sedeId);
      setFechaIngreso(editingStaff.fechaIngreso || '');
      setCertificaciones(editingStaff.certificaciones);
      setFechaVencimientoCertificacion(editingStaff.fechaVencimientoCertificacion || '');
      setCostoHoraUsd(String(editingStaff.costoHoraUsd));
      setTarifaVentaHoraUsd(String(editingStaff.tarifaVentaHoraUsd));
      setIsActive(editingStaff.isActive);
      setNotas(editingStaff.notas);
      return;
    }

    setNombre('');
    setCedula('V-');
    setCargo('');
    setEspecialidad(specialties[0] || DEFAULT_SUPPLIER_SPECIALTIES[0]);
    setTelefono('');
    setEmail('');
    setDireccion('');
    setSedeId('');
    setFechaIngreso(hoyCaracasISO());
    setCertificaciones('');
    setFechaVencimientoCertificacion('');
    setCostoHoraUsd('15');
    setTarifaVentaHoraUsd('35');
    setIsActive(true);
    setNotas('');
  }, [editingStaff, open, specialties]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const matchedZone = zoneOptions.find((z) => z.id === sedeId);
    await onSubmit(
      {
        id: editingStaff?.id,
        nombre: nombre.trim(),
        cedula: cedula.trim(),
        cargo: cargo.trim(),
        especialidad,
        telefono: telefono.trim(),
        email: email.trim(),
        direccion: direccion.trim(),
        sedeId,
        sedeNombre: matchedZone?.label || 'Todas las sedes',
        isActive,
        fechaIngreso,
        certificaciones: certificaciones.trim(),
        fechaVencimientoCertificacion,
        costoHoraUsd: Math.max(0, Number(costoHoraUsd) || 0),
        tarifaVentaHoraUsd: Math.max(0, Number(tarifaVentaHoraUsd) || 0),
        notas: notas.trim()
      },
      editingStaff?.rawDoc || null
    );
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={editingStaff ? `Editar Colaborador · ${editingStaff.nombre}` : 'Nuevo Colaborador / Especialista'}
      description="Expediente técnico, certificaciones y tabulador de horas-hombre (HH)"
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={saving}
            onClick={() => onOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            form="staff-form"
            variant="primary"
            size="sm"
            loading={saving}
          >
            {editingStaff ? 'Guardar cambios' : 'Registrar colaborador'}
          </Button>
        </>
      }
    >
      <form id="staff-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-5">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Nombre y Apellido *
            </label>
            <input
              type="text"
              required
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Ej. Ing. Carlos Mendoza"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">Cédula / ID *</label>
            <input
              type="text"
              required
              value={cedula}
              onChange={(e) => setCedula(e.target.value)}
              placeholder="V-18000000"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
          <div className="sm:col-span-4">
            <label className="block text-xs font-medium text-slate-700 mb-1">Cargo Técnico *</label>
            <input
              type="text"
              required
              value={cargo}
              onChange={(e) => setCargo(e.target.value)}
              placeholder="Ej. Especialista Electromedicina"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Especialidad</label>
            <select
              value={especialidad}
              onChange={(e) => setEspecialidad(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              {specialties.map((sp) => (
                <option key={sp} value={sp}>
                  {sp}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Sede Asignada</label>
            <select
              value={sedeId}
              onChange={(e) => setSedeId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="">Todas las sedes (Rotativo)</option>
              {zoneOptions.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Teléfono</label>
            <input
              type="text"
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              placeholder="+58 414-0000000"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Correo</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="especialista@igcintegra.com"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Fecha de Ingreso
            </label>
            <input
              type="date"
              value={fechaIngreso}
              onChange={(e) => setFechaIngreso(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
          <div className="sm:col-span-7">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Certificaciones Técnicas (NFPA 99 / ASHRAE / Biomédica)
            </label>
            <input
              type="text"
              value={certificaciones}
              onChange={(e) => setCertificaciones(e.target.value)}
              placeholder="Ej. ASSE 6020 Gases Medicinales, Certificación CIV"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
          <div className="sm:col-span-5">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Vencimiento Certificación (Opcional)
            </label>
            <input
              type="date"
              value={fechaVencimientoCertificacion}
              onChange={(e) => setFechaVencimientoCertificacion(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
          <div className="sm:col-span-4">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Costo HH Interno (USD)
            </label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={costoHoraUsd}
              onChange={(e) => setCostoHoraUsd(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
          <div className="sm:col-span-4">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Tarifa Venta HH B2B (USD)
            </label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={tarifaVentaHoraUsd}
              onChange={(e) => setTarifaVentaHoraUsd(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
          <div className="sm:col-span-4 pt-4">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>Colaborador Activo</span>
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Dirección</label>
            <input
              type="text"
              value={direccion}
              onChange={(e) => setDireccion(e.target.value)}
              placeholder="Residencia / Zona"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notas RRHH</label>
            <input
              type="text"
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              placeholder="Disponibilidad de guardias, EPP..."
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
        </div>
      </form>
    </Modal>
  );
}
