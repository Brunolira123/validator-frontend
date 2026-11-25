import { useEffect, useState } from 'react';
import { antesDaRotina } from './rotina';

/** antesDaRotina() que se atualiza sozinho: a tela aberta às 07:29 passa a cobrar as execuções às 07:30. */
export function useAntesDaRotina() {
  const [antes, setAntes] = useState(() => antesDaRotina());
  useEffect(() => {
    const t = setInterval(() => setAntes(antesDaRotina()), 30_000);
    return () => clearInterval(t);
  }, []);
  return antes;
}
