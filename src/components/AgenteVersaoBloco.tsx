import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { monitorApi } from '../api/monitor';
import { mensagemErro } from '../api/erro';
import { Button } from './Button';
import { ErrorAlert } from './ErrorAlert';
import { Modal } from './Modal';
import { BadgeAtualizacao } from './BadgeAtualizacao';
import { toast } from '../stores/toastStore';
import { tempoDesde } from '../labels';
import { REGEX_VERSAO } from '../versaoAgente';
import { SeletorVersaoAgente } from './monitor/SeletorVersaoAgente';
import { falhasDaVersao, recarregarAgentes, temListaVersoes, textoFalhas, useVersoesAgente } from './monitor/versoesAgente';
import type { ClienteListaResponse, StatusAtualizacao } from '../types/api';

const statusAtualizacao: Record<StatusAtualizacao, { label: string; className: string }> = {
  ATUALIZADO: { label: 'Atualizado', className: 'text-green-700' },
  FALHOU: { label: 'Falhou', className: 'text-red-600' },
  ROLLBACK: { label: 'Rollback', className: 'text-red-600' },
};

function Linha({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-[11rem_1fr] gap-x-4 gap-y-0.5 py-2">
      <dt className="text-xs font-medium text-neutral-500 sm:text-sm sm:font-normal">{rotulo}</dt>
      <dd className="min-w-0 text-sm text-neutral-900 break-words">{children}</dd>
    </div>
  );
}

type AgenteCliente = Pick<
  ClienteListaResponse,
  'id' | 'nome' | 'versaoAgente' | 'versaoAlvoAgente' | 'piloto' | 'updater' | 'ultimaAtualizacao'
>;

