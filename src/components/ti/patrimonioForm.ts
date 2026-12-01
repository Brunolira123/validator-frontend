import { isAxiosError } from 'axios';
import { mensagemErro } from '../../api/erro';
import type { AquisicaoTi, FichaEquipamentoTi, PatrimonioRequest, PerifericoTi, ResponsavelTi, SlugItemTi, VinculoTi } from '../../types/ti';
import { slugDe } from './comum';
import { erroDocumento, soDigitos } from './documento';

/** O bem que o editor grava: computador, monitor, periférico ou impressora. */
export interface AlvoPatrimonio {
  tipo: SlugItemTi;
  id: number;
  nome: string;
  patrimonio: string | null;
  /** Null quando só o nome do estado é conhecido (periféricos): o select mostra o nome como "atual". */
  estadoId: number | null;
  estado: string | null;
  responsavel: ResponsavelTi | null;
  /** Responsável vindo do PC ligado: aparece como dica, não como o do item. */
  responsavelHerdado: boolean;
  aquisicao: AquisicaoTi | null;
  usuarioLogado?: string | null;
}

export function alvoDaFicha(f: FichaEquipamentoTi): AlvoPatrimonio {
  return {
    tipo: 'computador',
    id: f.id,
    nome: f.nome,
    patrimonio: f.patrimonio,
    estadoId: f.estadoId,
    estado: f.estado,
    responsavel: f.responsavel,
    responsavelHerdado: false,
    aquisicao: f.aquisicao,
    usuarioLogado: f.usuarioLogado,
  };
}

export function alvoDoPeriferico(p: PerifericoTi): AlvoPatrimonio {
  return {
    tipo: slugDe[p.itemtype],
    id: p.id,
    nome: p.nome,
    patrimonio: p.patrimonio,
    estadoId: null,
    estado: p.estado,
    responsavel: p.responsavel,
    responsavelHerdado: p.responsavelHerdado,
    aquisicao: p.aquisicao,
  };
}

/** O formulário trabalha com texto; vazio vira null na hora de comparar e de enviar. */
export interface FormPatrimonio {
  patrimonio: string;
  estadoId: string;
  responsavel: string;
  responsavelDesde: string;
  responsavelObservacao: string;
  responsavelVinculo: VinculoTi | '';
  /** Só os dígitos do documento novo; o atual nunca vem completo do backend. */
  responsavelDocumento: string;
  /** O documento atual, mascarado (só leitura). */
  documentoAtual: string | null;
  documentoTipo: string | null;
  /** false: mostra o atual com o botão "Alterar" e não envia nada. true: o campo vale (vazio apaga). */
  alterandoDocumento: boolean;
  dataCompra: string;
  fornecedor: string;
  notaFiscal: string;
  valor: number | null;
  garantiaInicio: string;
  garantiaMeses: string;
  garantiaVitalicia: boolean;
}

export type MudaForm = <K extends keyof FormPatrimonio>(k: K, v: FormPatrimonio[K]) => void;

export const formVazio: FormPatrimonio = {
  patrimonio: '',
  estadoId: '',
  responsavel: '',
  responsavelDesde: '',
  responsavelObservacao: '',
  responsavelVinculo: '',
  responsavelDocumento: '',
  documentoAtual: null,
  documentoTipo: null,
  alterandoDocumento: true,
  dataCompra: '',
  fornecedor: '',
  notaFiscal: '',
  valor: null,
  garantiaInicio: '',
  garantiaMeses: '',
  garantiaVitalicia: false,
};

export function doAlvo(alvo: AlvoPatrimonio): FormPatrimonio {
  const a = alvo.aquisicao;
  const r = alvo.responsavelHerdado ? null : alvo.responsavel;
  return {
    patrimonio: alvo.patrimonio ?? '',
    estadoId: alvo.estadoId != null ? String(alvo.estadoId) : '',
    responsavel: r?.nome ?? '',
    responsavelDesde: r?.desde ?? '',
    responsavelObservacao: r?.observacao ?? '',
    responsavelVinculo: r?.vinculo ?? '',
    responsavelDocumento: '',
    documentoAtual: r?.documento ?? null,
    documentoTipo: r?.documentoTipo ?? null,
    alterandoDocumento: !r?.documento,
    dataCompra: a?.dataCompra ?? '',
    fornecedor: a?.fornecedor ?? '',
    notaFiscal: a?.notaFiscal ?? '',
    valor: a?.valor ?? null,
    garantiaInicio: a?.garantiaInicio ?? '',
    // Vitalícia pode vir como -1 meses; o formulário só mostra meses positivos
    garantiaMeses: a?.garantiaMeses && a.garantiaMeses > 0 ? String(a.garantiaMeses) : '',
    garantiaVitalicia: a?.garantiaVitalicia ?? false,
  };
}

