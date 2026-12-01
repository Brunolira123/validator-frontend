import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface Props {
  title: string;
  onClose: () => void;
  size?: 'lg' | '2xl' | '4xl';
  children: ReactNode;
}

const sizes = {
  lg: 'sm:max-w-lg',
  '2xl': 'sm:max-w-2xl',
  '4xl': 'sm:max-w-4xl',
};

/**
 * Tela cheia no mobile, card centralizado a partir de `sm`. A linha de botões de quem usa leva a classe `acoes-modal`
 * para ficar presa no rodapé no mobile.
 */
/** Modais abertos, do mais antigo ao mais novo: o Esc fecha só o de cima (o cadastro aberto sobre o editor). */
const pilha: object[] = [];

export function Modal({ title, onClose, size = 'lg', children }: Props) {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    // Captura: se o modal estiver sobre o Drawer, o Esc fecha só o modal
    const eu = {};
    pilha.push(eu);
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      if (pilha[pilha.length - 1] === eu) onCloseRef.current();
    };
    document.addEventListener('keydown', handleEsc, true);
    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handleEsc, true);
      pilha.splice(pilha.indexOf(eu), 1);
      document.body.style.overflow = overflowAnterior;
    };
  }, []);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center sm:p-4">
      <div className="absolute inset-0 bg-neutral-950/50 animate-fade-in" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`relative bg-white w-full h-dvh sm:h-auto sm:max-h-[90vh] sm:rounded-2xl shadow-2xl flex flex-col motion-safe:animate-slide-up ${sizes[size]}`}
      >
        {/* No mobile o modal é tela cheia: o cabeçalho desce abaixo do notch */}
        <div className="flex items-center justify-between gap-2 pl-4 pr-2 py-1 pt-[max(0.25rem,env(safe-area-inset-top))] sm:pl-6 sm:pr-4 sm:py-3 border-b border-neutral-200">
          <h2 className="text-lg font-bold text-neutral-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="h-11 w-11 flex items-center justify-center rounded-lg text-neutral-400 hover:text-neutral-600 hover:bg-neutral-50 transition-colors"
          >
            <X size={20} />
          </button>
        </div>
        {/* corpo-modal + acoes-modal (index.css): no mobile os botões de ação ficam presos embaixo */}
        <div className="corpo-modal flex-1 overflow-y-auto overscroll-contain">{children}</div>
      </div>
    </div>
  );
}
