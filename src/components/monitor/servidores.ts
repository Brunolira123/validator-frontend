import { compararVersoes, situacaoAtualizacao, updaterSemContato } from '../../versaoAgente';
import type { ClienteListaResponse } from '../../types/api';

/** Sem contato: o agente calou (OFFLINE) ou nunca se conectou. */
export const semContato = (c: ClienteListaResponse) => c.situacao === 'OFFLINE' || !c.ultimoContato;
export const dockerIndisponivel = (c: ClienteListaResponse) => c.ambiente?.dockerDisponivel === false;
export const comParado = (c: ClienteListaResponse) => !!c.ambiente?.dockerDisponivel && c.ambiente.parados > 0;
export const falhaAtualizacao = (c: ClienteListaResponse) => situacaoAtualizacao(c) === 'FALHA';
export const agenteDesatualizado = (c: ClienteListaResponse, referencia: string | null | undefined) =>
  !!referencia && !!c.versaoAgente && compararVersoes(c.versaoAgente, referencia) < 0;

export type CorServidor = 'vermelho' | 'ambar' | 'cinza' | 'verde';

/**
 * Bolinha da linha. Sem contato vem antes de tudo: a foto do ambiente e o updater estão velhos e não dizem
 * como o servidor está agora. Depois: container parado ou Docker fora; agente desatualizado, falha na
 * atualização ou updater ausente/calado.
 */
export function corServidor(c: ClienteListaResponse, referencia: string | null | undefined): CorServidor {
  if (semContato(c)) return 'cinza';
  if (comParado(c) || dockerIndisponivel(c)) return 'vermelho';
  if (agenteDesatualizado(c, referencia) || falhaAtualizacao(c) || !c.updater || updaterSemContato(c.updater)) {
    return 'ambar';
  }
  return 'verde';
}

export const ordemCor: Record<CorServidor, number> = { vermelho: 0, ambar: 1, cinza: 2, verde: 3 };

export const classeBolinha: Record<CorServidor, string> = {
  vermelho: 'bg-red-500',
  ambar: 'bg-amber-500',
  cinza: 'bg-neutral-400',
  verde: 'bg-green-500',
};

export const rotuloCor: Record<CorServidor, string> = {
  vermelho: 'Problema no servidor',
  ambar: 'Atenção no agente ou no updater',
  cinza: 'Sem contato',
  verde: 'Tudo certo',
};

/** Chips-filtro da tela (um por vez, guardado em ?filtro=). */
export const filtrosServidor = [
  { chave: 'parado', rotulo: 'com container parado', tom: 'vermelho', teste: (c: ClienteListaResponse) => comParado(c) },
  { chave: 'desatualizado', rotulo: 'agente desatualizado', tom: 'ambar', teste: agenteDesatualizado },
  { chave: 'falha-atualizacao', rotulo: 'falha na atualização', tom: 'vermelho', teste: (c: ClienteListaResponse) => falhaAtualizacao(c) },
  { chave: 'updater', rotulo: 'updater sem contato', tom: 'neutro', teste: (c: ClienteListaResponse) => updaterSemContato(c.updater) },
  { chave: 'docker', rotulo: 'Docker indisponível', tom: 'neutro', teste: (c: ClienteListaResponse) => dockerIndisponivel(c) },
] as const;

export type ChaveFiltroServidor = (typeof filtrosServidor)[number]['chave'];
