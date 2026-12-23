'use client'
import { useEffect, useId, useLayoutEffect, useRef, type CSSProperties } from 'react'
import { guardarPartida, itensVistos, marcarVistos } from '@/dados/jogo'
import { useAoAbrir, useNaAba } from '@/dados/naAba'
import { errou } from '@/dados/rever'
import { tocar as som } from '@/dados/som'
import { falaSolta, type Fala } from '@/nucleo/jogos'
import { NOME_DO_NIVEL } from '@/nucleo/perguntas'
import { PONTOS } from '@/nucleo/quiz'
import { pesosDasPalavras } from '@/nucleo/texto'
import { SemTexto } from '../complete/SemTexto'
import { assentar } from '../jogo/assentar'
import { Barra } from '../jogo/Barra'
import { Campo } from '../jogo/Campo'
import { Resultado } from '../jogo/Resultado'
import { Retorno } from '../jogo/Retorno'
import { useTextos } from '../jogo/useTextos'
import { Opcoes, type Opcao } from '../quem/Opcoes'
import { mostrarRetorno, useAoDeixar, useTeclas, useUmToque } from '../quem/toques'
import mesa from '../vf/Mesa.module.css'
import { maiorPalavra, Retalho } from '../vf/Retalho'
import css from './disse.module.css'
import { acertou, confere, FALAS, noMeio, novaPartida, porId, totais, type Partida } from './partida'

/** A mesma de --coluna, em Mesa.module.css. */
const LARGURA = 840
const tamanho = (letras: number) => (letras <= 40 ? 36 : letras <= 80 ? 31 : letras <= 120 ? 27 : 24)

type Mudar = (x: Partida | null | ((a: Partida | null) => Partida | null)) => void

const guardar = (p: Partida, mudar: Mudar, deNovo = false) =>
  void guardarPartida({ jogo: 'disse', ...totais(p.itens) }, new Date(p.inicio), deNovo).then((ok) => ok === (p.guardou !== false) || mudar((a) => a && { ...a, guardou: ok }))

const aFala = (f: Fala, textos?: ReadonlyMap<string, string>) => {
  const texto = textos?.get(f.ref)
  return texto && `“${falaSolta(texto, f.de, f.ate)}”`
}

export function QuemDisse() {
  const [p, mudar, esquecer] = useNaAba<Partida | null>('graoagrao.disse', () => null, confere)
  const { textos, erro, tentar } = useTextos(p?.itens.map((i) => porId(i.id).ref))
  const umToque = useUmToque()
  useEffect(() => {
    if (p === null) void itensVistos('disse').then((v) => mudar((a) => a ?? novaPartida(v)))
  }, [p, mudar])
  useAoAbrir(p, (x) => x?.itens.every((i) => i.escolhido !== undefined) && guardar(x, mudar, true))

  if (p?.atual === FALAS && (textos || erro))
    return (
      <div {...umToque}>
        <Fim p={p} textos={textos} deNovo={() => mudar(null)} esquecer={esquecer} />
      </div>
    )
  const fala = p && p.atual < FALAS && aFala(porId(p.itens[p.atual].id), textos)
  if (p && fala)
    return (
      <div {...umToque} className={mesa.corta}>
        <Vez key={`${p.inicio}/${p.atual}`} p={p} fala={fala} mudar={mudar} />
      </div>
    )
  return (
    <Campo cor="anil" largura={LARGURA}>
      <Barra />
      {erro ? <SemTexto tentar={tentar} /> : <h1 className={mesa.titulo}>Quem disse?</h1>}
    </Campo>
  )
}

