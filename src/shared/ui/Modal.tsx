import React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '../lib/cn';

export type DialogSize = 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'full';

export interface ModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
  size?: DialogSize;
  children: React.ReactNode;
  className?: string;
}

const MODAL_SIZE_CLASSES: Record<DialogSize, string> = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
  '2xl': 'max-w-6xl',
  full: 'max-w-[1280px]'
};

export function Modal({
  open,
  onOpenChange,
  title,
  description,
  headerActions,
  footer,
  size = 'md',
  children,
  className
}: ModalProps) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="no-print fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px]" />
        <DialogPrimitive.Content
          className={cn(
            'no-print fixed left-1/2 top-1/2 z-50 w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2',
            'max-h-[90vh] flex flex-col overflow-hidden rounded-xl bg-white border border-slate-200 shadow-2xl',
            'focus:outline-none',
            MODAL_SIZE_CLASSES[size],
            className
          )}
        >
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 bg-white shrink-0">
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
                  Ventana de diálogo modal
                </DialogPrimitive.Description>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {headerActions}
              <DialogPrimitive.Close
                aria-label="Cerrar ventana"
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
