import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Lock, LockOpen, Search } from 'lucide-react';
import { tiApi } from '../../api/ti';
import { formatarData } from '../../labels';
import { Drawer } from '../Drawer';
import type { EquipamentoTi, FichaEquipamentoTi, StatusEquipamento, VolumeTi } from '../../types/ti';
import { chavesTi, corUso, retryTi, formatarColeta, formatarMb, normalizar, rotuloStatus, seloStatus, STALE_TI } from './comum';
import { BarraUso, Bolinha, Carregando, ErroTi, FaixaGlpiFora, UltimaColeta } from './Partes';

interface Props {
  /** O item da lista: o cabeçalho aparece na hora, enquanto a ficha carrega. */
  equipamento: EquipamentoTi | null;
  onClose: () => void;
}

/** Ficha do computador. Tela cheia no celular, painel lateral a partir de `sm`. */
export function FichaEquipamento({ equipamento, onClose }: Props) {
  return (
    <Drawer open={!!equipamento} onClose={onClose} title={equipamento?.nome ?? 'Equipamento'}>
      {/* key: trocar de PC zera a busca e o "mostrar do sistema" */}
      {equipamento && <Conteudo key={equipamento.id} resumo={equipamento} />}
    </Drawer>
  );
}

function Conteudo({ resumo }: { resumo: EquipamentoTi }) {
  const [incluirSistema, setIncluirSistema] = useState(false);
  const { data: ficha, isLoading, error, isPlaceholderData } = useQuery({
    queryKey: chavesTi.ficha(resumo.id, incluirSistema),
    queryFn: () => tiApi.ficha(resumo.id, incluirSistema),
    staleTime: STALE_TI,
    retry: retryTi,
    // Ao pedir os do sistema, a ficha atual fica na tela até a nova chegar
    placeholderData: (anterior) => anterior,
  });
  const e = ficha ?? resumo;

  return (
    <div className="space-y-6">
      <Cabecalho e={e} />
      {ficha && <FaixaGlpiFora fonteDisponivel={ficha.fonteDisponivel} atualizadoEm={ficha.atualizadoEm} />}
      <Alertas e={e} />

      {isLoading && <Carregando texto="Carregando a ficha..." />}
      {error && <ErroTi erro={error} fallback="Erro ao carregar a ficha" />}

      {ficha && (
        <>
          <Hardware f={ficha} />
          <Volumes discos={ficha.discos} />
          <SistemaRede f={ficha} />
          <Aquisicao f={ficha} />
          <Softwares
            f={ficha}
            incluirSistema={incluirSistema}
            carregando={isPlaceholderData}
            onIncluirSistema={setIncluirSistema}
          />
        </>
      )}
    </div>
  );
}

function Secao({ titulo, children, extra }: { titulo: string; children: ReactNode; extra?: ReactNode }) {
  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-neutral-900">{titulo}</h3>
        {extra}
      </div>
      {children}
    </section>
  );
}

/** Linha rótulo/valor; some sem valor. */
function Linha({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  if (children == null || children === '' || children === false) return null;
  return (
    <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-x-3 py-1 text-sm">
      <dt className="text-neutral-500">{rotulo}</dt>
      <dd className="text-neutral-900 break-words">{children}</dd>
    </div>
  );
}

function Vazio({ children }: { children: ReactNode }) {
  return <p className="text-sm text-neutral-500">{children}</p>;
}

function Cabecalho({ e }: { e: EquipamentoTi }) {
  const modelo = [e.fabricante, e.modelo].filter(Boolean).join(' ');
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <StatusSelo status={e.status} />
        {e.tipo && <span className="text-xs text-neutral-500">{e.tipo}</span>}
      </div>
      <p className="mt-2 text-base font-semibold text-neutral-900">
        {e.usuario ?? <span className="font-normal text-neutral-500">Sem usuário</span>}
        {e.usuario && e.usuarioOrigem === 'LOGADO' && (
          <span className="ml-1 text-sm font-normal text-neutral-500" title="Quem estava logado na última coleta do agente">
            (logado)
          </span>
        )}
      </p>
      <dl className="mt-2">
        <Linha rotulo="Modelo">{modelo || null}</Linha>
        <Linha rotulo="Série">{e.serie && <span className="font-mono">{e.serie}</span>}</Linha>
        <Linha rotulo="Patrimônio">
          {e.patrimonio ? <span className="font-mono">{e.patrimonio}</span> : <span className="text-amber-700">não cadastrado</span>}
        </Linha>
        <Linha rotulo="Local">{e.local}</Linha>
        <Linha rotulo="Última coleta">
          <UltimaColeta quando={e.ultimaColeta} />
          {e.ultimaColeta && <span className="text-neutral-500"> · {formatarColeta(e.ultimaColeta)}</span>}
        </Linha>
        <Linha rotulo="Último boot">{e.ultimoBoot && formatarColeta(e.ultimoBoot)}</Linha>
      </dl>
    </div>
  );
}

