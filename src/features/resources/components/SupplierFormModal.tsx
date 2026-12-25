import React, { useEffect, useState } from 'react';
import { Button, Modal } from '../../../shared/ui';
import type { SaveSupplierInput } from '../resourcesRepository';
import {
  DEFAULT_SUPPLIER_RATINGS,
  DEFAULT_SUPPLIER_SPECIALTIES,
  generateNextSupplierCode,
  type EnrichedSupplierRecord
} from '../resourcesViewModel';

export interface SupplierFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingSupplier: EnrichedSupplierRecord | null;
  allSuppliers: EnrichedSupplierRecord[];
  specialties: string[];
  saving: boolean;
  onSubmit: (
    input: SaveSupplierInput,
    existingRawDoc?: Record<string, unknown> | null
  ) => Promise<void>;
}

export function SupplierFormModal({
  open,
  onOpenChange,
  editingSupplier,
  allSuppliers,
  specialties,
  saving,
  onSubmit
}: SupplierFormModalProps) {
  const [codigo, setCodigo] = useState('');
  const [razonSocial, setRazonSocial] = useState('');
  const [rif, setRif] = useState('J-');
  const [especialidad, setEspecialidad] = useState(DEFAULT_SUPPLIER_SPECIALTIES[0]);
  const [atencionContacto, setAtencionContacto] = useState('');
  const [telefono, setTelefono] = useState('');
  const [email, setEmail] = useState('');
  const [direccionFiscal, setDireccionFiscal] = useState('');
  const [condicionPago, setCondicionPago] = useState('Contado / Crédito 15 Días');
  const [calificacion, setCalificacion] = useState(DEFAULT_SUPPLIER_RATINGS[0]);
  const [datosBancarios, setDatosBancarios] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [notas, setNotas] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingSupplier) {
      setCodigo(editingSupplier.codigo);
      setRazonSocial(editingSupplier.razonSocial);
      setRif(editingSupplier.rif);
      setEspecialidad(editingSupplier.especialidad);
      setAtencionContacto(editingSupplier.atencionContacto);
      setTelefono(editingSupplier.telefono);
      setEmail(editingSupplier.email);
      setDireccionFiscal(editingSupplier.direccionFiscal);
      setCondicionPago(editingSupplier.condicionPago);
      setCalificacion(editingSupplier.calificacion);
      setDatosBancarios(editingSupplier.datosBancarios);
      setIsActive(editingSupplier.isActive);
      setNotas(editingSupplier.notas);
      return;
    }

    setCodigo(generateNextSupplierCode(allSuppliers));
    setRazonSocial('');
    setRif('J-');
    setEspecialidad(specialties[0] || DEFAULT_SUPPLIER_SPECIALTIES[0]);
    setAtencionContacto('');
    setTelefono('');
    setEmail('');
    setDireccionFiscal('');
    setCondicionPago('Contado / Crédito 15 Días');
    setCalificacion(DEFAULT_SUPPLIER_RATINGS[0]);
    setDatosBancarios('');
    setIsActive(true);
    setNotas('');
  }, [allSuppliers, editingSupplier, open, specialties]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSubmit(
      {
        id: editingSupplier?.id,
        codigo: codigo.trim(),
        razonSocial: razonSocial.trim(),
        rif: rif.trim(),
        especialidad,
        atencionContacto: atencionContacto.trim(),
        telefono: telefono.trim(),
        email: email.trim(),
        direccionFiscal: direccionFiscal.trim(),
        condicionPago: condicionPago.trim(),
        calificacion,
        datosBancarios: datosBancarios.trim(),
        isActive,
        notas: notas.trim()
      },
      editingSupplier?.rawDoc || null
    );
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={
        editingSupplier
          ? `Editar Proveedor · ${editingSupplier.codigo}`
          : 'Nuevo Proveedor Homologado'
      }
      description="Datos fiscales, rubro técnico y evaluación de confiabilidad"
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
            form="supplier-form"
            variant="primary"
            size="sm"
            loading={saving}
          >
            {editingSupplier ? 'Guardar cambios' : 'Registrar proveedor'}
          </Button>
        </>
      }
    >
      <form id="supplier-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">Código</label>
            <input
              type="text"
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono font-semibold tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
          <div className="sm:col-span-6">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Razón Social *
            </label>
            <input
              type="text"
              required
              value={razonSocial}
              onChange={(e) => setRazonSocial(e.target.value)}
              placeholder="Ej. DISTRIBUIDORA BIOMÉDICA NACIONAL C.A."
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">RIF Fiscal *</label>
            <input
              type="text"
              required
              value={rif}
              onChange={(e) => setRif(e.target.value)}
              placeholder="J-40000000-0"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Rubro / Especialidad
            </label>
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
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Evaluación / Homologación
            </label>
            <select
              value={calificacion}
              onChange={(e) => setCalificacion(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              {DEFAULT_SUPPLIER_RATINGS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Persona de Contacto
            </label>
            <input
              type="text"
              value={atencionContacto}
              onChange={(e) => setAtencionContacto(e.target.value)}
              placeholder="Nombre del ejecutivo"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Teléfono</label>
            <input
              type="text"
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              placeholder="+58 412-0000000"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Correo</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ventas@proveedor.com"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
          <div className="sm:col-span-5">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Condición de Pago
            </label>
            <input
              type="text"
              value={condicionPago}
              onChange={(e) => setCondicionPago(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
          <div className="sm:col-span-5">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Dirección Fiscal
            </label>
            <input
              type="text"
              value={direccionFiscal}
              onChange={(e) => setDireccionFiscal(e.target.value)}
              placeholder="Ciudad / Zona Industrial"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
          <div className="sm:col-span-2 pt-4">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>Activo</span>
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Datos Bancarios / Pago Móvil / USDT
            </label>
            <textarea
              rows={2}
              value={datosBancarios}
              onChange={(e) => setDatosBancarios(e.target.value)}
              placeholder="Banco, cuenta corriente o billetera..."
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Observaciones</label>
            <textarea
              rows={2}
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              placeholder="Tiempos de entrega, garantías..."
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
        </div>
      </form>
    </Modal>
  );
}
