import { Fragment, memo, useMemo, type MouseEvent, type ReactNode, type Ref } from 'react'
import { Icone } from '@/componentes/Icone'
import { NOME_COR, type Cor, type DoCapitulo, type NotaDoCapitulo } from '@/dados/banco'
import { trechos } from '@/nucleo/referencia'
import { numeroDe } from '@/nucleo/texto'
import type { Capitulo, Parte, Versiculo } from '@/nucleo/tipos'
import { nomeTrecho, versosDoTrecho, type Trecho } from '@/nucleo/trecho'
import css from './Texto.module.css'

type AbrirNota = (v: number, parte: number) => void

/** O pedaço da palavra que não se solta do número antes dela ou do sinal depois. Só as letras da ponta: a palavra inteira pode não caber na linha. */
const COMECO = /^[^\p{L}\s]*\p{L}{0,2}/u
const FIM = /\p{L}{0,2}[^\p{L}\s]*$/u

/** O bloco 18-19 mostra o que foi guardado em qualquer um dos dois números. */
export function noBloco<T>(x: Versiculo, ler: (v: number) => T | undefined): T | undefined {
  for (let v = x.v; v <= (x.ate ?? x.v); v++) {
    const achado = ler(v)
    if (achado) return achado
  }
}

/** O que as anotações da pessoa põem em um versículo. */
interface Anotado {
  /** As que terminam aqui: cada uma ganha um sinal. */
  terminam: NotaDoCapitulo[]
  /** O mesmo trecho segue no versículo de baixo, e o fio não se interrompe. */
  segue: boolean
}
function anotadosEm(cap: Capitulo, notas: readonly NotaDoCapitulo[]) {
  const mapa = new Map<number, Anotado>()
  for (const n of notas) {
    const vs = versosDoTrecho(cap, n.trecho)
    vs.forEach((x, i) => {
      const a = mapa.get(x.v) ?? { terminam: [], segue: false }
      if (i === vs.length - 1) a.terminam.push(n)
      else a.segue ||= cap.versos[cap.versos.indexOf(x) + 1] === vs[i + 1]
      mapa.set(x.v, a)
    })
  }
  return mapa
}

/** Quem fala em Cântico dos Cânticos, ou a letra hebraica no Salmo 119. */
const rotulo = (chave: number, texto: string, nota?: ReactNode) => (
  <span key={chave} className={css.rotulo} data-rotulo>
    {texto}
    {nota}
  </span>
)

/**
 * Texto com palavras do tradutor em itálico, citações e sinais de nota. Os sinais não entram no texto copiado.
 * `desde` é a posição da primeira parte no versículo, quando `p` é só um pedaço dele.
 */