const texto = (s: string) => (s.trim() === '' ? null : s.trim());
const inteiro = (s: string) => (s.trim() === '' ? null : Number(s));

/** Só o que mudou: ausente não muda no backend; campo esvaziado vai como null. */
export function diferencas(antes: FormPatrimonio, depois: FormPatrimonio): PatrimonioRequest {
  const corpo: PatrimonioRequest = {};
  const raiz = ['patrimonio', 'responsavel', 'responsavelDesde', 'responsavelObservacao'] as const;
  for (const c of raiz) if (texto(antes[c]) !== texto(depois[c])) corpo[c] = texto(depois[c]);
  if (inteiro(antes.estadoId) !== inteiro(depois.estadoId)) corpo.estadoId = inteiro(depois.estadoId);
  if (antes.responsavelVinculo !== depois.responsavelVinculo) corpo.responsavelVinculo = depois.responsavelVinculo || null;
  // O documento só vai se foi digitado um novo; campo aberto e vazio apaga o atual
  if (depois.alterandoDocumento) {
    const d = soDigitos(depois.responsavelDocumento);
    if (d) corpo.responsavelDocumento = d;
    else if (depois.documentoAtual) corpo.responsavelDocumento = null;
  }
  // Sem nome o backend apaga o responsável inteiro: os nulls dos outros campos sobram
  if (!texto(depois.responsavel)) {
    for (const c of ['responsavelDesde', 'responsavelObservacao', 'responsavelDocumento', 'responsavelVinculo'] as const) {
      if (c in corpo && corpo[c] == null) delete corpo[c];
    }
  }

  const aq: NonNullable<PatrimonioRequest['aquisicao']> = {};
  for (const c of ['dataCompra', 'fornecedor', 'notaFiscal', 'garantiaInicio'] as const) {
    if (texto(antes[c]) !== texto(depois[c])) aq[c] = texto(depois[c]);
  }
  if (antes.valor !== depois.valor) aq.valor = depois.valor;
  if (antes.garantiaVitalicia !== depois.garantiaVitalicia) aq.garantiaVitalicia = depois.garantiaVitalicia;
  // Vitalícia ignora os meses; ao desmarcar, os meses do formulário valem de novo
  const mesesAntes = antes.garantiaVitalicia ? null : inteiro(antes.garantiaMeses);
  const mesesDepois = depois.garantiaVitalicia ? null : inteiro(depois.garantiaMeses);
  if (!depois.garantiaVitalicia && (mesesAntes !== mesesDepois || antes.garantiaVitalicia)) aq.garantiaMeses = mesesDepois;
  if (Object.keys(aq).length > 0) corpo.aquisicao = aq;
  return corpo;
}

/**
 * O que impede salvar o responsável: documento inválido, ou vínculo/documento novos sem nome (apagar o nome apaga o
 * responsável inteiro, então o vínculo que já estava não conta). `tentou`: cobra o tamanho do documento.
 */
export function errosResponsavel(antes: FormPatrimonio, f: FormPatrimonio, tentou: boolean) {
  const documento = f.alterandoDocumento ? erroDocumento(f.responsavelDocumento, tentou) : null;
  const vinculoNovo = !!f.responsavelVinculo && f.responsavelVinculo !== antes.responsavelVinculo;
  const documentoNovo = f.alterandoDocumento && soDigitos(f.responsavelDocumento) !== '';
  const semNome = !texto(f.responsavel) && (vinculoNovo || documentoNovo);
  return {
    documento,
    nome: semNome ? 'Informe o nome junto com o vínculo ou o documento' : null,
  };
}

/** true se algo do responsável impede salvar (com o tamanho do documento cobrado). */
export function responsavelInvalido(antes: FormPatrimonio, f: FormPatrimonio) {
  const e = errosResponsavel(antes, f, true);
  return !!(e.documento || e.nome);
}

/** Leitura no GLPI (estados, fornecedores, tipos): o 403 traz a mensagem do backend, o 503 é o GLPI fora do ar. */
export function mensagemLeituraGlpi(e: unknown, fallback: string) {
  if (isAxiosError(e) && e.response?.status === 503) return 'GLPI fora do ar. Tente de novo em alguns minutos.';
  return mensagemErro(e, fallback);
}

/** 403 e 503 do GLPI com texto próprio; o resto, a mensagem do backend. */
export function mensagemGlpi(e: unknown, fallback: string) {
  if (isAxiosError(e) && e.response?.status === 403) {
    const msg = e.response.data?.mensagem;
    return `Falta permissão no GLPI para gravar este item.${msg ? ` ${msg}` : ''}`;
  }
  if (isAxiosError(e) && e.response?.status === 503) return 'GLPI fora do ar. Tente de novo em alguns minutos.';
  return mensagemErro(e, fallback);
}

export const campo =
  'w-full min-h-11 rounded-lg border border-neutral-300 bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-vr-500 disabled:bg-neutral-100 disabled:text-neutral-400';
