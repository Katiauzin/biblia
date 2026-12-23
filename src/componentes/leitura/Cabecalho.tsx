'use client'
import type { ReactNode, Ref } from 'react'
import { BotaoIcone } from '@/componentes/Botao'
import { Icone } from '@/componentes/Icone'
import { Etiqueta } from '@/componentes/versoes/Etiqueta'
import { infoVersao, type IdVersao } from '@/nucleo/versoes'
import css from './Leitura.module.css'
import { useVoltar } from './VoltarAoJogo'

const tamanho = (t: string) => (t.length > 18 ? 'longo' : t.length > 12 ? 'medio' : undefined)

/** Cabeçalho da leitura. O mesmo enquanto carrega e depois, para nada pular. */
export function Cabecalho({
  l,
  titulo,
  refTitulo,
  aoAbrirTitulo,
  versao,
  aoAbrirVersao,
  faixa,
  children,
}: {
  l?: string
  titulo?: string
  refTitulo?: Ref<HTMLHeadingElement>
  aoAbrirTitulo?: () => void
  /** A da leitura, costurada no começo da faixa. */
  versao?: IdVersao
  aoAbrirVersao?: () => void
  faixa?: ReactNode
  children?: ReactNode
}) {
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
          {versao && (
            <button type="button" className={css.versao} aria-haspopup="dialog" aria-label={`Versão: ${infoVersao(versao).sigla} ${infoVersao(versao).curto}`} title="Trocar a versão da Bíblia" disabled={!aoAbrirVersao} onClick={aoAbrirVersao}>
              <Etiqueta versao={versao} abre />
            </button>
          )}
          {children}
        </div>
        {faixa !== undefined && <div className={`${css.faixa} ${faixa ? '' : css.vazia}`}>{faixa}</div>}
      </div>
    </header>
  )
}
