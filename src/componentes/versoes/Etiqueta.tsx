import { infoVersao, type IdVersao } from '@/nucleo/versoes'
import { Icone } from '../Icone'
import css from './Versoes.module.css'

/** A sigla da versão, como a etiqueta costurada em uma roupa. Cada versão tem a cor dela. `abre`: a que se toca para trocar. */
export const Etiqueta = ({ versao, abre }: { versao: IdVersao; abre?: boolean }) => (
  <span className={css.etiqueta} data-versao={versao}>
    {infoVersao(versao).sigla}
    {abre && <Icone nome="desce" tamanho={11} traco={3.6} />}
  </span>
)
