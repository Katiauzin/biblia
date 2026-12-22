import { formatar, type Pedido } from '@/nucleo/referencia'
import { Botao } from '../Botao'
import type { Passagem } from '../EscolherPassagem'
import css from './Atalhos.module.css'

/** Para onde o texto leva quando já tem capítulo. "Jo 3" pode ser João ou Jó; "coríntios 13", os dois. */
export const destinos = (p: Pedido | null): Passagem[] => (p?.tipo === 'ok' && p.c ? [p.l, ...p.outros].map((l) => ({ l, c: p.c!, v: p.v, ate: p.ate })) : [])

/** Botões "Ir para" de quem digitou uma referência ou, se ela não existe, o que existe. */
export function Atalhos({
  pedido,
  recado,
  fala,
  aoLer,
  aoAbrirLivro,
}: {
  pedido: Pedido | null
  /** O que dizer quando não é uma referência. */
  recado?: string
  /** O mesmo, só para o leitor de tela. */
  fala?: string
  aoLer: (p: Passagem) => void
  aoAbrirLivro: (l: string) => void
}) {
  const para = destinos(pedido)
  const fora = pedido?.tipo === 'fora' ? pedido : null
  const visivel = fora?.mensagem ?? recado
  return (
    <div className={visivel || para.length ? css.atalhos : undefined}>
      {/* Sempre na página, para o leitor de tela anunciar cada mudança. */}
      <p role="status" className={visivel ? undefined : 'so'}>
        {visivel ?? (para.length ? `Ir para ${para.map((p) => formatar(p)).join(' ou ')}` : fala)}
      </p>
      {fora && (
        <Botao variante="ler" cheio onClick={() => (fora.c ? aoLer({ l: fora.l, c: fora.c }) : aoAbrirLivro(fora.l))}>
          Ir para {formatar({ l: fora.l, c: fora.c })}
        </Botao>
      )}
      {para.map((p, i) => (
        <Botao key={p.l} variante={i ? 'suave' : 'ler'} cheio onClick={() => aoLer(p)}>
          Ir para {formatar(p)}
        </Botao>
      ))}
    </div>
  )
}
