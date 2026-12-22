'use client'
import { TRADUCAO } from '@/dados/biblia'
import { Botao } from '../Botao'
import { Campo } from './Campo'
import css from './Cabecalho.module.css'

const CAPITULOS = TRADUCAO.livros.reduce((n, l) => n + l.versiculos.length, 0).toLocaleString('pt-BR')

/** Título e campo de busca. Sem `aoMudar`, é o que aparece enquanto a tela carrega. */
export function Cabecalho({ texto = '', aoMudar, aoFocar, aoEnviar }: { texto?: string; aoMudar?: (t: string) => void; aoFocar?: () => void; aoEnviar?: () => void }) {
  return (
    <header className={css.topo}>
      <div className={css.titulo}>
        <h1>Bíblia</h1>
        <Botao href="/guardados" variante="suave" icone="marca" className={css.guardados}>
          Guardados
        </Botao>
      </div>
      <p className={`sub ${css.tamanho}`}>
        {TRADUCAO.livros.length} livros desta edição, {CAPITULOS} capítulos
      </p>
      <form
        role="search"
        className={css.busca}
        onSubmit={(e) => {
          e.preventDefault()
          aoEnviar?.()
        }}
      >
        <Campo rotulo="Buscar na Bíblia" exemplo="João 3:16 ou uma palavra" valor={texto} aoMudar={aoMudar ?? (() => {})} aoFocar={aoFocar} parado={!aoMudar} />
      </form>
    </header>
  )
}
