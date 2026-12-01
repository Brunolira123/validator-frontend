// ===== TI Interna (inventário dos PCs da empresa, lido do GLPI; contrato do backend 1.13.1) =====
// LocalDateTime vem no fuso de São Paulo sem offset ("2026-11-27T14:09:23"); LocalDate como "aaaa-mm-dd";
// atualizadoEm é Instant (com Z). Valores em número (BigDecimal no backend).

export type StatusEquipamento = 'OK' | 'ATENCAO' | 'SEM_COLETA' | 'PROBLEMA';
export type TipoAlertaTi = 'DISCO_CHEIO' | 'SEM_COLETA' | 'GARANTIA' | 'SEM_PATRIMONIO' | 'SOFTWARE_PROIBIDO' | 'MONITOR_SEM_SERIE';
export type OrigemIdade = 'COMPRA' | 'BIOS';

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

/** Vínculo do responsável com a empresa (1.13.1); o termo exige. */
export type VinculoTi = 'CLT' | 'PJ' | 'ESTAGIO' | 'OUTRO';

/** Cadastrado no portal (o GLPI não guarda). */
export interface ResponsavelTi {
  nome: string;
  desde: string | null;
  observacao: string | null;
  /** Sempre mascarado: ***.456.789-** ou **.345.678/0001-**; o completo só vai para o termo. */
  documento?: string | null;
  documentoTipo?: 'CPF' | 'CNPJ' | null;
  vinculo?: VinculoTi | null;
}

export interface SalaResumoTi {
  id: number;
  nome: string;
  cor: string | null;
}

export interface EquipamentoTi {
  id: number;
  nome: string;
  tipo: string | null;
  /** O tipo do GLPI quando foi trocado por "Notebook" (tipo da dock: Docking Station...); senão null. */
  tipoOriginal?: string | null;
  fabricante: string | null;
  modelo: string | null;
  serie: string | null;
  patrimonio: string | null;
  /** Estado do GLPI, ex.: "Em uso". */
  estado: string | null;
  responsavel: ResponsavelTi | null;
  /** Último usuário logado (contact do GLPI sem o @HOST). */
  usuarioLogado: string | null;
  // `usuario` e `usuarioOrigem` ficaram obsoletos na 1.11.0: use responsavel e usuarioLogado
  local: string | null;
  /** Sala do mapa que contém a mesa; null sem mesa ou fora das salas. */
  sala: SalaResumoTi | null;
  ultimaColeta: string | null;
  ultimoBoot: string | null;
  sistema: string | null;
  /** Uso do volume monitorado mais cheio; null sem ficha. */
  discoUsoPct: number | null;
  garantiaAte: string | null;
  /** Anos completos desde a compra ou, sem ela, desde a data da BIOS. */
  idadeAnos: number | null;
  idadeOrigem: OrigemIdade | null;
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
  /** false: recuperação/OEM, virtual ou nuvem: fora do alerta de disco. */
  monitorado: boolean;
  /** Google Drive: o espaço é o do disco local que guarda o cache. */
  nuvem: boolean;
  criptografia: {
    status: 'CRIPTOGRAFADO' | 'NAO_CRIPTOGRAFADO' | 'PARCIAL' | null;
    ferramenta: string | null;
    algoritmo: string | null;
  } | null;
}

export interface AquisicaoTi {
  dataCompra: string | null;
  fornecedor: string | null;
  notaFiscal: string | null;
  valor: number | null;
  garantiaInicio: string | null;
  garantiaMeses: number | null;
  garantiaVitalicia: boolean;
  /** Início + meses; null sem garantia ou vitalícia. */
  garantiaAte: string | null;
}

export type TipoEventoTi = 'COMPONENTE' | 'USUARIO' | 'PATRIMONIO' | 'OUTRO';

export interface EventoHistoricoTi {
  em: string;
  tipo: TipoEventoTi;
  descricao: string;
  origem: 'GLPI' | 'PORTAL';
  usuario: string | null;
}

