import React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '../lib/cn';
import type { DialogSize } from './Modal';

export interface DrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
  size?: DialogSize;
  side?: 'right' | 'left';
  children: React.ReactNode;
  className?: string;
}

const DRAWER_SIZE_CLASSES: Record<DialogSize, string> = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-xl',
  xl: 'max-w-2xl',
  '2xl': 'max-w-4xl',
  full: 'max-w-5xl'
};

export function Drawer({
  open,
  onOpenChange,
  title,
  description,
  headerActions,
  footer,
  size = 'lg',
  side = 'right',
  children,
  className
}: DrawerProps) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="no-print fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px]" />
        <DialogPrimitive.Content
          className={cn(
            'no-print fixed inset-y-0 z-50 w-full flex flex-col bg-white shadow-2xl border-slate-200 focus:outline-none',
            side === 'right' ? 'right-0 border-l' : 'left-0 border-r',
            DRAWER_SIZE_CLASSES[size],
            className
          )}
        >
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 shrink-0">
            <div className="min-w-0">
              <DialogPrimitive.Title className="text-sm font-semibold text-slate-900 tracking-tight truncate">
                {title}
              </DialogPrimitive.Title>
              {description ? (
                <DialogPrimitive.Description className="text-xs text-slate-500 mt-0.5">
                  {description}
                </DialogPrimitive.Description>
              ) : (
                <DialogPrimitive.Description className="sr-only">
                  Panel lateral de detalle
                </DialogPrimitive.Description>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {headerActions}
              <DialogPrimitive.Close
                aria-label="Cerrar panel"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <X className="h-4 w-4" />
              </DialogPrimitive.Close>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5">{children}</div>

          {footer && (
            <div className="border-t border-slate-200 bg-slate-50/70 px-5 py-3 flex items-center justify-end gap-2 shrink-0">
              {footer}
            </div>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
