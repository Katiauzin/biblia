'use client'
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode, type Ref } from 'react'
import { tocar as som } from '@/dados/som'
import { pontoDe } from '@/dados/trilha'
import { comVao, falaSolta } from '@/nucleo/jogos'
import { mover } from '@/nucleo/ordem'
import { pesosDasPalavras } from '@/nucleo/texto'
import type { Capitulo } from '@/nucleo/tipos'
import { lerTrecho, nomeTrecho, textoDoTrecho } from '@/nucleo/trecho'
import type { Passo } from '@/nucleo/trilha'
import { Botao } from '../Botao'
import { Icone } from '../Icone'
import { assentar } from '../jogo/assentar'
import { Barra } from '../jogo/Barra'
import { Campo } from '../jogo/Campo'
import { Retorno } from '../jogo/Retorno'
import { Urdume } from '../jogo/Urdume'
import { balancar, useDesliza } from '../ordem/gestos'
import linha from '../ordem/Linha.module.css'
import { Painel } from '../ordem/Painel'
import { useArrasto } from '../ordem/useArrasto'
import { Opcoes, type Opcao } from '../quem/Opcoes'
import { mostrarRetorno, useTeclas } from '../quem/toques'
import { daVez, naBarra, opcoesDo, passoDe, respostaDe, type Aula, type Sorteio, type Vez } from './aula'
import css from './Exercicio.module.css'
import { FolhaDoTrecho } from './Passagem'
import { cor, temaDe } from './tema'

type De<T extends Passo['t']> = Extract<Passo, { t: T }>

/** O que cada tipo de exercício recebe. */
export interface Comum {
  item: Sorteio
  vez: Vez
  /** De onde vem o texto do versículo. Só completar e quem disse precisam dele. */
  cap?: Capitulo
  /** As cores dos fios desta parte. */
  fios: string[]
  h1: Ref<HTMLHeadingElement>
  responder: (certa: boolean, vez?: Omit<Vez, 'certa'>) => void
  /** Guarda o que ainda não é resposta: a ordem de agora, um par ligado. */
  mexer: (vez: Partial<Vez>) => void
  seguir: () => void
  /** Desenha a tela em volta. `retorno` é o que vai preso embaixo. */
  tela: (miolo: ReactNode, retorno: ReactNode) => ReactNode
  /** O retorno depois da resposta. `ref` é o que "Ver o versículo" destaca. Sem ele, mostra o trecho inteiro. */
  retorno: (texto: ReactNode, ref?: string) => ReactNode
}

/** Um exercício por vez, com a barra do que já foi e o trecho sempre à mão. */
export function Exercicio({ a, parte, cap, h1, responder, mexer, seguir }: { a: Aula; parte: number; cap: Capitulo } & Pick<Comum, 'h1' | 'responder' | 'mexer' | 'seguir'>) {
  const item = daVez(a)
  const p = passoDe(item)
  const { certa } = a.vez
  const [aberto, setAberto] = useState<readonly string[]>()
  const tema = temaDe(parte)
  const trecho = pontoDe(item.l)!.licao!.ref
  const ultimo = certa && a.fila.length === 1

  const comum: Comum = {
    item,
    vez: a.vez,
    cap,
    fios: [...tema.fios.map(cor), 'var(--claro)'],
    h1,
    responder,
    mexer,
    // Com o trecho aberto por cima, o teclado é dele.
    seguir: () => aberto || seguir(),
    retorno: (texto, ref) => (
      <Retorno
        acertou={certa}
        seguir={{ nome: ultimo ? 'Terminar' : 'Continuar', aoTocar: seguir }}
        ver={
          <Botao variante="ler" onClick={() => setAberto(ref ? [ref] : [])}>
            {ref ? 'Ver o versículo' : 'Ver o trecho'}
          </Botao>
        }
      >
        {certa ? 'Isso!' : 'Não foi essa.'} {texto} {!certa && <small className={css.volta}>Este exercício volta no fim.</small>}
      </Retorno>
    ),
    tela: (miolo, retorno) => (
      <Campo cor={tema.cor} largura={1080} retorno={retorno}>
        <Barra sair="/trilha" rotulo="Voltar à Trilha" passos={naBarra(a)}>
          <button type="button" className={css.trecho} aria-label="Trecho" onClick={() => setAberto([])}>
            <Icone nome="biblia" tamanho={22} />
            <span>Trecho</span>
          </button>
        </Barra>
        {item.primeira === false && certa === undefined && <p className={css.denovo}>Vamos de novo nesta.</p>}
        {miolo}
        {aberto && <FolhaDoTrecho cap={cap} trecho={trecho} realce={aberto} aoFechar={() => setAberto(undefined)} />}
      </Campo>
    ),
  }
  return <DoTipo {...comum} p={p} bloqueado={Boolean(aberto)} />
}

