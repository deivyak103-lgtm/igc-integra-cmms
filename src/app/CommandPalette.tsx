import React, { useEffect, useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Command } from 'cmdk';
import {
  Building2,
  Calculator,
  ClipboardList,
  CornerDownLeft,
  Cpu,
  Landmark,
  LayoutDashboard,
  MessageSquare,
  PackageSearch,
  QrCode,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sliders,
  Smartphone,
  Wind
} from 'lucide-react';
import {
  DESKTOP_DOMAINS,
  type DesktopModuleId,
  type DesktopModuleMeta,
  type ResolvedPermissions
} from '../shared/lib/permissions';
import { cn } from '../shared/lib/cn';

export const MODULE_ICON_MAP: Record<
  DesktopModuleId,
  React.ComponentType<{ className?: string }>
> = {
  MOD_1_BI: LayoutDashboard,
  MOD_7_SENIAT: Landmark,
  MOD_6_COMERCIAL: Calculator,
  MOD_12_VENTAS: ShoppingBag,
  MOD_2_ZONAS: Building2,
  MOD_3_EQUIPOS: Cpu,
  MOD_4_OTS: ClipboardList,
  MOD_5_PREVENTIVOS: ShieldAlert,
  MOD_8_RECURSOS: PackageSearch,
  MOD_10_HELPDESK: QrCode,
  MOD_11_INGENIERIA: Wind
};

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  enabled?: boolean;
  allowedModules: DesktopModuleMeta[];
  activeModuleId: DesktopModuleId;
  permissions: ResolvedPermissions;
  pendingRequestsCount?: number;
  onSelectModule: (moduleId: DesktopModuleId) => void;
  onOpenMobileApp: () => void;
  onToggleChat: () => void;
  onOpenCatalogs: () => void;
  onOpenCeoAdmin: () => void;
}

