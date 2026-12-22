'use client'
import { Botao } from '../Botao'
import { endereco, type Recorte } from './endereco'
import css from './Guardados.module.css'

/** A ordem da lista. Fica no endereço, trocado na hora: o Next vê a mudança e atualiza useSearchParams. */
export const Ordem = (recorte: Recorte) => (
  <label className={css.ordem}>
    <span>Ordem</span>
    <select value={recorte.ordem ?? ''} onChange={(e) => history.replaceState(null, '', endereco({ ...recorte, ordem: e.target.value }))}>
      <option value="">Mais recentes</option>
      <option value="biblia">Ordem da Bíblia</option>
    </select>
  </label>
)

/** Há livros que não abriram. O que a pessoa guardou aparece mesmo sem o texto. */
export const Faltam = ({ aoTentar }: { aoTentar: () => void }) => (
  <div className={css.recado}>
    <p>Alguns livros ainda não estão no aparelho, e a internet não respondeu. O que você guardou continua aqui.</p>
    <Botao variante="contorno" onClick={aoTentar}>
      Tentar de novo
    </Botao>
  </div>
)
