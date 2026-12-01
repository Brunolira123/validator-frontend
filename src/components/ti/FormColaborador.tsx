import { useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { tiApi } from '../../api/ti';
import { mensagemErro } from '../../api/erro';
import { toast } from '../../stores/toastStore';
import { ErrorAlert } from '../ErrorAlert';
import { Modal } from '../Modal';
import type { ColaboradorRequest, ColaboradorTi, VinculoTi } from '../../types/ti';
import { invalidarBens, useDepartamentosTi } from './comum';
import { erroDocumento, formatarDocumento, rotuloVinculo, soDigitos, VINCULOS } from './documento';
import { Campo, RodapeForm } from './EditarPatrimonio';
import { campo } from './patrimonioForm';

interface Props {
  /** Null/ausente: novo colaborador. */
  colaborador?: ColaboradorTi | null;
  /** Para o "+ Novo colaborador" do editor: o nome que já foi digitado na busca. */
  nomeInicial?: string;
  onClose: () => void;
  onSalvo?: (c: ColaboradorTi) => void;
}

interface Form {
  nome: string;
  cargo: string;
  departamentoId: string;
  email: string;
  telefone: string;
  whatsapp: string;
  ramal: string;
  vinculo: VinculoTi | '';
  /** Só os dígitos do documento novo. */
  documento: string;
  /** false: o atual (mascarado) fica, só leitura. */
  alterandoDocumento: boolean;
  inicio: string;
  observacao: string;
}

const t = (s: string) => (s.trim() === '' ? null : s.trim());
const emailValido = (s: string) => !s.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());

/**
 * Cadastro do colaborador (POST novo, PUT substitui tudo). O documento volta sempre mascarado: no PUT ele só vai se for
 * digitado de novo, e o backend 1.14.0 apaga o documento que não vem. Por isso, quem tem documento precisa digitá-lo
 * para salvar (ou apagá-lo de propósito).
 */
