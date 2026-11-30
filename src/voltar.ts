/** Login com volta: /login?voltar=/ti/item/computador/14 leva de volta para o link depois de entrar. */
export function comVoltar(caminho: string) {
  return caminho === '/' || caminho.startsWith('/login') ? '/login' : `/login?voltar=${encodeURIComponent(caminho)}`;
}

/** Só caminho do próprio portal: "//site" e "https://..." viram a home (sem redirecionamento aberto). */
export function destinoVoltar(voltar: string | null) {
  return voltar && voltar.startsWith('/') && !voltar.startsWith('//') && !voltar.startsWith('/\\') ? voltar : '/';
}
