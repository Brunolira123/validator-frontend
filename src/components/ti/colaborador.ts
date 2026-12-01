import type { ColaboradorTi } from '../../types/ti';
import { soDigitos } from './documento';

/** Cor de quem está sem departamento (o cinza padrão). */
export const COR_SEM_DEPTO = '#64748B';

/** "Bruno Lucas Lira" → "BL" (primeiro e último nome). */
export function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return '?';
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] : (partes[0][1] ?? '');
  return (partes[0][0] + ultima).toUpperCase();
}

/** wa.me pede o número com o país e só os dígitos; quem já digitou o 55 não fica com 5555. */
export function linkWhatsapp(numero: string | null | undefined) {
  const d = (numero ?? '').replace(/\D/g, '');
  if (d.length < 10) return null;
  return `https://wa.me/${d.length >= 12 && d.startsWith('55') ? d : `55${d}`}`;
}

export function linkEmail(email: string | null | undefined) {
  return email ? `mailto:${email}` : null;
}

/** (19) 99999-0000 / (19) 3333-0000 para mostrar; o que não for número brasileiro fica como veio. */
export function formatarTelefone(numero: string | null | undefined) {
  if (!numero) return null;
  let d = numero.replace(/\D/g, '');
  if (d.length >= 12 && d.startsWith('55')) d = d.slice(2);
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return numero;
}

/** O WhatsApp de contato: o próprio ou, sem ele, o telefone (se for celular). */
export function whatsappDe(c: Pick<ColaboradorTi, 'whatsapp' | 'telefone'>) {
  if (c.whatsapp) return linkWhatsapp(c.whatsapp);
  const d = soDigitos(c.telefone ?? '');
  return d.length === 11 ? linkWhatsapp(d) : null;
}

export function corDepto(c: Pick<ColaboradorTi, 'departamento'>) {
  return c.departamento?.cor ?? COR_SEM_DEPTO;
}

/** Item com problema (vermelho no chip): status PROBLEMA ou SEM_COLETA. */
export function itemComProblema(status: ColaboradorTi['alertas'] | null) {
  return status === 'PROBLEMA' || status === 'SEM_COLETA';
}