/** O exercício do tipo dele, na tela que receber: a da lição ou a de Para rever. */
export function DoTipo({ p, bloqueado, ...comum }: Comum & { p: Passo; bloqueado: boolean }) {
  if (p.t === 'ordem') return <Ordem {...comum} p={p} />
  if (p.t === 'pares') return <Pares {...comum} p={p} />
  return <Escolher {...comum} p={p} bloqueado={bloqueado} />
}

const nada = () => {}
/** Depois da resposta, a lista inteira aparece acima do retorno, sem esconder o começo dela. Em tela baixa ele não fica preso: rola até ele. */
function mostrarLista(lista: Element) {
  const retorno = lista.closest('main')!.lastElementChild!
  const { top, bottom } = lista.getBoundingClientRect()
  const sobra = bottom - innerHeight + retorno.getBoundingClientRect().height + 8
  if (getComputedStyle(retorno).position === 'sticky' && sobra > 0) scrollBy({ top: Math.min(sobra, top - 8), behavior: 'instant' })
  mostrarRetorno()
}
/** Até aqui a alternativa cabe em meia tela de 320 px. */
const CURTA = 13

/** Escolha, verdadeiro ou falso, completar o versículo e quem disse: tocar em uma alternativa. */
function Escolher({ item, vez, cap, fios, h1, responder, seguir, tela, retorno, p, bloqueado }: Comum & { p: De<'escolha' | 'vf' | 'lacuna' | 'disse'>; bloqueado: boolean }) {
  const opcoes = opcoesDo(p, item)
  const certaE = respostaDe(p)
  const { certa, escolhida } = vez
  const respondeu = certa !== undefined
  const id = useId()
  const pecas = useRef<HTMLDivElement>(null)
  const foco = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => (respondeu ? assentar(pecas.current!, { foco: foco.current }) : undefined), [respondeu])
  useEffect(() => {
    if (respondeu) mostrarRetorno()
  }, [respondeu])

  const escolher = (n: number) => {
    if (!respondeu && !bloqueado && opcoes[n] !== undefined) responder(opcoes[n] === certaE, { escolhida: opcoes[n] })
  }
  useTeclas(escolher, respondeu ? seguir : undefined)

  const opcao = (texto: string): Opcao => {
    if (!respondeu) return { texto, estado: 'livre' }
    if (texto === certaE) return { texto, estado: 'certa', selo: certa ? 'Certo' : 'Resposta' }
    return texto === escolhida ? { texto, estado: 'errada', selo: 'Não foi essa' } : { texto, estado: 'fora' }
  }

  const verso = p.t === 'lacuna' || p.t === 'disse' ? textoDoTrecho(cap!, lerTrecho(p.ref)!) : ''
  const fala = p.t === 'disse' ? falaSolta(verso, p.de, p.ate) : ''
  const vao = p.t === 'lacuna' ? comVao(verso, p.i) : undefined
  const titulo = { escolha: p.t === 'escolha' ? p.pergunta : '', vf: 'Verdadeiro ou falso?', lacuna: 'Complete o versículo', disse: 'Quem disse isto?' }[p.t]
  const explica = p.t === 'escolha' || p.t === 'vf' ? p.explicacao : vao ? `O versículo diz “${vao.palavra}”.` : `${quemFoi(certaE)}. ${(p as De<'disse'>).contexto}`

  return tela(
    <div className={css.vez}>
      <div className={css.pergunta}>
        <h1 ref={h1} tabIndex={-1} aria-describedby={p.t === 'escolha' ? undefined : id} className={p.t === 'escolha' ? css.grande : css.titulo} data-longa={titulo.length > 60}>
          {titulo}
        </h1>
        {p.t === 'vf' && (
          <p id={id} className={css.grande} data-longa={p.texto.length > 60}>
            {p.texto}
          </p>
        )}
        {fala && (
          <blockquote id={id} className={css.fala} data-longa={fala.length > 70}>
            “{fala}”
          </blockquote>
        )}
        {vao && <Lacuna id={id} vao={vao} longa={verso.length > 90} cheio={respondeu} certo={certa} palavra={foco} />}
      </div>
      <Urdume pesos={pesosDasPalavras(fala || verso || (p.t === 'vf' ? p.texto : titulo))} pronto={respondeu} cores={fios} />
      <div ref={pecas} className={css.pecas}>
        <Opcoes rotulo="Alternativas" duas={opcoes.every((o) => o.length <= CURTA)} opcoes={opcoes.map(opcao)} aoEscolher={escolher} />
      </div>
    </div>,
    respondeu && retorno(<>{explica} <strong>{nomeTrecho(lerTrecho(p.ref)!)}</strong></>, p.ref),
  )
}