/** Versão do agente, updater e atualização: só ADMIN e DIRETORIA (o backend também barra). */
export function AgenteVersaoBloco({ cliente }: { cliente: AgenteCliente }) {
  const queryClient = useQueryClient();
  const inputId = useId();
  const pilotoId = useId();
  // null = ainda não escolheu: vale a mais nova da lista
  const [versao, setVersao] = useState<string | null>(null);
  const [erroVersao, setErroVersao] = useState<string | null>(null);
  const [confirmarFalhas, setConfirmarFalhas] = useState(false);
  const { versaoAgente, versaoAlvoAgente, updater, ultimaAtualizacao: ultima } = cliente;

  const { data: versoes } = useVersoesAgente();
  const lista = temListaVersoes(versoes);
  const v = (versao ?? (lista ? (versoes?.maisNova ?? '') : '')).trim();
  const falhas = falhasDaVersao(versoes, v);

  // A lista única e a faixa de versão nova também mostram versão alvo e piloto
  const recarregar = () => recarregarAgentes(queryClient);

  const definir = useMutation({
    mutationFn: (v: string | null) => monitorApi.definirVersaoAlvo(cliente.id, v),
    onSuccess: (_, v) => {
      toast(v ? `Versão alvo ${v} definida para ${cliente.nome}.` : `Atualização cancelada em ${cliente.nome}.`);
      setVersao(null);
      setConfirmarFalhas(false);
      recarregar();
    },
  });

  const piloto = useMutation({
    mutationFn: (p: boolean) => monitorApi.definirPiloto(cliente.id, p),
    onSuccess: (_, p) => {
      toast(p ? `${cliente.nome} entrou no piloto.` : `${cliente.nome} saiu do piloto.`);
      recarregar();
    },
  });

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (!v) {
      setErroVersao('Escolha uma versão');
      return;
    }
    if (!REGEX_VERSAO.test(v)) {
      setErroVersao('Use o formato 2.4.1 ou 2.5.0-rc.1');
      return;
    }
    if (v === versaoAgente) {
      setErroVersao(`O agente já está na ${v}`);
      return;
    }
    setErroVersao(null);
    if (falhas > 0) setConfirmarFalhas(true);
    else definir.mutate(v);
  };

  const erro = definir.error ?? piloto.error;

  return (
    <section aria-labelledby={`${inputId}-titulo`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={`${inputId}-titulo`} className="text-base font-semibold text-neutral-900">
          Versão do agente
        </h3>
        <label htmlFor={pilotoId} className="inline-flex items-center gap-2 min-h-11 md:min-h-0 cursor-pointer select-none">
          <span className="text-sm text-neutral-700">Piloto</span>
          <button
            id={pilotoId}
            type="button"
            role="switch"
            aria-checked={cliente.piloto}
            disabled={piloto.isPending}
            onClick={() => piloto.mutate(!cliente.piloto)}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500 focus-visible:ring-offset-2 ${
              cliente.piloto ? 'bg-vr-600' : 'bg-neutral-300'
            }`}
          >
            <span
              aria-hidden="true"
              className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                cliente.piloto ? 'translate-x-5' : 'translate-x-0.5'
              }`}
            />
          </button>
        </label>
      </div>

      <dl className="mt-1 divide-y divide-neutral-100">
        <Linha rotulo="Versão atual">{versaoAgente ?? '—'}</Linha>
        <Linha rotulo="Versão alvo">
          {versaoAlvoAgente ? (
            <span className="inline-flex flex-wrap items-center gap-2">
              {versaoAlvoAgente}
              <BadgeAtualizacao cliente={cliente} semVersao />
            </span>
          ) : (
            <span className="text-neutral-500">Nenhuma</span>
          )}
        </Linha>
        <Linha rotulo="Updater">
          {updater ? (
            <>
              Instalado{updater.versao && <span className="text-neutral-500"> · {updater.versao}</span>}
              <span className="block text-xs text-neutral-500">Último contato {tempoDesde(updater.ultimoContato)}</span>
            </>
          ) : (
            <span className="text-neutral-500">Não instalado</span>
          )}
        </Linha>
        <Linha rotulo="Última atualização">
          {ultima ? (
            <>
              <span className={`font-medium ${statusAtualizacao[ultima.status].className}`}>
                {statusAtualizacao[ultima.status].label}
              </span>{' '}
              <span className="tabular-nums">
                {ultima.versaoAnterior ?? '?'} → {ultima.versaoAlvo}
              </span>
              <span className="text-neutral-500"> · {tempoDesde(ultima.em)}</span>
              {ultima.detalhe && <span className="block text-xs text-neutral-500">{ultima.detalhe}</span>}
            </>
          ) : (
            <span className="text-neutral-500">Nenhuma</span>
          )}
        </Linha>
      </dl>

      <form onSubmit={enviar} noValidate className="mt-3 space-y-3">
        <SeletorVersaoAgente
          label="Nova versão alvo"
          value={v}
          onChange={(nova) => {
            setVersao(nova);
            setErroVersao(null);
          }}
          error={erroVersao}
          versaoAtual={versaoAgente}
        />
        <div className="flex flex-col sm:flex-row gap-2">
          <Button type="submit" variant="secondary" loading={definir.isPending && definir.variables != null}>
            Definir versão
          </Button>
          {versaoAlvoAgente && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => definir.mutate(null)}
              loading={definir.isPending && definir.variables == null}
              className="sm:ml-auto"
            >
              Cancelar atualização
            </Button>
          )}
        </div>
      </form>

      {confirmarFalhas && (
        <Modal title="Versão com falhas" onClose={() => setConfirmarFalhas(false)}>
          <div className="p-4 sm:p-6 space-y-4">
            <p className="text-sm text-neutral-700">
              <span className="font-semibold tabular-nums">{v}</span>: {textoFalhas(falhas)}
            </p>
            {definir.error && <ErrorAlert>{mensagemErro(definir.error, 'Erro ao definir a versão alvo')}</ErrorAlert>}
            <div className="acoes-modal flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <Button variant="secondary" onClick={() => setConfirmarFalhas(false)}>
                Cancelar
              </Button>
              <Button variant="danger" loading={definir.isPending} onClick={() => definir.mutate(v)}>
                Continuar
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {erro && (
        <div className="mt-3">
          <ErrorAlert>{mensagemErro(erro, 'Erro ao alterar o agente')}</ErrorAlert>
        </div>
      )}
    </section>
  );
}
