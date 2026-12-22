'use client'
import { useRouter } from 'next/navigation'
import type { ReactNode, Ref } from 'react'
import { BotaoIcone } from '@/componentes/Botao'
import { Icone } from '@/componentes/Icone'
import css from './Leitura.module.css'

/** Volta para a tela de onde a pessoa veio, mesmo depois de passar por vários capítulos. */
function useVoltar(l?: string) {
  const router = useRouter()
  return () => {
    const nav = window.navigation as Navigation | undefined
    const aqui = nav?.currentEntry?.index ?? 0
    const antes = nav?.entries().findLast((e) => e.index < aqui && e.url && new URL(e.url).pathname !== '/ler')
    if (antes) history.go(antes.index - aqui)
    else router.push(l ? `/biblia?l=${l}` : '/biblia')
  }
}

const tamanho = (t: string) => (t.length > 18 ? 'longo' : t.length > 12 ? 'medio' : undefined)

/** Cabeçalho da leitura. O mesmo enquanto carrega e depois, para nada pular. */
export function Cabecalho({ l, titulo, refTitulo, aoAbrirTitulo, faixa, children }: { l?: string; titulo?: string; refTitulo?: Ref<HTMLHeadingElement>; aoAbrirTitulo?: () => void; faixa?: ReactNode; children?: ReactNode }) {
  const voltar = useVoltar(l)
  const corte = titulo ? titulo.lastIndexOf(' ') + 1 : 0
  return (
    <header className={css.cabecalho} data-cabecalho>
      <div className={css.coluna}>
        <div className={css.barra}>
          <BotaoIcone rotulo="Voltar" nome="volta" className={css.volta} onClick={voltar} />
          {titulo && (
            <h1 ref={refTitulo} tabIndex={-1} data-tamanho={tamanho(titulo)}>
              {aoAbrirTitulo ? (
                <button type="button" className={css.titulo} aria-haspopup="dialog" title="Escolher outro capítulo" onClick={aoAbrirTitulo}>
                  {titulo.slice(0, corte)}
                  <span>
                    {titulo.slice(corte)}
                    <Icone nome="desce" tamanho={18} traco={2.6} />
                  </span>
                </button>
              ) : (
                titulo
              )}
            </h1>
          )}
          {children}
        </div>
        {faixa !== undefined && <div className={`${css.faixa} ${faixa ? '' : css.vazia}`}>{faixa}</div>}
      </div>
    </header>
  )
}
