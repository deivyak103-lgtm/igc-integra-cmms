import React from 'react';
import { AlertTriangle, RefreshCw, RotateCcw } from 'lucide-react';
import { Button } from './Button';

export interface ModuleErrorBoundaryProps {
  children: React.ReactNode;
}

interface ModuleErrorBoundaryState {
  tieneError: boolean;
  detalleError: string;
}

/**
 * Escudo protector contra pantalla blanca por módulo (reemplazo accesible de EscudoAntiPantallaBlanca).
 * Conserva diagnóstico técnico, reintento local y limpieza de caché de sedes con recarga.
 */
export class ModuleErrorBoundary extends React.Component<
  ModuleErrorBoundaryProps,
  ModuleErrorBoundaryState
> {
  constructor(props: ModuleErrorBoundaryProps) {
    super(props);
    this.state = {
      tieneError: false,
      detalleError: ''
    };
  }

  static getDerivedStateFromError(error: unknown): ModuleErrorBoundaryState {
    const msg =
      error instanceof Error ? error.message : String(error ?? 'Error desconocido');
    return {
      tieneError: true,
      detalleError: msg
    };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error('Error capturado por ModuleErrorBoundary IGC INTEGRA:', error, info);
  }

  private handleRetry = (): void => {
    this.setState({
      tieneError: false,
      detalleError: ''
    });
  };

  private handleClearZoneCacheAndReload = (): void => {
    try {
      localStorage.removeItem('igc_zones_cache');
      localStorage.removeItem('igc_sede_activa_id');
    } catch {
      // Ignorar errores de storage restringido
    }
    this.setState({ tieneError: false, detalleError: '' });
    window.location.reload();
  };

  render(): React.ReactNode {
    if (this.state.tieneError) {
      return (
        <div className="m-5 rounded-xl border border-red-300 bg-red-50/90 p-6 text-red-900 shadow-xs">
          <div className="flex items-center gap-2.5 mb-2">
            <AlertTriangle className="h-5 w-5 text-red-600 shrink-0" />
            <h3 className="text-base font-bold tracking-tight text-red-950">
              Diagnóstico Técnico del Módulo
            </h3>
          </div>

          <p className="text-xs text-red-800 mb-3">
            Se detectó el siguiente detalle técnico al renderizar este módulo:
          </p>

          <pre className="rounded-lg border border-red-200 bg-white p-3 text-xs text-slate-900 overflow-x-auto font-mono">
            {this.state.detalleError}
          </pre>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <Button
              variant="danger"
              size="sm"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={this.handleRetry}
            >
              Reintentar Carga del Módulo
            </Button>

            <Button
              variant="secondary"
              size="sm"
              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
              onClick={this.handleClearZoneCacheAndReload}
            >
              Limpiar Caché de Zonas y Recargar
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
