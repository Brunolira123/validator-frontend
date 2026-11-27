import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { ChevronRight, PackageSearch, Search } from 'lucide-react';
import { tiApi } from '../../api/ti';
import { Card } from '../../components/Card';
import { FichaEquipamento } from '../../components/ti/FichaEquipamento';
import { Carregando, ErroTi, FaixaGlpiFora } from '../../components/ti/Partes';
import { chavesTi, retryTi, STALE_TI, useEquipamentosTi } from '../../components/ti/comum';
import type { EquipamentoTi, OcorrenciaSoftwareTi } from '../../types/ti';

const MINIMO = 2;

/** TI Interna → Softwares: em quais PCs um programa está instalado. */
export default function TiSoftwares() {
  const [params, setParams] = useSearchParams();
  const [texto, setTexto] = useState(params.get('q') ?? '');
  const [incluirSistema, setIncluirSistema] = useState(params.get('sistema') === '1');
  const [aberto, setAberto] = useState<EquipamentoTi | null>(null);
  // A ficha abre com o cabeçalho do item da lista (que já costuma estar em cache)
  const lista = useEquipamentosTi();

  // Debounce de 300 ms: a busca só muda quando a pessoa para de digitar
  const [busca, setBusca] = useState(texto.trim());
  useEffect(() => {
    const t = setTimeout(() => setBusca(texto.trim()), 300);
    return () => clearTimeout(t);
  }, [texto]);

  // A URL guarda a busca (para voltar a ela); só regrava quando muda, senão entra em loop
  useEffect(() => {
    const desejado = new URLSearchParams();
    if (busca) desejado.set('q', busca);
    if (incluirSistema) desejado.set('sistema', '1');
    if (desejado.toString() !== params.toString()) setParams(desejado, { replace: true });
  }, [busca, incluirSistema, params, setParams]);

  const valida = busca.length >= MINIMO;
  const { data, isFetching, error } = useQuery({
    queryKey: chavesTi.softwares(busca, incluirSistema),
    queryFn: () => tiApi.softwares(busca, incluirSistema),
    enabled: valida,
    staleTime: STALE_TI,
    retry: retryTi,
    placeholderData: keepPreviousData,
  });
  const resultado = valida ? data : undefined;

  const abrir = (o: OcorrenciaSoftwareTi) => {
    const item = lista.data?.itens.find((e) => e.id === o.equipamentoId);
    // Sem a lista (ou PC que saiu dela): a ficha abre com o mínimo e completa ao carregar
    setAberto(
      item ?? {
        id: o.equipamentoId,
        nome: o.equipamento,
        usuario: o.usuario,
        usuarioOrigem: null,
        tipo: null,
        fabricante: null,
        modelo: null,
        serie: null,
        patrimonio: null,
        local: null,
        ultimaColeta: null,
        ultimoBoot: null,
        sistema: null,
        discoUsoPct: null,
        garantiaAte: null,
        status: 'OK',
        alertas: [],
      },
    );
  };

  return (
    <div className="min-w-0">
      <div className="mb-5">
        <h1 className="text-2xl font-bold text-neutral-900">Softwares</h1>
        <p className="mt-1 text-sm text-neutral-500">Em quais computadores um programa está instalado</p>
      </div>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative sm:w-96">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" aria-hidden="true" />
          <input
            type="search"
            value={texto}
            onChange={(ev) => setTexto(ev.target.value)}
            placeholder="Ex.: AnyDesk, Office, Chrome"
            aria-label="Buscar programa"
            autoFocus
            className="w-full min-h-11 rounded-lg border border-neutral-300 bg-white pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-vr-500"
          />
        </div>
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-neutral-700">
          <input
            type="checkbox"
            checked={incluirSistema}
            onChange={(ev) => setIncluirSistema(ev.target.checked)}
            className="h-4 w-4 rounded border-neutral-300 text-vr-600 focus:ring-vr-500"
          />
          Incluir componentes do sistema
        </label>
      </div>

      {resultado && <FaixaGlpiFora fonteDisponivel={resultado.fonteDisponivel} atualizadoEm={resultado.atualizadoEm} />}

      {!valida && (
        <Card>
          <div className="py-8 text-center">
            <PackageSearch size={32} className="mx-auto text-neutral-300" aria-hidden="true" />
            <p className="mt-3 text-neutral-500">
              {texto.trim().length > 0 ? `Digite pelo menos ${MINIMO} letras.` : 'Digite o nome de um programa para ver onde ele está.'}
            </p>
          </div>
        </Card>
      )}

      {valida && !resultado && isFetching && <Carregando texto="Buscando..." />}
      {valida && error && <ErroTi erro={error} fallback="Erro ao buscar os softwares" />}

      {resultado && resultado.itens.length === 0 && (
        <Card>
          <p className="py-8 text-center text-neutral-500">
            Nenhum computador com “{busca}”{incluirSistema ? '' : ' (fora os componentes do sistema)'}.
          </p>
        </Card>
      )}

      {resultado && resultado.itens.length > 0 && (
        <div className={isFetching ? 'opacity-60 transition-opacity' : ''}>
          <Resultado itens={resultado.itens} onAbrir={abrir} />
        </div>
      )}

      <FichaEquipamento equipamento={aberto} onClose={() => setAberto(null)} />
    </div>
  );
}