export function CommandPalette({
  open,
  onOpenChange,
  enabled = true,
  allowedModules,
  activeModuleId,
  permissions,
  pendingRequestsCount = 0,
  onSelectModule,
  onOpenMobileApp,
  onToggleChat,
  onOpenCatalogs,
  onOpenCeoAdmin
}: CommandPaletteProps) {
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!enabled) return undefined;

    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        onOpenChange(!open);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled, onOpenChange, open]);

  useEffect(() => {
    if (!open) {
      setSearch('');
    }
  }, [open]);

  const runAction = (fn: () => void) => {
    onOpenChange(false);
    fn();
  };

  const hasQuickActions =
    permissions.canOpenMobileApp ||
    permissions.canOpenChat ||
    permissions.canManageCatalogs ||
    permissions.canOpenCeoAdmin;

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="no-print fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-[1px]" />
        <DialogPrimitive.Content className="no-print fixed left-1/2 top-[16%] z-50 w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl focus:outline-none">
          <DialogPrimitive.Title className="sr-only">
            Paleta de navegación rápida IGC INTEGRA
          </DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            Busca y salta rápidamente a módulos autorizados o acciones corporativas
          </DialogPrimitive.Description>

          <Command label="Navegación rápida" className="flex flex-col w-full">
            <div className="flex items-center gap-2.5 border-b border-slate-200 px-3.5 h-12">
              <Search className="h-4 w-4 text-slate-400 shrink-0" />
              <Command.Input
                value={search}
                onValueChange={setSearch}
                placeholder="Ir a módulo o ejecutar acción..."
                className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
              <kbd className="hidden sm:inline-flex items-center rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                ESC
              </kbd>
            </div>

            <Command.List className="max-h-[360px] overflow-y-auto p-2">
              <Command.Empty className="py-8 text-center text-xs text-slate-500">
                No se encontraron módulos ni acciones para &ldquo;{search}&rdquo;.
              </Command.Empty>

              {DESKTOP_DOMAINS.map((domain) => {
                const domainModules = allowedModules.filter(
                  (m) => m.domainId === domain.id
                );
                if (domainModules.length === 0) return null;

                return (
                  <Command.Group
                    key={domain.id}
                    heading={domain.label}
                    className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-slate-400"
                  >
                    {domainModules.map((mod) => {
                      const Icon = MODULE_ICON_MAP[mod.id];
                      const isActive = mod.id === activeModuleId;

                      return (
                        <Command.Item
                          key={mod.id}
                          value={`${mod.label} ${mod.domainLabel} ${mod.keywords.join(' ')}`}
                          onSelect={() => runAction(() => onSelectModule(mod.id))}
                          className={cn(
                            'flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 cursor-pointer select-none',
                            'data-[selected=true]:bg-indigo-50 data-[selected=true]:text-indigo-700'
                          )}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Icon className="h-4 w-4 shrink-0 opacity-80" />
                            <span className="truncate">{mod.label}</span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {isActive && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                Actual
                              </span>
                            )}
                            <CornerDownLeft className="h-3.5 w-3.5 opacity-40" />
                          </div>
                        </Command.Item>
                      );
                    })}
                  </Command.Group>
                );
              })}

              {hasQuickActions && (
                <Command.Group
                  heading="ACCIONES DE CABECERA"
                  className="mt-1 border-t border-slate-100 pt-1 [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-slate-400"
                >
                  {permissions.canOpenMobileApp && (
                    <Command.Item
                      value="Abrir App Móvil campo pantalla completa"
                      onSelect={() => runAction(onOpenMobileApp)}
                      className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 cursor-pointer select-none data-[selected=true]:bg-indigo-50 data-[selected=true]:text-indigo-700"
                    >
                      <div className="flex items-center gap-2.5">
                        <Smartphone className="h-4 w-4 shrink-0 opacity-80" />
                        <span>Abrir App Móvil</span>
                      </div>
                      <CornerDownLeft className="h-3.5 w-3.5 opacity-40" />
                    </Command.Item>
                  )}

                  {permissions.canOpenChat && (
                    <Command.Item
                      value="Abrir Chat Interno corporativo mensajes"
                      onSelect={() => runAction(onToggleChat)}
                      className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 cursor-pointer select-none data-[selected=true]:bg-indigo-50 data-[selected=true]:text-indigo-700"
                    >
                      <div className="flex items-center gap-2.5">
                        <MessageSquare className="h-4 w-4 shrink-0 opacity-80" />
                        <span>Abrir Chat Interno</span>
                      </div>
                      <CornerDownLeft className="h-3.5 w-3.5 opacity-40" />
                    </Command.Item>
                  )}

                  {permissions.canManageCatalogs && (
                    <Command.Item
                      value="Abrir Catálogos Dinámicos configuración listas"
                      onSelect={() => runAction(onOpenCatalogs)}
                      className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 cursor-pointer select-none data-[selected=true]:bg-indigo-50 data-[selected=true]:text-indigo-700"
                    >
                      <div className="flex items-center gap-2.5">
                        <Sliders className="h-4 w-4 shrink-0 opacity-80" />
                        <span>Abrir Catálogos</span>
                      </div>
                      <CornerDownLeft className="h-3.5 w-3.5 opacity-40" />
                    </Command.Item>
                  )}

                  {permissions.canOpenCeoAdmin && (
                    <Command.Item
                      value="Abrir Admin CEO usuarios firmas bitácora auditoría"
                      onSelect={() => runAction(onOpenCeoAdmin)}
                      className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 cursor-pointer select-none data-[selected=true]:bg-indigo-50 data-[selected=true]:text-indigo-700"
                    >
                      <div className="flex items-center gap-2.5">
                        <ShieldCheck className="h-4 w-4 shrink-0 opacity-80" />
                        <span>Abrir Admin CEO</span>
                      </div>
                      <div className="flex items-center gap-2">
                        {pendingRequestsCount > 0 && (
                          <span className="rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                            {pendingRequestsCount}
                          </span>
                        )}
                        <CornerDownLeft className="h-3.5 w-3.5 opacity-40" />
                      </div>
                    </Command.Item>
                  )}
                </Command.Group>
              )}
            </Command.List>
          </Command>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