/** Um vão do tamanho da palavra: nada muda de linha quando ela entra. */
function Lacuna({ id, vao, longa, cheio, certo, palavra }: { id: string; vao: { antes: string; palavra: string; depois: string }; longa: boolean; cheio: boolean; certo?: boolean; palavra: Ref<HTMLSpanElement> }) {
  // A pontuação grudada na palavra não pode ir sozinha para outra linha.
  const [, inicio, abre] = /^(.*?)(\S*)$/s.exec(vao.antes)!
  const [, fecha, resto] = /^(\S*)(.*)$/s.exec(vao.depois)!
  return (
    <p id={id} className={css.verso} data-longa={longa}>
      {inicio}
      <span className={css.junto}>
        {abre}
        <span className={css.vao} data-cheio={cheio}>
          {!cheio && <span className="so">(palavra que falta)</span>}
          <span ref={palavra} className={css.palavra} data-certo={certo} aria-hidden={!cheio}>
            {vao.palavra}
          </span>
        </span>
        {fecha}
      </span>
      {resto}
    </p>
  )
}

/** Os acontecimentos fora de ordem: mover e conferir uma vez. */
function Ordem({ vez, fios, h1, responder, mexer, seguir, tela, retorno, p }: Comum & { p: De<'ordem'> }) {
  const { certa } = vez
  const ordem = vez.ordem!
  const respondeu = certa !== undefined
  const lista = useRef<HTMLOListElement>(null)
  const marcar = useDesliza(lista)
  const [disse, setDisse] = useState('')

  function levar(de: number, para: number) {
    marcar()
    if (de === para) return
    som('toque')
    mexer({ ordem: mover(ordem, de, para) })
    setDisse(`Agora no lugar ${para + 1} de ${ordem.length}: ${p.eventos[ordem[de]].texto}`)
  }
  const { arrasto, pegar, desvio } = useArrasto(lista, levar)

  /** O botão usado: depois da troca, o foco continua no mesmo acontecimento. */
  const focar = useRef<{ evento: number; passo: number }>(null)
  useEffect(() => {
    const f = focar.current
    focar.current = null
    if (!f) return
    const [sobe, desce] = lista.current!.querySelectorAll<HTMLButtonElement>(`[data-d="${f.evento}"] button`)
    const [quer, outro] = f.passo < 0 ? [sobe, desce] : [desce, sobe]
    ;(quer.disabled ? outro : quer).focus()
  }, [ordem])
  function passo(i: number, passo: number, e: MouseEvent) {
    if (arrasto) return
    if (!e.detail) focar.current = { evento: ordem[i], passo }
    levar(i, i + passo)
  }
  function conferir() {
    if (arrasto) return
    marcar()
    responder(ordem.every((e, i) => e === i))
  }
  useTeclas(nada, respondeu ? seguir : undefined)
  useEffect(() => {
    if (respondeu) mostrarLista(lista.current!)
  }, [respondeu])

  const lugar = (i: number) => (arrasto ? (i === arrasto.de ? arrasto.para : i + Math.sign(desvio(i))) : i) + 1
  // Depois da resposta a lista fica na ordem certa. O que a pessoa já tinha no lugar aparece cheio.
  const naTela = respondeu ? p.eventos.map((_, i) => i) : ordem
  return tela(
    <div className={css.ordem}>
      <h1 ref={h1} tabIndex={-1} className={css.titulo}>
        Ponha na ordem em que aconteceu
      </h1>
      <p className="so" role="status">
        {disse}
      </p>
      <Urdume pesos={p.eventos.flatMap((e) => pesosDasPalavras(e.texto))} pronto={respondeu} cores={fios} />
      <ol ref={lista} className={linha.fio} data-arrasta={arrasto ? '' : undefined}>
        {naTela.map((e, i) => {
          const { texto, ref } = p.eventos[e]
          const certo = respondeu && ordem[i] === i
          const y = desvio(i)
          return (
            <li key={e} data-d={e} data-certo={certo} data-pega={arrasto?.de === i ? '' : undefined} style={{ '--n': i, ...(y && { transform: `translateY(${y}px)` }) } as CSSProperties}>
              <span className={linha.numero} onPointerDown={respondeu ? undefined : (x) => pegar(x, i)}>
                {lugar(i)}
              </span>
              <div className={linha.peca}>
                <span>
                  {texto}
                  {respondeu && <small>{nomeTrecho(lerTrecho(ref)!)}</small>}
                  {certo && !certa && (
                    <em>
                      <Icone nome="certo" tamanho={16} traco={3.4} />
                      Você acertou o lugar
                    </em>
                  )}
                </span>
                {!respondeu && (
                  <span className={linha.setas}>
                    <button type="button" aria-label={`Subir: ${texto}`} disabled={!i} onClick={(x) => passo(i, -1, x)}>
                      <Icone nome="sobe" tamanho={22} traco={2.6} />
                    </button>
                    <button type="button" aria-label={`Descer: ${texto}`} disabled={i === ordem.length - 1} onClick={(x) => passo(i, 1, x)}>
                      <Icone nome="desce" tamanho={22} traco={2.6} />
                    </button>
                  </span>
                )}
              </div>
            </li>
          )
        })}
      </ol>
    </div>,
    respondeu ? (
      retorno('Foi nesta ordem que aconteceu.')
    ) : (
      <Painel acoes={<Botao onClick={conferir}>Conferir</Botao>}>Arraste pelo número ou use os botões.</Painel>
    ),
  )
}