/** Uma fala, os 4 nomes e, depois da resposta, o nome de quem disse embaixo do balão. */
function Vez({ p, fala, mudar }: { p: Partida; fala: string; mudar: Mudar }) {
  const item = p.itens[p.atual]
  const f = porId(item.id)
  const respondeu = item.escolhido !== undefined
  const certo = acertou(item)
  const ultima = p.atual === FALAS - 1
  const { pontos } = totais(p.itens)
  const id = useId()
  const alto = useRef<HTMLHeadingElement>(null)
  const balao = useRef<HTMLQuoteElement>(null)
  const quem = useRef<HTMLDivElement>(null)
  const opcoes = useRef<HTMLDivElement>(null)
  /** Onde o balão, os nomes e o nome certo estavam na hora do toque. */
  const antes = useRef<{ balao: number; opcoes: number; nome: DOMRect }>(null)

  useEffect(() => {
    if (respondeu) return mostrarRetorno()
    scrollTo({ top: 0, behavior: 'instant' })
    alto.current?.focus({ preventScroll: true })
  }, [respondeu])

  // O nome certo sai da peça e vai para baixo do balão.
  useLayoutEffect(() => {
    if (!respondeu) return
    const desfazer = assentar(opcoes.current!, { foco: quem.current })
    const a = antes.current
    antes.current = null
    if (!a || document.documentElement.dataset.calmo === 'true') return desfazer
    const mola = { easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'backwards' } as const
    for (const [e, de] of [
      [balao.current!, a.balao],
      [opcoes.current!, a.opcoes],
    ] as const)
      e.animate([{ transform: `translateY(${de - e.getBoundingClientRect().top}px)` }, { transform: 'none' }], { ...mola, duration: 260 })
    const para = quem.current!.getBoundingClientRect()
    quem.current!.animate([{ transform: `translate(${a.nome.left - para.left}px, ${a.nome.top - para.top}px)` }, { transform: 'none' }], { ...mola, duration: 480 })
    return desfazer
  }, [respondeu])

  function escolher(n: number) {
    const escolhido = item.nomes[n]
    if (respondeu || !escolhido) return
    const topo = (e: Element) => e.getBoundingClientRect().top
    antes.current = { balao: topo(balao.current!), opcoes: topo(opcoes.current!), nome: opcoes.current!.querySelectorAll('button')[item.nomes.indexOf(f.quem)].getBoundingClientRect() }
    som(escolhido === f.quem ? 'certo' : 'quase')
    const itens = p.itens.map((x) => (x === item ? { ...item, escolhido } : x))
    mudar({ ...p, itens, ...(ultima && { guardou: true }) })
    void marcarVistos('disse', [item.id])
    if (escolhido !== f.quem) void errou(`disse/${item.id}`)
    // A partida já acabou aqui: quem for ler e não voltar não perde os pontos.
    if (ultima) guardar({ ...p, itens }, mudar)
  }
  const seguir = () => {
    if (ultima) som('fim')
    mudar({ ...p, atual: p.atual + 1 })
  }
  useTeclas(escolher, respondeu ? seguir : undefined)

  const opcao = (texto: string): Opcao => {
    if (!respondeu) return { texto, estado: 'livre' }
    if (texto === f.quem) return { texto, estado: 'certa', selo: certo ? 'Certo' : 'Resposta' }
    return texto === item.escolhido ? { texto, estado: 'errada', selo: 'Não foi essa' } : { texto, estado: 'fora' }
  }

  return (
    <Campo
      cor="anil"
      largura={LARGURA}
      retorno={
        respondeu && (
          <Retorno referencia={f.ref} acertou={certo} seguir={{ nome: ultima ? 'Ver resultado' : 'Próxima', aoTocar: seguir }}>
            {certo ? 'Isso!' : `Não foi essa. A resposta é ${noMeio(f.quem)}.`} {f.contexto}
          </Retorno>
        )
      }
    >
      <Barra passos={p.itens.map((x, i) => (x.escolhido !== undefined ? (acertou(x) ? 'certa' : 'errada') : i === p.atual ? 'agora' : 'falta'))}>
        <span key={pontos} className={mesa.pontos}>
          {pontos} pontos
        </span>
      </Barra>
      <div className={mesa.jogo}>
        <div className={mesa.alto}>
          <h1 ref={alto} tabIndex={-1} aria-describedby={id} className={mesa.titulo}>
            Quem disse?
          </h1>
          <p className={mesa.nivel}>
            {NOME_DO_NIVEL[f.nivel]}, vale {PONTOS[f.nivel]} pontos
          </p>
        </div>
        <figure className={mesa.mesa}>
          <blockquote ref={balao} className={css.balao}>
            <Retalho className={css.retalho}>
              <p id={id} style={{ '--tam': `${tamanho(fala.length)}px`, '--l': maiorPalavra(fala) } as CSSProperties}>
                {fala}
              </p>
            </Retalho>
          </blockquote>
          <figcaption>
            {respondeu ? (
              <div ref={quem} className={css.quem}>
                <Retalho costura className={css.nome}>
                  {f.quem}
                </Retalho>
              </div>
            ) : (
              <span className={css.falta} aria-hidden="true">
                ?
              </span>
            )}
          </figcaption>
        </figure>
        <div ref={opcoes} className={mesa.baixo}>
          <Opcoes rotulo="Quem disse?" opcoes={item.nomes.map(opcao)} aoEscolher={escolher} />
        </div>
      </div>
    </Campo>
  )
}

function Fim({ p, textos, deNovo, esquecer }: { p: Partida; textos?: ReadonlyMap<string, string>; deNovo: () => void; esquecer: () => void }) {
  useAoDeixar(esquecer)
  const { pontos, certas, total } = totais(p.itens)
  const falas = p.itens.map((i) => porId(i.id))
  return (
    <Campo cor="jenipapo">
      <Resultado
        titulo={certas === total ? `Você acertou todas as ${total}` : certas ? `Você acertou ${certas} de ${total}` : `${total} falas para conhecer`}
        pesos={falas.flatMap((f) => pesosDasPalavras(aFala(f, textos) ?? f.contexto))}
        reler={falas.filter((_, i) => !acertou(p.itens[i])).map((f) => ({ texto: aFala(f, textos) ?? f.quem, apoio: `${f.quem}. ${f.contexto}`, ref: f.ref }))}
        novo={{ nome: 'Jogar de novo', aoTocar: deNovo }}
        guardou={p.guardou}
      >
        {pontos > 0 ? `Você ganhou ${pontos} pontos.` : 'Boa hora para ler cada uma na Bíblia.'} Este tecido foi feito com as palavras das falas.
      </Resultado>
    </Campo>
  )
}
