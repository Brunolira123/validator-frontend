import type { AlertasTi, BuscaSoftwaresTi, FichaEquipamentoTi, ListaEquipamentosTi, MesaTi } from '../types/ti';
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

  alertas: async (): Promise<AlertasTi> => {
    const { data } = await api.get<AlertasTi>('/ti/alertas');
    return data;
  },

  // A busca precisa de pelo menos 2 caracteres
  softwares: async (busca: string, incluirSistema: boolean): Promise<BuscaSoftwaresTi> => {
    const { data } = await api.get<BuscaSoftwaresTi>('/ti/softwares', { params: { busca, incluirSistema } });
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
};
