import { Fragment, memo, type MouseEvent, type ReactNode, type Ref } from 'react'
import { Icone } from '@/componentes/Icone'
import { NOME_COR, type Cor, type DoCapitulo } from '@/dados/banco'
import { numeroDe } from '@/nucleo/texto'
import type { Parte, Versiculo } from '@/nucleo/tipos'
import css from './Texto.module.css'

type AbrirNota = (v: number, parte: number) => void

/** O bloco 18-19 mostra o que foi guardado em qualquer um dos dois números. */
export function noBloco<T>(x: Versiculo, ler: (v: number) => T | undefined): T | undefined {
  for (let v = x.v; v <= (x.ate ?? x.v); v++) {
    const achado = ler(v)
    if (achado) return achado
  }
}

/** Texto com palavras do tradutor em itálico, citações e sinais de nota. Os sinais não entram no texto copiado. */
export function Partes({ p, v = 0, notas, numero, aoAbrirNota }: { p: Parte[]; v?: number; notas: boolean; numero?: ReactNode; aoAbrirNota: AbrirNota }) {
  const saida: ReactNode[] = []
  p.forEach((x, i) => {
    if (typeof x === 'string') saida.push(x)
    else if ('a' in x) saida.push(<i key={i}>{x.a}</i>)
    else if ('r' in x)
      saida.push(
        <span key={i} className={css.citacao}>
          {' '}
          {x.r}
        </span>,
      )
    else if (notas) {
      const sinal = <button key={i} type="button" className={css.sinal} aria-label={v ? `Nota do versículo ${v}` : 'Nota do título'} onClick={() => aoAbrirNota(v, i)} />
      const antes = saida.at(-1)
      if (typeof antes !== 'string') return void saida.push(sinal)
      // A última palavra e o sinal andam juntos: o sinal nunca começa uma linha.
      const corte = antes.lastIndexOf(' ') + 1
      saida[saida.length - 1] = antes.slice(0, corte)
      saida.push(
        <span key={i} className={css.junto}>
          {antes.slice(corte)}
          {sinal}
        </span>,
      )
    }
  })
  if (!numero) return saida
  const [primeira, ...resto] = saida
  if (typeof primeira !== 'string') return [<Fragment key="n">{numero}</Fragment>, ...saida]
  const corte = primeira.indexOf(' ')
  return [
    <span key="n" className={css.junto}>
      {numero}
      {corte < 0 ? primeira : primeira.slice(0, corte)}
    </span>,
    corte < 0 ? '' : primeira.slice(corte),
    ...resto,
  ]
}

const Verso = memo(function Verso({
  x,
  corrido,
  notas,
  cor,
  favorito,
  anotado,
  escolhido,
  realce,
  aoAbrirNota,
  aoAbrirAnotacao,
}: {
  x: Versiculo
  corrido: boolean
  notas: boolean
  cor?: Cor
  favorito: boolean
  anotado: boolean
  escolhido: boolean
  realce: boolean
  aoAbrirNota: AbrirNota
  aoAbrirAnotacao: (v: number) => void
}) {
  const Caixa = corrido ? 'span' : 'p'
  const n = numeroDe(x)
  const numero = (
    <button type="button" data-numero className={`${css.numero} ${x.ate ? css.duplo : ''}`} aria-pressed={escolhido} aria-label={x.ate ? `Versículos ${x.v} e ${x.ate}` : `Versículo ${n}`}>
      {n}
    </button>
  )
  return (
    <Caixa data-v={x.v} data-cor={cor} className={`${css.verso} ${cor ? css.marcado : ''} ${escolhido ? css.escolhido : ''} ${realce ? css.realce : ''}`}>
      {!corrido && numero}
      <Partes p={x.p} v={x.v} notas={notas || Boolean(x.aviso)} numero={corrido && numero} aoAbrirNota={aoAbrirNota} />
      {cor && <span className={`so ${css.aparte}`}> (marcado de {NOME_COR[cor].toLowerCase()})</span>}
      {(favorito || anotado) && ' '}
      {favorito && (
        <span className={css.favorito}>
          <Icone nome="favorito" tamanho={16} cheio />
          <span className="so">Favorito</span>
        </span>
      )}
      {anotado && (
        <button type="button" className={css.anotado} aria-label={`Sua anotação no versículo ${n}`} onClick={() => aoAbrirAnotacao(x.v)}>
          <Icone nome="nota" tamanho={17} />
        </button>
      )}
    </Caixa>
  )
})

/**
 * Os versículos do capítulo. `folha` entra logo depois do primeiro versículo escolhido:
 * na tela ela fica presa na base, mas no teclado vem em seguida, e dá para voltar e somar outro versículo.
 */
export function Texto({
  ref,
  versos,
  dados,
  corrido,
  notas,
  escolhidos,
  realce,
  aoTocar,
  aoAbrirNota,
  aoAbrirAnotacao,
  ancora,
  folha,
}: {
  ref: Ref<HTMLDivElement>
  versos: Versiculo[]
  dados: DoCapitulo
  corrido: boolean
  notas: boolean
  escolhidos: readonly number[]
  realce: number | null
  aoTocar: (v: number) => void
  aoAbrirNota: AbrirNota
  aoAbrirAnotacao: (v: number) => void
  ancora: number | null
  folha: ReactNode
}) {
  const tocou = (e: MouseEvent) => {
    const alvo = e.target as HTMLElement
    const numero = alvo.closest('[data-numero]')
    if (!numero && alvo.closest('button, a, dialog')) return
    // Quem arrastou para selecionar um trecho quer copiar, não escolher o versículo.
    if (!numero && !(getSelection()?.isCollapsed ?? true)) return
    const verso = alvo.closest<HTMLElement>('[data-v]')
    if (!verso) return
    verso.querySelector<HTMLElement>('[data-numero]')?.focus({ preventScroll: true })
    aoTocar(Number(verso.dataset.v))
  }
  return (
    <div ref={ref} className={`${css.texto} ${corrido ? css.corrido : css.linhas}`} onClick={tocou}>
      {versos.map((x) => (
        <Fragment key={x.v}>
          <Verso
            x={x}
            corrido={corrido}
            notas={notas}
            cor={noBloco(x, (v) => dados.marcas.get(v))}
            favorito={Boolean(noBloco(x, (v) => dados.favoritos.has(v)))}
            anotado={dados.notas.some((n) => n.trecho.vs.at(-1)! >= x.v && n.trecho.vs.at(-1)! <= (x.ate ?? x.v))}
            escolhido={escolhidos.includes(x.v)}
            realce={realce === x.v}
            aoAbrirNota={aoAbrirNota}
            aoAbrirAnotacao={aoAbrirAnotacao}
          />{' '}
          {ancora === x.v && folha}
        </Fragment>
      ))}
    </div>
  )
}
