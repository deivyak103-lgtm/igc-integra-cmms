import React, { useState, useEffect } from 'react';
import {
  Sliders,
  Plus,
  Edit3,
  Archive,
  RotateCcw,
  Check,
  X,
  RefreshCw,
  Search
} from 'lucide-react';
import {
  CATALOG_METADATA,
  DEFAULT_CATALOGS,
  getMasterCatalogs,
  addCatalogItem,
  renameCatalogItem,
  toggleArchiveCatalogItem
} from '../services/catalogsService';

export default function CatalogManagerModal({ abierto, onCerrar }) {
  const [estadoCatalogos, setEstadoCatalogos] = useState({
    listas: DEFAULT_CATALOGS,
    archivados: {}
  });
  const [catalogoActivo, setCatalogoActivo] = useState('clasificacion1Equipos');
  const [cargando, setCargando] = useState(false);
  const [nuevoValor, setNuevoValor] = useState('');
  const [editandoItem, setEditandoItem] = useState(null);
  const [textoEdicion, setTextoEdicion] = useState('');
  const [filtroBusqueda, setFiltroBusqueda] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const cargar = async (forzar = false) => {
    setCargando(true);
    setErrorMsg('');
    try {
      const data = await getMasterCatalogs(forzar);
      if (data) setEstadoCatalogos(data);
    } catch (err) {
      setErrorMsg(err?.message || 'Error cargando catálogos.');
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    if (abierto) {
      cargar(true);
    }
  }, [abierto]);

  if (!abierto) return null;

  const claves = Object.keys(CATALOG_METADATA);
  const metaActual = CATALOG_METADATA[catalogoActivo] || { titulo: catalogoActivo, modulo: '' };
  const itemsActivos = (estadoCatalogos.listas?.[catalogoActivo] || []).filter((x) =>
    !filtroBusqueda.trim() || x.toLowerCase().includes(filtroBusqueda.toLowerCase())
  );
  const itemsArchivados = (estadoCatalogos.archivados?.[catalogoActivo] || []).filter((x) =>
    !filtroBusqueda.trim() || x.toLowerCase().includes(filtroBusqueda.toLowerCase())
  );

  const notificar = (txt) => {
    setMensaje(txt);
    setErrorMsg('');
    setTimeout(() => setMensaje(''), 3200);
  };

  const manejarAgregar = async (e) => {
    e.preventDefault();
    const limpio = nuevoValor.trim();
    if (!limpio) return;
    try {
      const { catalogs } = await addCatalogItem(catalogoActivo, limpio);
      setEstadoCatalogos(catalogs);
      setNuevoValor('');
      notificar(`Opción "${limpio}" agregada al catálogo.`);
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo agregar la opción.');
    }
  };

  const manejarGuardarRenombre = async (viejoValor) => {
    const limpio = textoEdicion.trim();
    if (!limpio || limpio === viejoValor) {
      setEditandoItem(null);
      return;
    }
    try {
      const updated = await renameCatalogItem(catalogoActivo, viejoValor, limpio);
      setEstadoCatalogos(updated);
      setEditandoItem(null);
      notificar(`Renombrado "${viejoValor}" -> "${limpio}".`);
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo renombrar.');
    }
  };

  const manejarArchivar = async (valor, archivar) => {
    try {
      const updated = await toggleArchiveCatalogItem(catalogoActivo, valor, archivar);
      setEstadoCatalogos(updated);
      notificar(archivar ? `"${valor}" archivado (se conserva en históricos).` : `"${valor}" reactivado.`);
    } catch (err) {
      setErrorMsg(err?.message || 'Operación no permitida.');
    }
  };

  return (
    <div
      className="no-print"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.72)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
        padding: '18px'
      }}
    >
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '14px',
          width: '100%',
          maxWidth: '1080px',
          maxHeight: '88vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.45)',
          border: '1px solid #cbd5e1'
        }}
      >
        <div
          style={{
            backgroundColor: '#0f172a',
            color: '#ffffff',
            padding: '16px 22px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Sliders size={22} color="#38bdf8" />
            <div>
              <h2 style={{ margin: 0, fontSize: '16.5px', fontWeight: '800' }}>
                Configuración Maestra de Catálogos Dinámicos — IGC INTEGRA
              </h2>
              <p style={{ margin: '2px 0 0 0', fontSize: '11.5px', color: '#94a3b8' }}>
                Agrega, renombra o archiva opciones de equipos, sedes, almacén y finanzas sin alterar registros históricos
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              onClick={() => cargar(true)}
              style={{
                background: 'rgba(255,255,255,0.1)',
                border: 'none',
                color: '#ffffff',
                padding: '7px 10px',
                borderRadius: '8px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                fontSize: '11.5px',
                fontWeight: '700'
              }}
            >
              <RefreshCw size={14} /> Sincronizar
            </button>
            <button
              type="button"
              onClick={onCerrar}
              style={{
                background: 'rgba(255,255,255,0.12)',
                border: 'none',
                color: '#ffffff',
                padding: '7px',
                borderRadius: '8px',
                cursor: 'pointer'
              }}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(240px, 290px) 1fr',
            flex: 1,
            minHeight: 0,
            overflow: 'hidden'
          }}
        >
          {/* Lista izquierda de 12 catalogos */}
          <div
            style={{
              backgroundColor: '#f8fafc',
              borderRight: '1px solid #e2e8f0',
              padding: '12px',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px'
            }}
          >
            {claves.map((key) => {
              const meta = CATALOG_METADATA[key];
              const activo = catalogoActivo === key;
              const total = (estadoCatalogos.listas?.[key] || []).length;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setCatalogoActivo(key);
                    setEditandoItem(null);
                    setFiltroBusqueda('');
                    setErrorMsg('');
                  }}
                  style={{
                    textAlign: 'left',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    border: activo ? '1.5px solid #0284c7' : '1px solid #e2e8f0',
                    backgroundColor: activo ? '#e0f2fe' : '#ffffff',
                    cursor: 'pointer'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '10px', fontWeight: '800', color: '#0369a1', textTransform: 'uppercase' }}>
                      {meta.modulo}
                    </span>
                    <span
                      style={{
                        fontSize: '10.5px',
                        fontWeight: '800',
                        backgroundColor: activo ? '#0284c7' : '#e2e8f0',
                        color: activo ? '#ffffff' : '#334155',
                        padding: '1px 7px',
                        borderRadius: '999px'
                      }}
                    >
                      {total}
                    </span>
                  </div>
                  <div style={{ fontSize: '12px', fontWeight: '800', color: '#0f172a', marginTop: '3px' }}>
                    {meta.titulo}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Panel derecho de gestion del catalogo seleccionado */}
          <div style={{ padding: '18px 20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <div style={{ fontSize: '11px', fontWeight: '800', color: '#0284c7', textTransform: 'uppercase' }}>
                  {metaActual.modulo}
                </div>
                <h3 style={{ margin: '2px 0 0 0', fontSize: '16px', fontWeight: '800', color: '#0f172a' }}>
                  {metaActual.titulo}
                </h3>
              </div>

              <div style={{ position: 'relative', minWidth: '220px' }}>
                <Search
                  size={14}
                  style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#64748b' }}
                />
                <input
                  type="text"
                  placeholder="Filtrar opciones..."
                  value={filtroBusqueda}
                  onChange={(e) => setFiltroBusqueda(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '7px 10px 7px 30px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '12px',
                    boxSizing: 'border-box'
                  }}
                />
              </div>
            </div>

            {mensaje && (
              <div style={{ backgroundColor: '#ecfdf5', border: '1px solid #10b981', color: '#065f46', padding: '8px 12px', borderRadius: '8px', fontSize: '12px', fontWeight: '700' }}>
                {mensaje}
              </div>
            )}
            {errorMsg && (
              <div style={{ backgroundColor: '#fef2f2', border: '1px solid #f87171', color: '#991b1b', padding: '8px 12px', borderRadius: '8px', fontSize: '12px', fontWeight: '700' }}>
                {errorMsg}
              </div>
            )}

            <form onSubmit={manejarAgregar} style={{ display: 'flex', gap: '8px' }}>
              <input
                type="text"
                placeholder={`Agregar nueva opción a "${metaActual.titulo}"...`}
                value={nuevoValor}
                onChange={(e) => setNuevoValor(e.target.value)}
                style={{
                  flex: 1,
                  padding: '9px 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '12.5px'
                }}
              />
              <button
                type="submit"
                style={{
                  padding: '9px 16px',
                  backgroundColor: '#0284c7',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontWeight: '800',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px'
                }}
              >
                <Plus size={15} /> Agregar Opción
              </button>
            </form>

            {cargando ? (
              <div style={{ padding: '24px', textAlign: 'center', color: '#64748b', fontSize: '13px' }}>
                Sincronizando con Firestore...
              </div>
            ) : (
              <>
                <div>
                  <div style={{ fontSize: '11px', fontWeight: '800', color: '#475569', textTransform: 'uppercase', marginBottom: '8px' }}>
                    Opciones Activas ({itemsActivos.length})
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {itemsActivos.map((item) => (
                      <div
                        key={item}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '10px',
                          padding: '8px 12px',
                          backgroundColor: '#ffffff',
                          border: '1px solid #e2e8f0',
                          borderRadius: '8px'
                        }}
                      >
                        {editandoItem === item ? (
                          <div style={{ display: 'flex', gap: '6px', flex: 1 }}>
                            <input
                              type="text"
                              value={textoEdicion}
                              onChange={(e) => setTextoEdicion(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  manejarGuardarRenombre(item);
                                }
                              }}
                              autoFocus
                              style={{
                                flex: 1,
                                padding: '5px 8px',
                                borderRadius: '6px',
                                border: '1px solid #0284c7',
                                fontSize: '12.5px'
                              }}
                            />
                            <button
                              type="button"
                              onClick={() => manejarGuardarRenombre(item)}
                              style={{ padding: '5px 9px', backgroundColor: '#059669', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer' }}
                            >
                              <Check size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditandoItem(null)}
                              style={{ padding: '5px 9px', backgroundColor: '#e2e8f0', color: '#334155', border: 'none', borderRadius: '6px', cursor: 'pointer' }}
                            >
                              <X size={14} />
                            </button>
                          </div>
                        ) : (
                          <>
                            <span style={{ fontSize: '12.5px', fontWeight: '700', color: '#0f172a' }}>{item}</span>
                            <div style={{ display: 'flex', gap: '6px' }}>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditandoItem(item);
                                  setTextoEdicion(item);
                                }}
                                title="Renombrar"
                                style={{
                                  padding: '5px 8px',
                                  backgroundColor: '#f1f5f9',
                                  color: '#0369a1',
                                  border: '1px solid #cbd5e1',
                                  borderRadius: '6px',
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  fontSize: '11px',
                                  fontWeight: '700'
                                }}
                              >
                                <Edit3 size={12} /> Editar
                              </button>
                              <button
                                type="button"
                                onClick={() => manejarArchivar(item, true)}
                                title="Archivar (oculta en nuevos formularios sin dañar históricos)"
                                style={{
                                  padding: '5px 8px',
                                  backgroundColor: '#fef2f2',
                                  color: '#991b1b',
                                  border: '1px solid #fecaca',
                                  borderRadius: '6px',
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  fontSize: '11px',
                                  fontWeight: '700'
                                }}
                              >
                                <Archive size={12} /> Archivar
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {itemsArchivados.length > 0 && (
                  <div>
                    <div style={{ fontSize: '11px', fontWeight: '800', color: '#64748b', textTransform: 'uppercase', marginBottom: '8px' }}>
                      Archivados ({itemsArchivados.length})
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {itemsArchivados.map((item) => (
                        <div
                          key={item}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '7px 12px',
                            backgroundColor: '#f8fafc',
                            border: '1px dashed #cbd5e1',
                            borderRadius: '8px'
                          }}
                        >
                          <span style={{ fontSize: '12px', color: '#64748b', textDecoration: 'line-through' }}>{item}</span>
                          <button
                            type="button"
                            onClick={() => manejarArchivar(item, false)}
                            style={{
                              padding: '4px 9px',
                              backgroundColor: '#ecfdf5',
                              color: '#065f46',
                              border: '1px solid #86efac',
                              borderRadius: '6px',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontSize: '11px',
                              fontWeight: '700'
                            }}
                          >
                            <RotateCcw size={12} /> Reactivar
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