function StatusSelo({ status }: { status: StatusEquipamento }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${seloStatus[status]}`}>
      <Bolinha status={status} className="h-2 w-2" />
      {rotuloStatus[status]}
    </span>
  );
}

function Alertas({ e }: { e: EquipamentoTi }) {
  if (e.alertas.length === 0) return null;
  return (
    <Secao titulo="Alertas">
      <ul className="space-y-1.5">
        {e.alertas.map((a) => (
          <li
            key={`${a.tipo}-${a.mensagem}`}
            className={`rounded-lg border px-3 py-2 text-sm ${
              a.nivel === 'PROBLEMA' ? 'border-red-200 bg-red-50 text-red-800' : 'border-amber-200 bg-amber-50 text-amber-900'
            }`}
          >
            {a.mensagem}
          </li>
        ))}
      </ul>
    </Secao>
  );
}

function Hardware({ f }: { f: FichaEquipamentoTi }) {
  const h = f.hardware;
  const cpu = h?.processador;
  const mem = h?.memoria;
  const bat = h?.bateria;
  const pentes = mem?.pentes ?? [];
  const discos = h?.discosFisicos ?? [];
  if (!cpu?.modelo && !mem?.totalMb && discos.length === 0 && !bat) {
    return (
      <Secao titulo="Hardware">
        <Vazio>O agente ainda não mandou o hardware.</Vazio>
      </Secao>
    );
  }
  return (
    <Secao titulo="Hardware">
      <dl>
        <Linha rotulo="Processador">
          {cpu?.modelo && (
            <>
              {cpu.modelo}
              {(cpu.nucleos || cpu.frequenciaMhz) && (
                <span className="block text-xs text-neutral-500">
                  {[
                    cpu.nucleos && `${cpu.nucleos} núcleos`,
                    cpu.frequenciaMhz && `${(cpu.frequenciaMhz / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} GHz`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              )}
            </>
          )}
        </Linha>
        <Linha rotulo="Memória">
          {mem?.totalMb != null && (
            <>
              {formatarMb(mem.totalMb)}
              {pentes.length > 0 && (
                <ul className="mt-0.5 text-xs text-neutral-500">
                  {pentes.map((p, i) => (
                    <li key={i}>
                      {formatarMb(p.tamanhoMb)}
                      {p.tipo && ` · ${p.tipo}`}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </Linha>
        <Linha rotulo={discos.length > 1 ? 'Discos físicos' : 'Disco físico'}>
          {discos.length > 0 && (
            <ul>
              {discos.map((d, i) => (
                <li key={i}>
                  {formatarMb(d.capacidadeMb)}
                  {d.modelo && <span className="text-neutral-500"> · {d.modelo}</span>}
                </li>
              ))}
            </ul>
          )}
        </Linha>
        <Linha rotulo="Bateria">
          {bat && (
            <>
              {bat.modelo ?? 'Bateria'}
              <span className="block text-xs text-neutral-500">
                {[
                  bat.capacidadeRealMwh != null && `${bat.capacidadeRealMwh.toLocaleString('pt-BR')} mWh reais`,
                  bat.fabricadaEm && `fabricada em ${formatarData(bat.fabricadaEm)}`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </>
          )}
        </Linha>
      </dl>
    </Secao>
  );
}

function Volumes({ discos }: { discos: VolumeTi[] }) {
  return (
    <Secao titulo="Volumes">
      {discos.length === 0 ? (
        <Vazio>Nenhum volume informado.</Vazio>
      ) : (
        <ul className="space-y-3">
          {discos.map((v, i) => (
            <Volume key={`${v.nome}-${v.pontoMontagem}-${i}`} v={v} />
          ))}
        </ul>
      )}
    </Secao>
  );
}

function Volume({ v }: { v: VolumeTi }) {
  const cinza = !v.monitorado;
  const rotulo = v.pontoMontagem ?? v.nome ?? 'Volume';
  const pct = v.usoPct;
  const usado = v.totalMb != null && v.livreMb != null ? v.totalMb - v.livreMb : null;
  return (
    <li className={cinza ? 'text-neutral-400' : ''}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <span className={`font-semibold ${cinza ? 'text-neutral-500' : 'text-neutral-900'}`}>{rotulo}</span>
        {v.nome && v.pontoMontagem && v.nome !== v.pontoMontagem && <span className="text-xs truncate">{v.nome}</span>}
        {v.sistemaArquivos && <span className="text-xs">{v.sistemaArquivos}</span>}
        <Cripto v={v} />
        {cinza && <span className="text-xs italic">não monitorado</span>}
        {pct != null && (
          <span className={`ml-auto text-xs font-semibold tabular-nums ${cinza ? '' : corUso(pct).texto}`}>{pct}%</span>
        )}
      </div>
      {pct != null && <BarraUso pct={pct} cinza={cinza} className="mt-1" />}
      {v.totalMb != null && (
        <p className="mt-0.5 text-xs tabular-nums text-neutral-500">
          {usado != null ? `${formatarMb(usado)} de ${formatarMb(v.totalMb)}` : formatarMb(v.totalMb)}
          {v.livreMb != null && ` · ${formatarMb(v.livreMb)} livres`}
        </p>
      )}
    </li>
  );
}

function Cripto({ v }: { v: VolumeTi }) {
  const c = v.criptografia;
  if (!c?.status) return null;
  const nome = c.ferramenta ?? 'BitLocker';
  if (c.status === 'NAO_CRIPTOGRAFADO') {
    return (
      <span className="inline-flex items-center gap-1 rounded bg-neutral-100 px-1.5 py-0.5 text-xs text-neutral-600">
        <LockOpen size={12} aria-hidden="true" />
        sem {nome}
      </span>
    );
  }
  const parcial = c.status === 'PARCIAL';
  return (
    <span
      title={c.algoritmo ?? undefined}
      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-semibold ${
        parcial ? 'bg-amber-100 text-amber-800' : 'bg-green-100 text-green-800'
      }`}
    >
      <Lock size={12} aria-hidden="true" />
      {nome}
      {parcial && ' parcial'}
    </span>
  );
}

