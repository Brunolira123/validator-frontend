import type { ResponsavelTi, VinculoTi } from '../../types/ti';

/** CPF ou CNPJ do responsável (1.13.1). O backend guarda só os dígitos e devolve sempre mascarado. */

export const VINCULOS: VinculoTi[] = ['CLT', 'PJ', 'ESTAGIO', 'OUTRO'];

export const rotuloVinculo: Record<VinculoTi, string> = {
  CLT: 'CLT',
  PJ: 'PJ',
  ESTAGIO: 'Estágio',
  OUTRO: 'Outro',
};

/** Cores do selo do vínculo. */
export const tomVinculo: Record<VinculoTi, string> = {
  CLT: 'bg-sky-50 text-sky-800 ring-sky-200',
  PJ: 'bg-violet-50 text-violet-800 ring-violet-200',
  ESTAGIO: 'bg-amber-50 text-amber-800 ring-amber-200',
  OUTRO: 'bg-neutral-100 text-neutral-600 ring-neutral-200',
};

export const soDigitos = (s: string) => s.replace(/\D/g, '').slice(0, 14);

/** Máscara pelo tamanho enquanto digita: até 11 dígitos é CPF (000.000.000-00), de 12 a 14 é CNPJ (00.000.000/0000-00). */
export function formatarDocumento(digitos: string) {
  const d = soDigitos(digitos);
  if (d.length <= 11) {
    return d.replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d{1,2})$/, '.$1-$2');
  }
  return d
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/^(\d{2})\.(\d{3})\.(\d{3})(\d)/, '$1.$2.$3/$4')
    .replace(/\/(\d{4})(\d{1,2})$/, '/$1-$2');
}

function digitoVerificador(d: string, pesos: number[]) {
  const soma = pesos.reduce((s, peso, i) => s + Number(d[i]) * peso, 0);
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}

/** Mesma regra do DocumentoFiscal do backend; todos os dígitos iguais (111.111.111-11) não vale. */
export function cpfValido(d: string) {
  if (!/^\d{11}$/.test(d) || /^(\d)\1+$/.test(d)) return false;
  return (
    digitoVerificador(d, [10, 9, 8, 7, 6, 5, 4, 3, 2]) === Number(d[9]) &&
    digitoVerificador(d, [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]) === Number(d[10])
  );
}

export function cnpjValido(d: string) {
  if (!/^\d{14}$/.test(d) || /^(\d)\1+$/.test(d)) return false;
  return (
    digitoVerificador(d, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === Number(d[12]) &&
    digitoVerificador(d, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === Number(d[13])
  );
}

/**
 * O problema do documento digitado; null se estiver vazio ou válido. `completo` diz se já dá para cobrar o tamanho
 * (depois de sair do campo ou de tentar salvar): no meio da digitação só o dígito verificador errado aparece.
 */
export function erroDocumento(digitos: string, completo: boolean): string | null {
  const d = soDigitos(digitos);
  if (d.length === 0) return null;
  if (d.length === 11) return cpfValido(d) ? null : 'CPF inválido: confira os dígitos';
  if (d.length === 14) return cnpjValido(d) ? null : 'CNPJ inválido: confira os dígitos';
  return completo ? 'Digite os 11 dígitos do CPF ou os 14 do CNPJ' : null;
}

/** "CPF ***.456.789-**" para o tooltip; null sem documento. */
export function documentoTexto(r: Pick<ResponsavelTi, 'documento' | 'documentoTipo'> | null | undefined) {
  if (!r?.documento) return null;
  return r.documentoTipo ? `${r.documentoTipo} ${r.documento}` : r.documento;
}

/** Por que o termo não sai: sem responsável ou sem vínculo (o backend responde 400 nos dois). */
export function motivoSemTermo(r: ResponsavelTi | null | undefined) {
  if (!r?.nome) return 'Defina o responsável primeiro';
  if (!r.vinculo) return 'Defina o vínculo do responsável (CLT, PJ…) primeiro';
  return null;
}
