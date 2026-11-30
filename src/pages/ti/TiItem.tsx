import { Navigate, useParams } from 'react-router-dom';

const SLUGS = ['computador', 'monitor', 'periferico', 'impressora'];

/**
 * Link direto de um bem (o QR das etiquetas aponta para cá): /ti/item/computador/14 abre a tela Patrimônio com a
 * ficha (ou o editor, nos outros bens) já aberta. Tipo ou id inválido cai só na tela.
 */
export default function TiItem() {
  const { tipo, id } = useParams();
  const valido = !!tipo && SLUGS.includes(tipo) && /^\d{1,9}$/.test(id ?? '');
  return <Navigate to={valido ? `/ti/patrimonio?item=${tipo}:${id}` : '/ti/patrimonio'} replace />;
}
