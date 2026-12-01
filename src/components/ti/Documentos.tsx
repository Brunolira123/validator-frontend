import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { FilePen, Loader2, QrCode } from 'lucide-react';
import { tiApi } from '../../api/ti';
import { mensagemErroBlob } from '../../api/projetos';
import { toast } from '../../stores/toastStore';
import type { ResponsavelTi, SlugItemTi } from '../../types/ti';
import { baixarArquivo, chavesTi, hojeIso, slugArquivo } from './comum';
import { motivoSemTermo } from './documento';

const botao =
  'inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-neutral-100 px-3 text-sm font-semibold text-neutral-800 hover:bg-neutral-200 md:min-h-8 focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-neutral-100';

/** Baixa um PDF do backend; o erro (400 com a mensagem no corpo Blob) vira toast. */
function usePdf(gerar: () => Promise<Blob>, nome: () => string, erro: string, depois?: () => void) {
  const [gerando, setGerando] = useState(false);
  const baixar = async () => {
    setGerando(true);
    try {
      baixarArquivo(await gerar(), nome());
      depois?.();
    } catch (e) {
      toast(await mensagemErroBlob(e, erro), 'erro');
    } finally {
      setGerando(false);
    }
  };
  return { gerando, baixar };
}

interface Item {
  tipo: SlugItemTi;
  id: number;
  nome: string;
}

/** Etiqueta com QR só deste item (a folha A4 sai com ele na primeira posição). */
export function BotaoEtiqueta({ tipo, id, nome }: Item) {
  const { gerando, baixar } = usePdf(
    () => tiApi.etiquetasPdf([{ tipo, id }]),
    () => `etiqueta-${slugArquivo(nome)}.pdf`,
    'Erro ao gerar a etiqueta',
  );
  return (
    <button type="button" onClick={baixar} disabled={gerando} className={botao}>
      {gerando ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <QrCode size={14} aria-hidden="true" />}
      Etiqueta
    </button>
  );
}

/**
 * Termo de responsabilidade em PDF. Sem responsável ou sem o vínculo dele o backend responde 400: o botão já fica
 * desabilitado, com a explicação no tooltip (no span, porque botão desabilitado não recebe o mouse) e no texto para
 * leitor de tela. Outro 400 do backend vira toast com a mensagem dele.
 */
export function BotaoTermo({ tipo, id, nome, responsavel }: Item & { responsavel: ResponsavelTi | null }) {
  const queryClient = useQueryClient();
  const { gerando, baixar } = usePdf(
    () => tiApi.termoPdf(tipo, id),
    () => `termo-${slugArquivo(nome)}-${hojeIso()}.pdf`,
    'Erro ao gerar o termo',
    // O termo gerado entra no histórico do item
    () => {
      queryClient.invalidateQueries({ queryKey: chavesTi.alteracoesItem(tipo, id) });
      if (tipo === 'computador') {
        queryClient.invalidateQueries({ queryKey: chavesTi.fichas(id) });
        queryClient.invalidateQueries({ queryKey: chavesTi.alteracoes(id) });
      }
    },
  );
  const motivo = motivoSemTermo(responsavel) ?? undefined;
  return (
    <span title={motivo} className="inline-flex">
      <button type="button" onClick={baixar} disabled={gerando || !!motivo} className={botao}>
        {gerando ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <FilePen size={14} aria-hidden="true" />}
        Termo de responsabilidade
        {motivo && <span className="sr-only">: {motivo}</span>}
      </button>
    </span>
  );
}