function Resultado({ itens, onAbrir }: { itens: OcorrenciaSoftwareTi[]; onAbrir: (o: OcorrenciaSoftwareTi) => void }) {
  // Total por programa: "AnyDesk em 3 PCs"
  const porSoftware = new Map<string, Set<number>>();
  for (const o of itens) {
    const pcs = porSoftware.get(o.software) ?? new Set<number>();
    pcs.add(o.equipamentoId);
    porSoftware.set(o.software, pcs);
  }
  const totais = [...porSoftware.entries()]
    .map(([nome, pcs]) => ({ nome, pcs: pcs.size }))
    .sort((a, b) => b.pcs - a.pcs || a.nome.localeCompare(b.nome, 'pt-BR'));

  const porPc = new Map<number, OcorrenciaSoftwareTi[]>();
  for (const o of itens) porPc.set(o.equipamentoId, [...(porPc.get(o.equipamentoId) ?? []), o]);
  const grupos = [...porPc.values()].sort((a, b) => a[0].equipamento.localeCompare(b[0].equipamento, 'pt-BR'));

  return (
    <>
      <ul className="mb-4 flex flex-wrap gap-2" aria-label="Total por programa">
        {totais.map((t) => (
          <li key={t.nome} className="max-w-full rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-sm">
            <span className="font-semibold text-neutral-900 break-words">{t.nome}</span>
            <span className="text-neutral-600">
              {' '}em <span className="font-semibold tabular-nums">{t.pcs}</span> {t.pcs === 1 ? 'PC' : 'PCs'}
            </span>
          </li>
        ))}
      </ul>

      <ul className="space-y-2">
        {grupos.map((g) => (
          <li key={g[0].equipamentoId}>
            <button
              type="button"
              onClick={() => onAbrir(g[0])}
              className="w-full rounded-xl border border-neutral-200 bg-white p-3 text-left shadow-card transition-shadow hover:border-vr-300 hover:shadow-card-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500 sm:p-4"
            >
              <span className="flex items-center gap-2">
                <span className="min-w-0 flex-1">
                  <span className="font-semibold text-neutral-900">{g[0].equipamento}</span>
                  <span className="text-sm text-neutral-500"> · {g[0].usuario ?? 'sem usuário'}</span>
                </span>
                <ChevronRight size={18} className="shrink-0 text-neutral-300" aria-hidden="true" />
              </span>
              <span className="mt-1.5 block space-y-0.5">
                {g.map((o, i) => (
                  <span key={`${o.software}-${o.versao}-${i}`} className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0 break-words text-neutral-700">{o.software}</span>
                    <span className="shrink-0 font-mono text-xs text-neutral-500">{o.versao ?? '—'}</span>
                  </span>
                ))}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
