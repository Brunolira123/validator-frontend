import type {
  AlertasTi,
  AlteracaoTi,
  BuscaSoftwaresTi,
  FichaEquipamentoTi,
  FiltroPatrimonioTi,
  ItemCadastroTi,
  ItemPatrimonioTi,
  ItemtypeTi,
  ListaEquipamentosTi,
  ListaPerifericosTi,
  NovoPerifericoRequest,
  PatrimonioTi,
  RefItemTi,
  PerifericoTi,
  SlugItemTi,
  MesaTi,
  PatrimonioRequest,
  ResumoTi,
  DepartamentoRequest,
  DepartamentoTi,
  DepartamentoResumoTi,
  ColaboradorRequest,
  ColaboradorTi,
  DesligamentoTi,
  FiltroColaboradoresTi,
  ListaColaboradoresTi,
  VisaoGeralSoftwaresTi,
} from '../types/ti';
import api from './client';

// ADMIN e DIRETORIA. Sem a configuração do GLPI tudo responde 503 "Integração com o GLPI não configurada".
export const tiApi = {
  equipamentos: async (): Promise<ListaEquipamentosTi> => {
    const { data } = await api.get<ListaEquipamentosTi>('/ti/equipamentos');
    return data;
  },

  // Softwares de sistema ficam ocultos, exceto com incluirSistema=true
  ficha: async (id: number, incluirSistema: boolean): Promise<FichaEquipamentoTi> => {
    const { data } = await api.get<FichaEquipamentoTi>(`/ti/equipamentos/${id}`, { params: { incluirSistema } });
    return data;
  },

  // Só os campos alterados (null apaga). Responde com a ficha (incluirSistema=false).
  // 403: o usuário do portal no GLPI não tem o direito; 503: GLPI fora; 502: o GLPI recusou
  salvarPatrimonio: async (id: number, corpo: PatrimonioRequest): Promise<FichaEquipamentoTi> => {
    const { data } = await api.put<FichaEquipamentoTi>(`/ti/equipamentos/${id}/patrimonio`, corpo);
    return data;
  },

  alteracoes: async (id: number): Promise<AlteracaoTi[]> => {
    const { data } = await api.get<AlteracaoTi[]>(`/ti/equipamentos/${id}/alteracoes`);
    return data;
  },

  // Estados que valem para o tipo de item
  estados: async (tipo: SlugItemTi = 'computador'): Promise<ItemCadastroTi[]> => {
    const { data } = await api.get<ItemCadastroTi[]>('/ti/estados', { params: { tipo } });
    return data;
  },

  // Qualquer bem (o computador também); responde com a linha da tela Patrimônio
  salvarPatrimonioItem: async (tipo: SlugItemTi, id: number, corpo: PatrimonioRequest): Promise<ItemPatrimonioTi> => {
    const { data } = await api.put<ItemPatrimonioTi>(`/ti/itens/${tipo}/${id}/patrimonio`, corpo);
    return data;
  },

  alteracoesItem: async (tipo: SlugItemTi, id: number): Promise<AlteracaoTi[]> => {
    const { data } = await api.get<AlteracaoTi[]>(`/ti/itens/${tipo}/${id}/alteracoes`);
    return data;
  },

  // Sem o ruído do agente, exceto com incluirOcultos=true (aí vêm marcados com oculto=true)
  perifericos: async (incluirOcultos = false): Promise<ListaPerifericosTi> => {
    const { data } = await api.get<ListaPerifericosTi>('/ti/perifericos', { params: { incluirOcultos } });
    return data;
  },

  periferico: async (itemtype: ItemtypeTi, id: number): Promise<PerifericoTi> => {
    const { data } = await api.get<PerifericoTi>(`/ti/perifericos/${id}`, { params: { itemtype } });
    return data;
  },

  // Cria tipo, fabricante e modelo no GLPI se não existirem
  criarPeriferico: async (corpo: NovoPerifericoRequest): Promise<PerifericoTi> => {
    const { data } = await api.post<PerifericoTi>('/ti/perifericos', corpo);
    return data;
  },

  // computadorId null desliga do PC (o periférico continua no GLPI)
  vincularPeriferico: async (itemtype: ItemtypeTi, id: number, computadorId: number | null): Promise<PerifericoTi> => {
    const { data } = await api.put<PerifericoTi>(`/ti/perifericos/${id}/vinculo`, { computadorId }, { params: { itemtype } });
    return data;
  },

  tiposPeriferico: async (): Promise<ItemCadastroTi[]> => {
    const { data } = await api.get<ItemCadastroTi[]>('/ti/tipos-periferico');
    return data;
  },

  patrimonio: async (): Promise<PatrimonioTi> => {
    const { data } = await api.get<PatrimonioTi>('/ti/patrimonio');
    return data;
  },

  // CSV para o Excel (UTF-8 com BOM, separador ;), com os mesmos filtros da tela
  patrimonioCsv: async (filtro: FiltroPatrimonioTi): Promise<Blob> => {
    const { data } = await api.get<Blob>('/ti/patrimonio.csv', { params: filtro, responseType: 'blob' });
    return data;
  },

  // A4 Pimaco A4363/6180 (3 x 7), com QR para /ti/item/{tipo}/{id}, na ordem pedida. 400 sem itens ou acima de 630
  etiquetasPdf: async (itens: RefItemTi[]): Promise<Blob> => {
    const { data } = await api.get<Blob>('/ti/etiquetas.pdf', {
      params: { itens: itens.map((i) => `${i.tipo}:${i.id}`).join(',') },
      responseType: 'blob',
    });
    return data;
  },

  // Num computador, com os periféricos ligados a ele. 400 sem responsável; fica no histórico do item
  termoPdf: async (tipo: SlugItemTi, id: number): Promise<Blob> => {
    const { data } = await api.get<Blob>(`/ti/itens/${tipo}/${id}/termo.pdf`, { responseType: 'blob' });
    return data;
  },

  // Até 20; o backend cria o fornecedor novo ao salvar o patrimônio
  fornecedores: async (busca: string): Promise<ItemCadastroTi[]> => {
    const { data } = await api.get<ItemCadastroTi[]>('/ti/fornecedores', { params: { busca: busca || undefined } });
    return data;
  },

  resumo: async (): Promise<ResumoTi> => {
    const { data } = await api.get<ResumoTi>('/ti/resumo');
    return data;
  },

  alertas: async (): Promise<AlertasTi> => {
    const { data } = await api.get<AlertasTi>('/ti/alertas');
    return data;
  },

  // A busca precisa de pelo menos 2 caracteres
  softwares: async (busca: string, incluirSistema: boolean): Promise<BuscaSoftwaresTi> => {
    const { data } = await api.get<BuscaSoftwaresTi>('/ti/softwares', { params: { busca, incluirSistema } });
    return data;
  },

  visaoGeralSoftwares: async (incluirSistema: boolean): Promise<VisaoGeralSoftwaresTi> => {
    const { data } = await api.get<VisaoGeralSoftwaresTi>('/ti/softwares/visao-geral', { params: { incluirSistema } });
    return data;
  },

  mapa: async (): Promise<MesaTi[]> => {
    const { data } = await api.get<MesaTi[]>('/ti/mapa');
    return data;
  },

  // Substitui o mapa inteiro: quem não vier na lista sai do mapa
  salvarMapa: async (mesas: MesaTi[]): Promise<MesaTi[]> => {
    const { data } = await api.put<MesaTi[]>('/ti/mapa', mesas);
    return data;
  },

  departamentos: async (): Promise<DepartamentoTi[]> => {
    const { data } = await api.get<DepartamentoTi[]>('/ti/departamentos');
    return data;
  },

  criarDepartamento: async (d: DepartamentoRequest): Promise<DepartamentoTi> => {
    const { data } = await api.post<DepartamentoTi>('/ti/departamentos', d);
    return data;
  },

  atualizarDepartamento: async (id: number, d: DepartamentoRequest): Promise<DepartamentoTi> => {
    const { data } = await api.put<DepartamentoTi>(`/ti/departamentos/${id}`, d);
    return data;
  },

  // Os colaboradores ficam sem departamento e o definido nos itens é apagado
  apagarDepartamento: async (id: number): Promise<void> => {
    await api.delete(`/ti/departamentos/${id}`);
  },

  // Só para item sem responsável: com colaborador (ou ligado a um PC), 409 com a mensagem
  departamentoDoItem: async (tipo: SlugItemTi, id: number, departamentoId: number | null): Promise<DepartamentoResumoTi | null> => {
    const { data } = await api.put<DepartamentoResumoTi | null>(`/ti/itens/${tipo}/${id}/departamento`, { departamentoId });
    return data || null;
  },

  colaboradores: async (filtro: FiltroColaboradoresTi = {}): Promise<ListaColaboradoresTi> => {
    const { data } = await api.get<ListaColaboradoresTi>('/ti/colaboradores', { params: filtro });
    return data;
  },

  // Com os termos gerados
  colaborador: async (id: number): Promise<ColaboradorTi> => {
    const { data } = await api.get<ColaboradorTi>(`/ti/colaboradores/${id}`);
    return data;
  },

  criarColaborador: async (corpo: ColaboradorRequest): Promise<ColaboradorTi> => {
    const { data } = await api.post<ColaboradorTi>('/ti/colaboradores', corpo);
    return data;
  },

  // PUT parcial (1.14.1): ausente não muda, null apaga. ativo=false com itens: 409 (use o desligamento)
  atualizarColaborador: async (id: number, corpo: Partial<ColaboradorRequest>): Promise<ColaboradorTi> => {
    const { data } = await api.put<ColaboradorTi>(`/ti/colaboradores/${id}`, corpo);
    return data;
  },

  // 409 com itens
  apagarColaborador: async (id: number): Promise<void> => {
    await api.delete(`/ti/colaboradores/${id}`);
  },

  // destinoItens: "ESTOQUE" ou o id de outro colaborador ativo
  desligarColaborador: async (id: number, data: string, destinoItens: 'ESTOQUE' | number): Promise<DesligamentoTi> => {
    const r = await api.post<DesligamentoTi>(`/ti/colaboradores/${id}/desligar`, { data, destinoItens });
    return r.data;
  },

  // Um termo com todos os itens do colaborador. 400 sem vínculo ou sem itens
  termoColaboradorPdf: async (id: number): Promise<Blob> => {
    const { data } = await api.get<Blob>(`/ti/colaboradores/${id}/termo.pdf`, { responseType: 'blob' });
    return data;
  },

  // O PDF guardado de um termo já gerado (1.14.1). 404 nos gerados antes (arquivado: false)
  termoArquivadoPdf: async (id: number): Promise<Blob> => {
    const { data } = await api.get<Blob>(`/ti/termos/${id}.pdf`, { responseType: 'blob' });
    return data;
  },
};