function SimNao({ valor, sim, nao }: { valor: boolean | null; sim: string; nao: string }) {
  if (valor == null) return <span className="text-xs text-neutral-400">{sim}: não informado</span>;
  return (
    <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${valor ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-700'}`}>
      {valor ? sim : nao}
    </span>
  );
}

function SistemaRede({ f }: { f: FichaEquipamentoTi }) {
  const so = f.sistemaOperacional;
  return (
    <>
      <Secao titulo="Sistema">
        {so?.nome ? (
          <dl>
            {/* "Microsoft Windows 11 Pro · 25H2 · build 26200.9974": só as partes que vieram (edicao costuma ser null) */}
            <Linha rotulo="Sistema">
              {[[so.nome, so.edicao].filter(Boolean).join(' '), so.versao, so.build && `build ${so.build}`]
                .filter(Boolean)
                .join(' · ')}
            </Linha>
            <Linha rotulo="Arquitetura">{so.arquitetura}</Linha>
            <Linha rotulo="Kernel">{so.kernel}</Linha>
            <Linha rotulo="Instalado em">{so.instaladoEm && formatarData(so.instaladoEm)}</Linha>
          </dl>
        ) : (
          <Vazio>{f.sistema ?? 'Sistema não informado.'}</Vazio>
        )}
      </Secao>

      <Secao titulo="Antivírus">
        {f.antivirus.length === 0 ? (
          <Vazio>Nenhum antivírus informado pelo agente.</Vazio>
        ) : (
          <ul className="space-y-2">
            {f.antivirus.map((a, i) => (
              <li key={i} className="text-sm">
                <p className="text-neutral-900">
                  {a.nome ?? 'Antivírus'}
                  {a.versao && <span className="text-neutral-500"> {a.versao}</span>}
                </p>
                <p className="mt-1 flex flex-wrap gap-1.5">
                  <SimNao valor={a.ativo} sim="ativo" nao="inativo" />
                  <SimNao valor={a.atualizado} sim="atualizado" nao="desatualizado" />
                </p>
              </li>
            ))}
          </ul>
        )}
      </Secao>

      <Secao titulo="Rede">
        {f.rede.length === 0 ? (
          <Vazio>Nenhuma interface informada.</Vazio>
        ) : (
          <ul className="space-y-2">
            {f.rede.map((r, i) => (
              <li key={i} className="text-sm">
                <p className="text-neutral-900 break-words">
                  {r.nome ?? 'Interface'}
                  {r.tipo && <span className="text-neutral-500"> · {r.tipo}</span>}
                </p>
                <p className="text-xs text-neutral-500 font-mono break-all">
                  {[r.mac, ...r.ips].filter(Boolean).join(' · ') || '—'}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Secao>
    </>
  );
}

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

function Aquisicao({ f }: { f: FichaEquipamentoTi }) {
  const a = f.aquisicao;
  const vazia =
    !a || (!a.dataCompra && !a.fornecedor && !a.notaFiscal && a.valor == null && !a.garantiaAte && !a.garantiaVitalicia);
  return (
    <Secao titulo="Aquisição">
      {vazia ? (
        <p className="rounded-lg border border-dashed border-neutral-300 px-3 py-2.5 text-sm text-neutral-600">
          Patrimônio não cadastrado. Cadastre no GLPI.
        </p>
      ) : (
        <dl>
          <Linha rotulo="Compra">{a.dataCompra && formatarData(a.dataCompra)}</Linha>
          <Linha rotulo="Fornecedor">{a.fornecedor}</Linha>
          <Linha rotulo="Nota fiscal">{a.notaFiscal}</Linha>
          <Linha rotulo="Valor">{a.valor != null && moeda.format(a.valor)}</Linha>
          <Linha rotulo="Garantia">
            {a.garantiaVitalicia ? 'vitalícia' : a.garantiaAte ? `até ${formatarData(a.garantiaAte)}` : null}
          </Linha>
        </dl>
      )}
    </Secao>
  );
}

function Softwares({
  f,
  incluirSistema,
  carregando,
  onIncluirSistema,
}: {
  f: FichaEquipamentoTi;
  incluirSistema: boolean;
  carregando: boolean;
  onIncluirSistema: (v: boolean) => void;
}) {
  const [busca, setBusca] = useState('');
  const termo = normalizar(busca.trim());
  const lista = [...f.softwares]
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    .filter((s) => !termo || normalizar(s.nome).includes(termo));
  const total = f.softwares.length;

  return (
    <Secao
      titulo="Softwares"
      extra={
        <span className="text-xs text-neutral-500 tabular-nums">
          {termo ? `${lista.length} de ${total}` : `${total} ${total === 1 ? 'programa' : 'programas'}`}
        </span>
      }
    >
      <div className="relative mb-2">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" aria-hidden="true" />
        <input
          type="search"
          value={busca}
          onChange={(ev) => setBusca(ev.target.value)}
          placeholder="Buscar programa"
          aria-label="Buscar programa nesta máquina"
          className="w-full min-h-11 md:min-h-9 rounded-lg border border-neutral-300 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-vr-500"
        />
      </div>
      {lista.length === 0 ? (
        <Vazio>{termo ? 'Nenhum programa com esse nome.' : 'Nenhum programa informado.'}</Vazio>
      ) : (
        <ul className={`divide-y divide-neutral-100 rounded-lg border border-neutral-200 ${carregando ? 'opacity-60' : ''}`}>
          {lista.map((s, i) => (
            <li key={`${s.nome}-${s.versao}-${i}`} className="flex items-baseline justify-between gap-3 px-3 py-1.5 text-sm">
              <span className="min-w-0 break-words text-neutral-900">{s.nome}</span>
              <span className="shrink-0 font-mono text-xs text-neutral-500">{s.versao ?? ''}</span>
            </li>
          ))}
        </ul>
      )}
      {!incluirSistema && f.softwaresOcultos > 0 && (
        <button
          type="button"
          onClick={() => onIncluirSistema(true)}
          className="mt-2 min-h-11 md:min-h-0 text-sm font-medium text-vr-700 hover:underline"
        >
          mostrar {f.softwaresOcultos} do sistema
        </button>
      )}
      {incluirSistema && (
        <button
          type="button"
          onClick={() => onIncluirSistema(false)}
          disabled={carregando}
          className="mt-2 min-h-11 md:min-h-0 text-sm font-medium text-vr-700 hover:underline disabled:opacity-50"
        >
          {carregando ? 'Carregando os do sistema...' : 'ocultar os do sistema'}
        </button>
      )}
    </Secao>
  );
}
