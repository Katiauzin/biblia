'use client'
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useAjustes } from '@/dados/ajustes'
import { banco, insistir } from '@/dados/banco'
import { carregarLivro } from '@/dados/biblia'
import { infoVersao } from '@/nucleo/versoes'
import { Botao } from '../Botao'
import { Icone } from '../Icone'
import { Etiqueta } from '../versoes/Etiqueta'
import { TrocarVersao } from '../versoes/TrocarVersao'
import { Campo } from './Campo'
import css from './Cabecalho.module.css'

const numero = (n: number) => n.toLocaleString('pt-BR')

interface Quantos {
  notas: number
  versiculos: number
}
/** Fica entre uma visita e outra: na volta, os números já aparecem junto com a tela. */
let ultimos: Quantos | undefined
/** Se o aparelho não deixar ler, os botões aparecem sem número. */
async function contar(): Promise<Quantos | undefined> {
  try {
    const [notas, marcacoes, favoritos] = await insistir(() => Promise.all([banco.notas.count(), banco.marcacoes.count(), banco.favoritos.count()]))
    return (ultimos = { notas, versiculos: marcacoes + favoritos })
  } catch {}
}

/** Título, versão em uso, campo de busca e os caminhos para os planos e para o que a pessoa guardou. Sem `aoMudar`, é o que aparece enquanto a tela carrega. */
export function Cabecalho({ texto = '', aoMudar, aoFocar, aoEnviar }: { texto?: string; aoMudar?: (t: string) => void; aoFocar?: () => void; aoEnviar?: () => void }) {
  const q = useLiveQuery(contar, [], ultimos)
  const { versao } = useAjustes()
  const [trocando, setTrocando] = useState(false)
  return (
    <header className={css.topo} data-buscando={texto.trim() ? '' : undefined}>
      <div className={css.titulo}>
        <h1>Bíblia</h1>
        <button type="button" className={css.versao} aria-haspopup="dialog" title="Trocar a versão da Bíblia" onClick={() => setTrocando(true)}>
          <span className="so">Versão: </span>
          <Etiqueta versao={versao} abre />
          <span>{infoVersao(versao).curto}</span>
        </button>
      </div>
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
      <nav className={css.caminhos} aria-label="O que você guardou" data-grande={q && Math.max(q.notas, q.versiculos) > 999 ? '' : undefined}>
        <Botao href="/guardados?ver=anotacoes" variante="suave" icone="nota" className={css.caminho}>
          Anotações {q && q.notas > 0 && <b>{numero(q.notas)}</b>}
        </Botao>
        <Botao href="/guardados" variante="suave" icone="marca" className={css.caminho}>
          Guardados {q && q.versiculos > 0 && <b>{numero(q.versiculos)}</b>}
        </Botao>
      </nav>
      <Botao href="/planos" variante="suave" icone="planos" className={`${css.caminho} ${css.planos}`}>
        Planos de leitura
        <Icone nome="avanca" tamanho={20} />
      </Botao>
      {/* A folha só fecha com algum livro da versão nova no aparelho: sem internet, a pessoa não troca por uma tela vazia. */}
      {trocando && <TrocarVersao abrir={(v) => carregarLivro('GEN', v)} aoFechar={() => setTrocando(false)} />}
    </header>
  )
}