export interface FichaEquipamentoTi extends FonteTi, EquipamentoTi {
  estadoId: number | null;
  hardware: {
    processador: { modelo: string | null; nucleos: number | null; frequenciaMhz: number | null } | null;
    memoria: { totalMb: number | null; pentes: { tipo: string | null; tamanhoMb: number | null }[] } | null;
    discosFisicos: { modelo: string | null; capacidadeMb: number | null; tipo: 'SSD' | 'HDD' | null }[];
    bateria: { modelo: string | null; fabricadaEm: string | null; capacidadeRealMwh: number | null } | null;
    placasVideo: { modelo: string | null; memoriaMb: number | null }[];
    firmware: { nome: string | null; fabricante: string | null; versao: string | null; data: string | null } | null;
    monitores: { nome: string | null; fabricante: string | null; polegadas: number | null }[];
  } | null;
  discos: VolumeTi[];
  sistemaOperacional: {
    nome: string | null;
    versao: string | null;
    edicao: string | null;
    /** Ex.: "26200.9974". */
    build: string | null;
    arquitetura: string | null;
    kernel: string | null;
    instaladoEm: string | null;
  } | null;
  antivirus: {
    nome: string | null;
    fabricante: string | null;
    versao: string | null;
    versaoAssinatura: string | null;
    ativo: boolean | null;
    atualizado: boolean | null;
    expiraEm: string | null;
  }[];
  /** Só interfaces com algum IP; ipv6 sem os link-local. */
  rede: { nome: string | null; tipo: string | null; mac: string | null; ipv4: string[]; ipv6: string[] }[];
  aquisicao: AquisicaoTi | null;
  softwares: SoftwareTi[];
  /** Quantos softwares de sistema ficaram de fora (0 com incluirSistema=true). */
  softwaresOcultos: number;
  /** Softwares visíveis por grupo, na ordem da configuração, Outros por último. */
  contagemPorGrupo: Record<string, number>;
  /** Até 20 eventos, do mais novo para o mais antigo (GLPI e portal). */
  historico: EventoHistoricoTi[];
  /** Periféricos, monitores e impressoras ligados ao PC, sem o ruído do agente (monitores com tipo "Monitor"). */
  perifericos: PerifericoTi[];
  /** Ruído do agente ligado a este PC (leitor de cartão, hub USB...): vem em /ti/perifericos?incluirOcultos=true. */
  perifericosOcultos: number;
}

export interface SoftwareTi {
  nome: string;
  versao: string | null;
  categoria: string | null;
  grupo: string;
}

export interface ResumoTi extends FonteTi {
  total: number;
  porStatus: Record<StatusEquipamento, number>;
  /** Soma das infocoms com valor. */
  valorParque: number | null;
  comMaisDe5Anos: number;
  garantiaVencendo60d: number;
  garantiaVencida: number;
  semPatrimonio: number;
  discoCheio: number;
  semColeta3d: number;
  /** Periféricos, monitores e impressoras (sem ruído e sem baixados); null com o GLPI fora e sem cache. */
  perifericos: number | null;
  valorPerifericos: number | null;
}

export interface GrupoAlertaTi {
  tipo: TipoAlertaTi;
  nivel: StatusEquipamento;
  total: number;
  /** itemtype Monitor só no alerta de sem patrimônio; o id é então o do monitor. */
  itens: { equipamentoId: number; equipamento: string; nivel: StatusEquipamento; mensagem: string; itemtype: ItemtypeTi }[];
}

export interface AlertasTi extends FonteTi {
  grupos: GrupoAlertaTi[];
}

export interface OcorrenciaSoftwareTi {
  equipamentoId: number;
  equipamento: string;
  responsavel: string | null;
  software: string;
  /** Nome normalizado (sem versão, sem "(x64)"), o mesmo da visão geral. */
  programa: string;
  versao: string | null;
  categoria: string | null;
  grupo: string;
  /** Este PC está numa versão menor que a mais nova encontrada do programa. */
  versaoMaisAntiga: boolean;
}

export interface BuscaSoftwaresTi extends FonteTi {
  busca: string;
  itens: OcorrenciaSoftwareTi[];
}

export interface VisaoGeralSoftwaresTi extends FonteTi {
  totalProgramas: number;
  totalComputadores: number;
  grupos: {
    grupo: string;
    totalProgramas: number;
    /** Do mais instalado para o menos. */
    programas: { nome: string; computadores: number; versoes: string[] }[];
  }[];
}

/** Posição da mesa: o centro do cartão, em % da planta (0 a 100). */
export interface MesaTi {
  glpiId: number;
  x: number;
  y: number;
}

/** Sala da planta em % da planta: (x, y) é o canto superior esquerdo. */
export interface SalaTi {
  id: number;
  nome: string;
  x: number;
  y: number;
  largura: number;
  altura: number;
  /** #RRGGBB; opcional. */
  cor: string | null;
}

export type SalaRequest = Omit<SalaTi, 'id'>;

