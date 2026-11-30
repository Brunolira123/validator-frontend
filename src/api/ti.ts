import type {
  AlertasTi,
  AlteracaoTi,
  BuscaSoftwaresTi,
  FichaEquipamentoTi,
  ItemCadastroTi,
  ListaEquipamentosTi,
  MesaTi,
  PatrimonioRequest,
  ResumoTi,
  SalaRequest,
  SalaTi,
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

  estados: async (): Promise<ItemCadastroTi[]> => {
    const { data } = await api.get<ItemCadastroTi[]>('/ti/estados');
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

  salas: async (): Promise<SalaTi[]> => {
    const { data } = await api.get<SalaTi[]>('/ti/salas');
    return data;
  },

  criarSala: async (sala: SalaRequest): Promise<SalaTi> => {
    const { data } = await api.post<SalaTi>('/ti/salas', sala);
    return data;
  },

  atualizarSala: async (id: number, sala: SalaRequest): Promise<SalaTi> => {
    const { data } = await api.put<SalaTi>(`/ti/salas/${id}`, sala);
    return data;
  },

  // As mesas ficam onde estão, só que sem sala
  apagarSala: async (id: number): Promise<void> => {
    await api.delete(`/ti/salas/${id}`);
  },
};