export function Partes({ p, v = 0, desde = 0, notas, numero, aoAbrirNota }: { p: Parte[]; v?: number; desde?: number; notas: boolean; numero?: ReactNode; aoAbrirNota: AbrirNota }) {
  const saida: ReactNode[] = []
  p.forEach((x, i) => {
    if (typeof x === 'string') saida.push(x)
    else if ('o' in x) saida.push(x.o)
    else if ('s' in x) saida.push(rotulo(i, x.s))
    else if ('a' in x) saida.push(<i key={i}>{x.a}</i>)
    else if ('r' in x)
      saida.push(
        <span key={i} className={css.citacao}>
          {' '}
          {x.r}
        </span>,
      )
    else if (notas) {
      const sinal = <button key={i} type="button" className={css.sinal} aria-label={v ? `Nota do versículo ${v}` : 'Nota do título'} onClick={() => aoAbrirNota(v, desde + i)} />
      // A nota do rótulo entra nele, e os dois ficam na mesma linha.
      const deCima = p[i - 1]
      if (typeof deCima === 'object' && 's' in deCima) return void saida.splice(-1, 1, rotulo(i, deCima.s, sinal))
      const antes = saida.at(-1)
      if (typeof antes !== 'string') return void saida.push(sinal)
      // O sinal nunca começa uma linha.
      const corte = antes.search(FIM)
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
  const [comeco] = COMECO.exec(primeira)!
  return [
    <span key="n" className={css.junto}>
      {numero}
      {comeco}
    </span>,
    primeira.slice(comeco.length),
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
  anotado?: Anotado
  escolhido: boolean
  realce: boolean
  aoAbrirNota: AbrirNota
  aoAbrirAnotacao: (trecho: Trecho) => void
}) {
  const Caixa = corrido ? 'span' : 'p'
  const n = numeroDe(x)
  const numero = (
    <button type="button" data-numero className={`${css.numero} ${x.ate ? css.duplo : ''}`} aria-pressed={escolhido} aria-label={x.ate ? `Versículos ${x.v} e ${x.ate}` : `Versículo ${n}`}>
      {n}
    </button>
  )
  // Observação da edição, com a nota dela. Não é do versículo: fica fora da marcação e da cópia.
  const obs = x.p.findIndex((p) => typeof p === 'object' && 'o' in p)
  // Versículo que a versão só tem na nota: a observação toma o lugar do texto, e sem a nota ela não faria sentido.
  const semTexto = obs === 0
  const comNotas = notas || semTexto
  // Quem fala, em Cântico dos Cânticos, ou a letra do Salmo 119: fica em uma linha só dele, antes do número.
  const inicio = typeof x.p[0] === 'object' && 's' in x.p[0] ? x.p.findIndex((p) => typeof p === 'string' || 'a' in p) : 0
  const caixa = (
    <Caixa
      data-v={x.v}
      data-cor={cor}
      className={`${css.verso} ${cor ? css.marcado : ''} ${escolhido ? css.escolhido : ''} ${realce ? css.realce : ''} ${anotado ? css.comFio : ''} ${anotado?.segue ? css.segue : ''}`}
    >
      {!corrido && numero}
      {semTexto ? (
        <>
          {corrido && numero}
          <i className={css.semTexto}>
            <Partes p={x.p} v={x.v} notas aoAbrirNota={aoAbrirNota} />
          </i>
        </>
      ) : (
        <Partes p={x.p.slice(inicio, obs < 0 ? undefined : obs)} v={x.v} desde={inicio} notas={comNotas} numero={corrido && numero} aoAbrirNota={aoAbrirNota} />
      )}
      {cor && <span className={`so ${css.aparte}`}> (marcado de {NOME_COR[cor].toLowerCase()})</span>}
      {(favorito || Boolean(anotado?.terminam.length)) && ' '}
      {favorito && (
        <span className={css.favorito}>
          <Icone nome="favorito" tamanho={16} cheio />
          <span className="so">Favorito</span>
        </span>
      )}
      {anotado?.terminam.map(({ ref, trecho }) => (
        <button key={ref} type="button" className={css.anotado} aria-label={`Sua anotação em ${nomeTrecho(trecho)}`} onClick={() => aoAbrirAnotacao(trecho)}>
          <Icone nome="nota" tamanho={17} />
          {/* Com mais de um versículo, o sinal diz quais são. */}
          {trechos(trecho.vs) !== n && <span>{trechos(trecho.vs)}</span>}
        </button>
      ))}
    </Caixa>
  )
  if (obs <= 0 && !inicio) return caixa
  return (
    <>
      {inicio > 0 && <Partes p={x.p.slice(0, inicio)} v={x.v} notas={comNotas} aoAbrirNota={aoAbrirNota} />}
      {caixa}
      {obs > 0 && (
        <span className={css.observacao}>
          <Partes p={x.p.slice(obs)} v={x.v} desde={obs} notas={comNotas} aoAbrirNota={aoAbrirNota} />
        </span>
      )}
    </>
  )
})

/**
 * Os versículos do capítulo. `folha` entra logo depois do primeiro versículo escolhido:
 * na tela ela fica presa na base, mas no teclado vem em seguida, e dá para voltar e somar outro versículo.
 */
export function Texto({
  ref,
  cap,
  dados,
  corrido,
  grande,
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
  cap: Capitulo
  dados: DoCapitulo
  corrido: boolean
  /** Letra que precisa da linha toda em celular. */
  grande: boolean
  notas: boolean
  escolhidos: readonly number[]
  realce: readonly number[]
  aoTocar: (v: number) => void
  aoAbrirNota: AbrirNota
  aoAbrirAnotacao: (trecho: Trecho) => void
  ancora: number | null
  folha: ReactNode
}) {
  const anotados = useMemo(() => anotadosEm(cap, dados.notas), [cap, dados.notas])
  const tocou = (e: MouseEvent) => {
    const alvo = e.target as HTMLElement
    const numero = alvo.closest('[data-numero]')
    if (!numero && alvo.closest('button, a, dialog')) return
    // Quem arrastou para selecionar um trecho quer copiar, não escolher o versículo.
    if (!numero && !(getSelection()?.isCollapsed ?? true)) return
    const verso = alvo.closest<HTMLElement>('[data-v]')
    if (!verso) return
    // O contorno do foco é para quem usa o teclado. No toque, o tracejado já mostra o que foi escolhido.
    verso.querySelector<HTMLElement>('[data-numero]')?.focus({ preventScroll: true, focusVisible: e.detail === 0 })
    aoTocar(Number(verso.dataset.v))
  }
  return (
    <div ref={ref} className={`${css.texto} ${corrido ? css.corrido : css.linhas} ${grande ? css.grande : ''}`} onClick={tocou}>
      {cap.versos.map((x) => (
        <Fragment key={x.v}>
          <Verso
            x={x}
            corrido={corrido}
            notas={notas}
            cor={noBloco(x, (v) => dados.marcas.get(v))}
            favorito={Boolean(noBloco(x, (v) => dados.favoritos.has(v)))}
            anotado={anotados.get(x.v)}
            escolhido={escolhidos.includes(x.v)}
            realce={realce.includes(x.v)}
            aoAbrirNota={aoAbrirNota}
            aoAbrirAnotacao={aoAbrirAnotacao}
          />{' '}
          {ancora === x.v && folha}
        </Fragment>
      ))}
    </div>
  )
}