/** Ligar dois a dois. O par ligado sobe e fica costurado. */
function Pares({ item, vez, fios, h1, responder, mexer, seguir, tela, retorno, p }: Comum & { p: De<'pares'> }) {
  const ligados = vez.ligados ?? []
  const respondeu = vez.certa !== undefined
  const [pego, setPego] = useState<{ lado: 'a' | 'b'; n: number }>()
  // A conta muda a cada aviso: o mesmo texto duas vezes seguidas também é falado.
  const [disse, mudarDisse] = useState({ n: 0, texto: '' })
  const setDisse = (texto: string) => mudarDisse(({ n }) => ({ n: n + 1, texto }))
  const mesa = useRef<HTMLDivElement>(null)
  const marcar = useDesliza(mesa)
  const focar = useRef(false)
  useEffect(() => {
    if (!focar.current) return
    focar.current = false
    mesa.current!.querySelector<HTMLElement>('[data-lado="a"] button')?.focus()
  }, [ligados.length])
  useTeclas(nada, respondeu ? seguir : undefined)
  useEffect(() => {
    if (respondeu) mostrarLista(mesa.current!.querySelector('ul')!)
  }, [respondeu])

  function tocar(lado: 'a' | 'b', n: number, e: MouseEvent) {
    // Outro do mesmo lado troca a escolha. O mesmo de novo a desfaz.
    if (!pego || pego.lado === lado) return setPego(pego?.n === n ? undefined : { lado, n })
    setPego(undefined)
    // Dois itens com o mesmo texto do outro lado valem um pelo outro.
    const [a, b] = lado === 'a' ? [n, pego.n] : [pego.n, n]
    if (p.pares[a].b !== p.pares[b].b) {
      balancar(e.currentTarget)
      balancar(mesa.current!.querySelector(`[data-lado="${pego.lado}"] [data-d="${pego.lado}${pego.n}"]`))
      setDisse('Esses dois não combinam. Tente outro.')
      som('quase')
      return mexer({ errou: true })
    }
    marcar()
    const novos = [...ligados, a]
    setDisse(`${p.pares[a].a}: ${p.pares[a].b}`)
    if (novos.length === p.pares.length) return responder(!vez.errou, { ligados: novos })
    som('junta')
    focar.current = !e.detail
    mexer({ ligados: novos })
  }
  const lado = (qual: 'a' | 'b', ordem: readonly number[]) => (
    <div role="group" aria-label={qual === 'a' ? 'De um lado' : 'Do outro lado'} data-lado={qual}>
      {ordem
        .filter((n) => !ligados.includes(n))
        .map((n) => (
          <button key={n} type="button" data-d={qual + n} aria-pressed={pego?.lado === qual && pego.n === n} onClick={(e) => tocar(qual, n, e)}>
            {p.pares[n][qual]}
          </button>
        ))}
    </div>
  )
  return tela(
    <div className={css.pares} ref={mesa}>
      <h1 ref={h1} tabIndex={-1} className={css.titulo}>
        Ligue os que combinam
      </h1>
      <p role="status" className={css.dica}>
        {!respondeu && <span key={disse.n}>{disse.texto || 'Toque em um de cada lado.'}</span>}
      </p>
      <Urdume pesos={p.pares.flatMap((x) => pesosDasPalavras(`${x.a} ${x.b}`))} pronto={respondeu} cores={fios} />
      {ligados.length > 0 && (
        <ul aria-label="Já ligados">
          {ligados.map((n) => (
            <li key={n}>
              <span data-d={`a${n}`}>{p.pares[n].a}</span>
              <span data-d={`b${n}`}>{p.pares[n].b}</span>
            </li>
          ))}
        </ul>
      )}
      {!respondeu && (
        <div className={css.lados}>
          {lado('a', item.esquerda!)}
          {lado('b', item.ordem)}
        </div>
      )}
    </div>,
    respondeu && retorno(vez.certa ? 'Todos ligados.' : 'Os pares são estes.'),
  )
}

/** "Foi Caim", "Foi a mulher", "Foram os discípulos": no meio da frase, o artigo perde a maiúscula. */
const quemFoi = (quem: string) => `${/^(Os|As|Uns|Umas) /.test(quem) ? 'Foram' : 'Foi'} ${quem.replace(/^(O|A|Um|Uma)s? /, (x) => x.toLowerCase())}`
