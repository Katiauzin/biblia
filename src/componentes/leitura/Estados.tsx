'use client'
import type { ReactNode } from 'react'
import { Botao } from '@/componentes/Botao'
import { Tecido } from '@/componentes/Tecido'
import { pesosDasPalavras } from '@/nucleo/texto'
import type { IdVersao } from '@/nucleo/versoes'
import { Cabecalho } from './Cabecalho'
import css from './Leitura.module.css'

/** Enquanto o livro não chega. */
export function Abrindo({ l, titulo, versao }: { l?: string; titulo?: string; versao?: IdVersao }) {
  return (
    <div className={css.leitura} aria-busy="true">
      <Cabecalho l={l} titulo={titulo} versao={versao} faixa={null} />
      <div className={css.coluna}>
        <p className="so" role="status">
          Abrindo {titulo}
        </p>
        <div className={css.espera} aria-hidden="true">
          {Array.from({ length: 12 }, (_, i) => (
            <i key={i} />
          ))}
        </div>
      </div>
    </div>
  )
}

/** O que houve e o que dá para fazer. */
export function Problema({ l, titulo, texto, acao, aoTentar, outra }: { l?: string; titulo: string; texto: ReactNode; acao: string; aoTentar?: () => void; /** Mais uma saída, antes da última. */ outra?: ReactNode }) {
  return (
    <div className={css.leitura}>
      <Cabecalho l={l} />
      <div className={css.coluna}>
        <Tecido pesos={pesosDasPalavras(titulo)} cores={['var(--acafrao)', 'var(--algodao)', 'var(--mate)', 'var(--urucum)']} altura={72} />
        <div className={css.problema} role={aoTentar && 'alert'}>
          <h1>{titulo}</h1>
          <p>{texto}</p>
          <div className={css.botoes}>
            {aoTentar && <Botao onClick={aoTentar}>Tentar de novo</Botao>}
            {outra}
            <Botao href={l ? `/biblia?l=${l}` : '/biblia'} variante={aoTentar ? 'contorno' : 'principal'}>
              {acao}
            </Botao>
          </div>
        </div>
      </div>
    </div>
  )
}