/** Estado ou fornecedor do GLPI. */
export interface ItemCadastroTi {
  id: number;
  nome: string;
}

/** Uma linha da auditoria do portal (uma por campo). */
export interface AlteracaoTi {
  id: number;
  campo: string;
  de: string | null;
  para: string | null;
  usuario: string;
  em: string;
}

// ---------- 1.12: periféricos e patrimônio de todos os bens ----------

export type ItemtypeTi = 'Computer' | 'Monitor' | 'Peripheral' | 'Printer';
/** O que vai na URL: /ti/itens/{tipo}/{id}/patrimonio, /ti/estados?tipo= */
export type SlugItemTi = 'computador' | 'monitor' | 'periferico' | 'impressora';

export interface PerifericoTi {
  id: number;
  itemtype: ItemtypeTi;
  /** Tipo do GLPI (Mouse, Teclado...) ou, sem ele, pelo nome; "Monitor" e "Impressora" nos outros. */
  tipo: string | null;
  tipoOrigem: 'GLPI' | 'NOME';
  nome: string;
  fabricante: string | null;
  modelo: string | null;
  serie: string | null;
  patrimonio: string | null;
  estado: string | null;
  computador: { id: number; nome: string } | null;
  /** O do próprio item ou, sem ele, o do PC (responsavelHerdado=true). */
  responsavel: ResponsavelTi | null;
  responsavelHerdado: boolean;
  sala: SalaResumoTi | null;
  origem: 'AGENTE' | 'MANUAL';
  aquisicao: AquisicaoTi | null;
  /** Ruído do agente ou tela do notebook: só vem com incluirOcultos=true. */
  oculto: boolean;
  /** "ruído do agente" ou "tela do notebook"; null se visível. */
  motivoOculto: string | null;
  /** Monitor com série vazia ou só de zeros (alerta MONITOR_SEM_SERIE). */
  serieNaoInformada: boolean;
}

/** Um bem nas etiquetas: "computador:1". */
export interface RefItemTi {
  tipo: SlugItemTi;
  id: number;
}

export interface ListaPerifericosTi extends FonteTi {
  total: number;
  ocultos: number;
  itens: PerifericoTi[];
}

export interface ItemPatrimonioTi {
  itemtype: ItemtypeTi;
  id: number;
  nome: string;
  /** Notebook, Desktop, Mouse, Monitor, Impressora... */
  tipo: string | null;
  tipoOriginal?: string | null;
  patrimonio: string | null;
  responsavel: ResponsavelTi | null;
  responsavelHerdado: boolean;
  sala: SalaResumoTi | null;
  estado: string | null;
  valor: number | null;
  dataCompra: string | null;
  notaFiscal: string | null;
  garantiaAte: string | null;
}

export interface TotalPatrimonioTi {
  quantidade: number;
  valor: number | null;
}

export interface PatrimonioTi extends FonteTi {
  /** porTipo pelo slug (computador, monitor, periferico, impressora), só os que aparecem. */
  totais: TotalPatrimonioTi & { porTipo: Partial<Record<SlugItemTi, TotalPatrimonioTi>> };
  itens: ItemPatrimonioTi[];
}

export interface FiltroPatrimonioTi {
  tipo?: string;
  sala?: string;
  responsavel?: string;
  semPatrimonio?: boolean;
}

/**
 * PUT /ti/equipamentos/{id}/patrimonio: só os campos alterados. Ausente não muda; null apaga.
 */
export interface PatrimonioRequest {
  patrimonio?: string | null;
  estadoId?: number | null;
  responsavel?: string | null;
  responsavelDesde?: string | null;
  responsavelObservacao?: string | null;
  /** CPF ou CNPJ válido (só dígitos ou com pontuação); null apaga. */
  responsavelDocumento?: string | null;
  responsavelVinculo?: VinculoTi | null;
  aquisicao?: {
    dataCompra?: string | null;
    fornecedor?: string | null;
    notaFiscal?: string | null;
    valor?: number | null;
    garantiaInicio?: string | null;
    garantiaMeses?: number | null;
    garantiaVitalicia?: boolean | null;
  } | null;
}

/** POST /ti/perifericos: cadastro manual. tipo "Monitor" cria um Monitor; outro, um Peripheral. */
export interface NovoPerifericoRequest extends PatrimonioRequest {
  tipo: string;
  nome: string;
  fabricante?: string | null;
  modelo?: string | null;
  serie?: string | null;
  computadorId?: number | null;
}