export function FormColaborador({ colaborador, nomeInicial, onClose, onSalvo }: Props) {
  const ids = useId();
  const queryClient = useQueryClient();
  const departamentos = useDepartamentosTi();
  const c = colaborador ?? null;
  const temDocumento = !!c?.documento;
  const [f, setF] = useState<Form>(() => ({
    nome: c?.nome ?? nomeInicial ?? '',
    cargo: c?.cargo ?? '',
    departamentoId: c?.departamento?.id != null ? String(c.departamento.id) : '',
    email: c?.email ?? '',
    telefone: c?.telefone ?? '',
    whatsapp: c?.whatsapp ?? '',
    ramal: c?.ramal ?? '',
    vinculo: c?.vinculo ?? '',
    documento: '',
    alterandoDocumento: !temDocumento,
    inicio: c?.inicio ?? '',
    observacao: c?.observacao ?? '',
  }));
  const [tentou, setTentou] = useState(false);
  const [saiuDoDocumento, setSaiuDoDocumento] = useState(false);
  const muda = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));

  const faltaNome = !t(f.nome);
  const erroEmail = emailValido(f.email) ? null : 'E-mail inválido';
  const erroDoc = f.alterandoDocumento ? erroDocumento(f.documento, tentou || saiuDoDocumento) : null;
  // Editando, com documento e sem mexer nele: o PUT o apagaria (ver acima)
  const documentoPendente = !!c && temDocumento && !f.alterandoDocumento;
  const invalido = faltaNome || !!erroEmail || !!erroDocumento(f.documento, true) || documentoPendente;

  const salvar = useMutation({
    mutationFn: () => {
      const corpo: ColaboradorRequest = {
        nome: f.nome.trim(),
        cargo: t(f.cargo),
        departamentoId: f.departamentoId ? Number(f.departamentoId) : null,
        email: t(f.email),
        telefone: t(f.telefone),
        whatsapp: t(f.whatsapp),
        ramal: t(f.ramal),
        vinculo: f.vinculo || null,
        documento: soDigitos(f.documento) || null,
        inicio: f.inicio || null,
        observacao: t(f.observacao),
      };
      // O PUT substitui tudo: o ativo vai como está (desligar é outro fluxo)
      return c ? tiApi.atualizarColaborador(c.id, { ...corpo, ativo: c.ativo }) : tiApi.criarColaborador(corpo);
    },
    onSuccess: (salvo) => {
      // Departamento e vínculo mudam o que as telas de bens mostram
      invalidarBens(queryClient);
      queryClient.invalidateQueries({ queryKey: ['ti', 'resumo'] });
      toast(c ? 'Colaborador salvo' : `${salvo.nome} cadastrado`);
      onSalvo?.(salvo);
      onClose();
    },
  });

  const deptos = (departamentos.data ?? []).slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

  // Portal: abre por cima do editor de patrimônio, que já é um modal
  return createPortal(
    <Modal title={c ? `Editar · ${c.nome}` : 'Novo colaborador'} onClose={onClose} size="2xl">
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          // O portal não para o evento do React: sem isto o submit chega ao form do editor de patrimônio
          e.stopPropagation();
          setTentou(true);
          if (!invalido) salvar.mutate();
        }}
        className="flex min-h-full flex-col"
      >
        <div className="flex-1 space-y-4 p-4 sm:p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Nome *" id={`${ids}-nome`} dica={tentou && faltaNome ? 'Informe o nome' : undefined} erro={tentou && faltaNome}>
              <input
                id={`${ids}-nome`}
                autoFocus
                value={f.nome}
                maxLength={120}
                onChange={(e) => muda('nome', e.target.value)}
                aria-invalid={tentou && faltaNome}
                className={`${campo} ${tentou && faltaNome ? 'border-red-400' : ''}`}
              />
            </Campo>
            <Campo rotulo="Cargo" id={`${ids}-cargo`}>
              <input id={`${ids}-cargo`} value={f.cargo} maxLength={100} onChange={(e) => muda('cargo', e.target.value)} className={campo} placeholder="Ex.: Analista de implantação" />
            </Campo>
            <Campo
              rotulo="Departamento"
              id={`${ids}-depto`}
              dica={departamentos.error ? mensagemErro(departamentos.error, 'Erro ao carregar os departamentos') : 'Os bens dele passam a contar neste departamento'}
              erro={!!departamentos.error}
            >
              <select id={`${ids}-depto`} value={f.departamentoId} onChange={(e) => muda('departamentoId', e.target.value)} className={campo}>
                <option value="">Sem departamento</option>
                {deptos.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.nome}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo rotulo="Vínculo" id={`${ids}-vinculo`} dica="O termo de responsabilidade precisa dele">
              <select id={`${ids}-vinculo`} value={f.vinculo} onChange={(e) => muda('vinculo', e.target.value as Form['vinculo'])} className={campo}>
                <option value="">Não informado</option>
                {VINCULOS.map((v) => (
                  <option key={v} value={v}>
                    {rotuloVinculo[v]}
                  </option>
                ))}
              </select>
            </Campo>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="E-mail" id={`${ids}-email`} dica={tentou ? (erroEmail ?? undefined) : undefined} erro={tentou && !!erroEmail}>
              <input
                id={`${ids}-email`}
                type="email"
                inputMode="email"
                autoComplete="off"
                value={f.email}
                maxLength={150}
                onChange={(e) => muda('email', e.target.value)}
                aria-invalid={tentou && !!erroEmail}
                className={`${campo} ${tentou && erroEmail ? 'border-red-400' : ''}`}
              />
            </Campo>
            <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-4">
              <Campo rotulo="Telefone" id={`${ids}-tel`}>
                <input id={`${ids}-tel`} type="tel" inputMode="tel" value={f.telefone} maxLength={30} onChange={(e) => muda('telefone', e.target.value)} className={campo} placeholder="(19) 3333-0000" />
              </Campo>
              <Campo rotulo="Ramal" id={`${ids}-ramal`}>
                <input id={`${ids}-ramal`} inputMode="numeric" value={f.ramal} maxLength={10} onChange={(e) => muda('ramal', e.target.value)} className={campo} />
              </Campo>
            </div>
            <Campo rotulo="WhatsApp" id={`${ids}-wpp`} dica="Com DDD; o botão abre wa.me/55…">
              <input id={`${ids}-wpp`} type="tel" inputMode="tel" value={f.whatsapp} maxLength={30} onChange={(e) => muda('whatsapp', e.target.value)} className={campo} placeholder="(19) 99999-0000" />
            </Campo>
            <Campo rotulo="Início" id={`${ids}-inicio`}>
              <input id={`${ids}-inicio`} type="date" value={f.inicio} onChange={(e) => muda('inicio', e.target.value)} className={campo} />
            </Campo>
          </div>

          <Campo
            rotulo="CPF/CNPJ"
            id={`${ids}-doc`}
            erro={!!erroDoc || (tentou && documentoPendente)}
            dica={
              erroDoc ??
              (documentoPendente
                ? 'Para salvar, digite o documento de novo (ou apague): ele só volta mascarado e o cadastro é gravado inteiro'
                : f.alterandoDocumento && temDocumento && !soDigitos(f.documento)
                  ? 'Vazio apaga o documento atual'
                  : undefined)
            }
          >
            {f.alterandoDocumento ? (
              <div className="flex gap-2 sm:max-w-sm">
                <input
                  id={`${ids}-doc`}
                  inputMode="numeric"
                  autoComplete="off"
                  value={formatarDocumento(f.documento)}
                  onChange={(e) => muda('documento', soDigitos(e.target.value))}
                  onBlur={() => setSaiuDoDocumento(true)}
                  placeholder="CPF ou CNPJ"
                  aria-invalid={!!erroDoc}
                  className={`${campo} tabular-nums ${erroDoc ? 'border-red-400' : ''}`}
                />
                {temDocumento && (
                  <button
                    type="button"
                    onClick={() => {
                      muda('documento', '');
                      muda('alterandoDocumento', false);
                      setSaiuDoDocumento(false);
                    }}
                    className="min-h-11 shrink-0 rounded-lg px-2 text-sm font-medium text-vr-700 hover:bg-vr-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500"
                  >
                    Manter
                  </button>
                )}
              </div>
            ) : (
              <div
                className={`flex min-h-11 items-center gap-2 rounded-lg border bg-neutral-50 pl-3 pr-1 sm:max-w-sm ${
                  tentou ? 'border-red-400' : 'border-neutral-200'
                }`}
              >
                <span id={`${ids}-doc`} className="min-w-0 flex-1 truncate font-mono text-sm text-neutral-700">
                  {c?.documento}
                  {c?.documentoTipo && <span className="ml-1.5 font-sans text-xs text-neutral-500">{c.documentoTipo}</span>}
                </span>
                <button
                  type="button"
                  onClick={() => muda('alterandoDocumento', true)}
                  className="min-h-9 shrink-0 rounded-md px-2.5 text-sm font-semibold text-vr-700 hover:bg-vr-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500"
                >
                  Alterar
                </button>
              </div>
            )}
          </Campo>

          <Campo rotulo="Observação" id={`${ids}-obs`}>
            <textarea id={`${ids}-obs`} value={f.observacao} maxLength={500} rows={2} onChange={(e) => muda('observacao', e.target.value)} className={`${campo} py-2`} />
          </Campo>

          {salvar.error && <ErrorAlert>{mensagemErro(salvar.error, 'Erro ao salvar o colaborador')}</ErrorAlert>}
        </div>
        <RodapeForm salvando={salvar.isPending} desabilitado={false} rotulo={c ? 'Salvar' : 'Cadastrar'} onCancelar={onClose} />
      </form>
    </Modal>,
    document.body,
  );
}
