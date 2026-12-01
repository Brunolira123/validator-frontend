import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}

/** Tela cheia no mobile, painel lateral de 512px a partir de `sm`. */
export function Drawer({ open, onClose, title, children }: Props) {
  // Ref evita re-registrar o listener a cada render (onClose costuma ser arrow inline)
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('keydown', handleEsc);
    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handleEsc);
      document.body.style.overflow = overflowAnterior;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="absolute inset-0 bg-neutral-950/50 animate-fade-in"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative bg-white w-full sm:max-w-lg h-full overflow-y-auto shadow-2xl motion-safe:animate-slide-in-right"
      >
        <div className="sticky top-0 z-10 bg-white border-b border-neutral-200 pl-4 pr-2 py-1 pt-[max(0.25rem,env(safe-area-inset-top))] sm:pl-6 sm:pr-4 sm:py-3 flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-neutral-900 truncate">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="h-11 w-11 shrink-0 flex items-center justify-center rounded-lg text-neutral-400 hover:text-neutral-600 hover:bg-neutral-50 transition-colors"
          >
            <X size={20} />
          </button>
        </div>
        <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6">{children}</div>
      </div>
    </div>
  );
}
