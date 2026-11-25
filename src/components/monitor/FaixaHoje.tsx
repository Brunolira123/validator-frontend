import { Card } from '../Card';
import type { ClienteListaResponse } from '../../types/api';

const hojeDiaMes = () => new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' }).format(new Date());

function Numero({ valor, rotulo, cor }: { valor: number; rotulo: string; cor: string }) {
  return (
    <div className="min-w-0 sm:border-l sm:border-neutral-200 sm:pl-5">
      <p className={`text-2xl sm:text-3xl font-bold tabular-nums ${cor}`}>{valor}</p>
      <p className="text-xs sm:text-sm text-neutral-500">{rotulo}</p>
    </div>
  );
}

/**
 * Rotina de hoje dos clientes ativos: quantos rodaram, com a barra OK / falha / sem execução. Antes das 07:30
 * (LIMITE_ROTINA) quem não rodou conta como "aguardando", em cinza claro; sem nenhuma execução ainda, um aviso
 * no lugar da barra.
 */
export function FaixaHoje({ clientes, aguardando }: { clientes: ClienteListaResponse[] | undefined; aguardando: boolean }) {
  const total = clientes?.length ?? 0;
  const comFalha = clientes?.filter((c) => c.hoje && !c.hoje.ok).length ?? 0;
  const ok = clientes?.filter((c) => c.hoje?.ok).length ?? 0;
  const semExecucao = total - comFalha - ok;
  const pct = (n: number) => (total ? `${(n / total) * 100}%` : '0%');
  const nadaAinda = aguardando && ok + comFalha === 0;

  return (
    <Card className="mb-6">
      <div className="grid grid-cols-3 gap-x-4 gap-y-4 sm:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))] sm:items-center">
        <div className="col-span-3 sm:col-span-1 min-w-0">
          <p className="text-sm text-neutral-500">Rotina de hoje · {hojeDiaMes()}</p>
          <p className="text-2xl sm:text-3xl font-bold text-neutral-900 tabular-nums">
            {clientes ? `${ok + comFalha} de ${total} clientes` : '—'}
          </p>
          {nadaAinda ? (
            <p className="mt-2 text-sm text-neutral-500">Rotina das 07:00 ainda não rodou</p>
          ) : (
            <div
              className={`mt-3 flex h-2.5 overflow-hidden rounded-full ${aguardando ? 'bg-neutral-100' : 'bg-neutral-200'}`}
              role="img"
              aria-label={`${ok} tudo certo, ${comFalha} com falha, ${semExecucao} ${aguardando ? 'aguardando a rotina' : 'sem execução hoje'}`}
            >
              <span className="bg-green-500" style={{ width: pct(ok) }} />
              <span className="bg-red-500" style={{ width: pct(comFalha) }} />
            </div>
          )}
        </div>
        <Numero valor={comFalha} rotulo="com falha em alguma loja" cor={comFalha ? 'text-red-600' : 'text-neutral-400'} />
        <Numero
          valor={semExecucao}
          rotulo={aguardando ? 'aguardando a rotina' : 'sem execução hoje'}
          cor={semExecucao && !aguardando ? 'text-neutral-700' : 'text-neutral-400'}
        />
        <Numero valor={ok} rotulo="tudo certo" cor="text-green-600" />
      </div>
    </Card>
  );
}
