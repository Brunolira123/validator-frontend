// ===== TI Interna (inventário dos PCs da empresa, lido do GLPI pelo backend 1.10.0) =====
// LocalDateTime vem no fuso de São Paulo sem offset ("2026-11-27T14:09:23"); LocalDate como "aaaa-mm-dd";
// atualizadoEm é Instant (com Z).

export type StatusEquipamento = 'OK' | 'ATENCAO' | 'SEM_COLETA' | 'PROBLEMA';
export type TipoAlertaTi = 'DISCO_CHEIO' | 'SEM_COLETA' | 'GARANTIA' | 'SEM_PATRIMONIO' | 'SOFTWARE_PROIBIDO';
export type OrigemUsuario = 'GLPI' | 'LOGADO';

export interface AlertaTi {
  tipo: TipoAlertaTi;
  nivel: StatusEquipamento;
  mensagem: string;
}

/** O que mostra se o dado veio do cache porque o GLPI falhou. */
export interface FonteTi {
  fonteDisponivel: boolean;
  atualizadoEm: string | null;
}

export interface EquipamentoTi {
  id: number;
  nome: string;
  tipo: string | null;
  fabricante: string | null;
  modelo: string | null;
  serie: string | null;
  patrimonio: string | null;
  usuario: string | null;
  usuarioOrigem: OrigemUsuario | null;
  local: string | null;
  ultimaColeta: string | null;
  ultimoBoot: string | null;
  sistema: string | null;
  /** Uso do volume monitorado mais cheio; null sem ficha. */
  discoUsoPct: number | null;
  garantiaAte: string | null;
  status: StatusEquipamento;
  alertas: AlertaTi[];
}

export interface ListaEquipamentosTi extends FonteTi {
  itens: EquipamentoTi[];
}

export interface VolumeTi {
  nome: string | null;
  pontoMontagem: string | null;
  sistemaArquivos: string | null;
  totalMb: number | null;
  livreMb: number | null;
  usoPct: number | null;
  /** false: partição de recuperação/OEM ou virtual, fora do alerta de disco. */
  monitorado: boolean;
  criptografia: {
    status: 'CRIPTOGRAFADO' | 'NAO_CRIPTOGRAFADO' | 'PARCIAL' | null;
    ferramenta: string | null;
    algoritmo: string | null;
  } | null;
}

export interface FichaEquipamentoTi extends FonteTi, EquipamentoTi {
  hardware: {
    processador: { modelo: string | null; nucleos: number | null; frequenciaMhz: number | null } | null;
    memoria: { totalMb: number | null; pentes: { tipo: string | null; tamanhoMb: number | null }[] } | null;
    discosFisicos: { modelo: string | null; capacidadeMb: number | null }[];
    bateria: { modelo: string | null; fabricadaEm: string | null; capacidadeRealMwh: number | null } | null;
  } | null;
  discos: VolumeTi[];
  sistemaOperacional: {
    nome: string | null;
    versao: string | null;
    edicao: string | null;
    arquitetura: string | null;
    kernel: string | null;
    /** Ex.: "26200.9974". */
    build: string | null;
    instaladoEm: string | null;
  } | null;
  antivirus: { nome: string | null; versao: string | null; ativo: boolean | null; atualizado: boolean | null }[];
  rede: { nome: string | null; tipo: string | null; mac: string | null; ips: string[] }[];
  aquisicao: {
    dataCompra: string | null;
    fornecedor: string | null;
    notaFiscal: string | null;
    valor: number | null;
    garantiaAte: string | null;
    garantiaVitalicia: boolean;
  } | null;
  softwares: SoftwareTi[];
  /** Quantos softwares de sistema ficaram de fora (0 com incluirSistema=true). */
  softwaresOcultos: number;
}

export interface SoftwareTi {
  nome: string;
  versao: string | null;
  categoria: string | null;
}

export interface GrupoAlertaTi {
  tipo: TipoAlertaTi;
  nivel: StatusEquipamento;
  total: number;
  itens: { equipamentoId: number; equipamento: string; usuario: string | null; nivel: StatusEquipamento; mensagem: string }[];
}

export interface AlertasTi extends Partial<FonteTi> {
  grupos: GrupoAlertaTi[];
}

export interface OcorrenciaSoftwareTi {
  equipamentoId: number;
  equipamento: string;
  usuario: string | null;
  software: string;
  versao: string | null;
  categoria: string | null;
}

export interface BuscaSoftwaresTi extends Partial<FonteTi> {
  itens: OcorrenciaSoftwareTi[];
}

/** Posição da mesa em porcentagem da área do mapa (0 a 100). */
export interface MesaTi {
  glpiId: number;
  x: number;
  y: number;
}
