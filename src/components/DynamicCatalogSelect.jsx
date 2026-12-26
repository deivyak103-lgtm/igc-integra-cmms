import React, { useState } from 'react';
import { Plus, Check, X } from 'lucide-react';
import { addCatalogItem } from '../services/catalogsService';

export default function DynamicCatalogSelect({
  catalogKey,
  value,
  onChange,
  options = [],
  onCatalogUpdated,
  style = {},
  emptyOptionLabel = null,
  placeholder = 'Escribir nueva opción...',
  allowAdd = true,
  disabled = false
}) {
  const [agregando, setAgregando] = useState(false);
  const [nuevoTexto, setNuevoTexto] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Garantiza que registros históricos con valores archivados o previos nunca se pierdan al editar
  const listaOpciones = Array.isArray(options) ? [...options] : [];
  if (value && !listaOpciones.includes(value)) {
    listaOpciones.unshift(value);
  }

  const guardarNuevaOpcion = async () => {
    const limpio = nuevoTexto.trim();
    if (!limpio) {
      setErrorMsg('Escribe un nombre válido.');
      return;
    }
    setGuardando(true);
    setErrorMsg('');
    try {
      const { valor, catalogs } = await addCatalogItem(catalogKey, limpio);
      if (onCatalogUpdated) onCatalogUpdated(catalogs);
      if (onChange) onChange(valor);
      setNuevoTexto('');
      setAgregando(false);
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo guardar la opción.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', width: '100%' }}>
      <div style={{ display: 'flex', gap: '6px', alignItems: 'center', width: '100%' }}>
        <select
          value={value || ''}
          onChange={(e) => onChange && onChange(e.target.value)}
          disabled={disabled}
          style={{
            flex: 1,
            minWidth: 0,
            padding: '8px 11px',
            borderRadius: '8px',
            border: '1px solid #cbd5e1',
            fontSize: '12.5px',
            backgroundColor: '#ffffff',
            boxSizing: 'border-box',
            ...style
          }}
        >
          {emptyOptionLabel && <option value="">{emptyOptionLabel}</option>}
          {listaOpciones.map((opt, idx) => (
            <option key={`${opt}-${idx}`} value={opt}>
              {opt}
            </option>
          ))}
        </select>

        {allowAdd && !disabled && (
          <button
            type="button"
            onClick={() => {
              setAgregando((prev) => !prev);
              setErrorMsg('');
            }}
            title="Agregar nueva opción a este catálogo"
            style={{
              padding: '8px 10px',
              backgroundColor: agregando ? '#e2e8f0' : '#0284c7',
              color: agregando ? '#0f172a' : '#ffffff',
              border: 'none',
              borderRadius: '8px',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              fontWeight: '800',
              fontSize: '12px',
              gap: '3px'
            }}
          >
            {agregando ? <X size={14} /> : <Plus size={14} />}
          </button>
        )}
      </div>

      {agregando && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '4px',
            backgroundColor: '#f0f9ff',
            border: '1px solid #7dd3fc',
            borderRadius: '8px',
            padding: '8px'
          }}
        >
          <div style={{ display: 'flex', gap: '6px' }}>
            <input
              type="text"
              value={nuevoTexto}
              onChange={(e) => setNuevoTexto(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  guardarNuevaOpcion();
                }
              }}
              placeholder={placeholder}
              autoFocus
              style={{
                flex: 1,
                padding: '6px 9px',
                borderRadius: '6px',
                border: '1px solid #38bdf8',
                fontSize: '12px',
                backgroundColor: '#ffffff'
              }}
            />
            <button
              type="button"
              onClick={guardarNuevaOpcion}
              disabled={guardando}
              style={{
                padding: '6px 10px',
                backgroundColor: '#059669',
                color: '#ffffff',
                border: 'none',
                borderRadius: '6px',
                fontSize: '11.5px',
                fontWeight: '800',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px'
              }}
            >
              <Check size={13} /> {guardando ? '...' : 'Crear'}
            </button>
          </div>
          {errorMsg && (
            <span style={{ fontSize: '11px', color: '#dc2626', fontWeight: '700' }}>
              {errorMsg}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
