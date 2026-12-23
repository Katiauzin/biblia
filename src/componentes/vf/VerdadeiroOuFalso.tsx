'use client'
import { useEffect, useId, useLayoutEffect, useRef, type CSSProperties } from 'react'
import { guardarPartida, itensVistos, marcarVistos } from '@/dados/jogo'
import { useAoAbrir, useNaAba } from '@/dados/naAba'
import { errou } from '@/dados/rever'
import { tocar as som } from '@/dados/som'
import { NOME_DO_NIVEL } from '@/nucleo/perguntas'
import { pesosDasPalavras } from '@/nucleo/texto'
import { Icone } from '../Icone'
import { assentar } from '../jogo/assentar'
import { Barra } from '../jogo/Barra'
import { Campo } from '../jogo/Campo'
import { Peca, Pecas } from '../jogo/Pecas'
import { Resultado } from '../jogo/Resultado'
import { Retorno } from '../jogo/Retorno'
import { mostrarRetorno, useAoDeixar, useTeclas, useUmToque } from '../quem/toques'
import { acertou, confere, FRASES, novaPartida, porId, totais, VALE, type Partida } from './partida'
import mesa from './Mesa.module.css'
import { maiorPalavra, Retalho } from './Retalho'
import css from './vf.module.css'

/** A mesma de --coluna, em Mesa.module.css. */
const LARGURA = 840
/** Os dois lados, sempre nessa ordem. */
const LADOS = [
  { verdade: true, nome: 'Verdadeiro', icone: 'certo', teclas: '1 V ArrowLeft' },
  { verdade: false, nome: 'Falso', icone: 'fecha', teclas: '2 F ArrowRight' },
] as const
const TECLAS = { v: 0, arrowleft: 0, f: 1, arrowright: 1 }
const tamanho = (letras: number) => (letras <= 45 ? 40 : letras <= 70 ? 36 : letras <= 95 ? 32 : 28)

type Mudar = (x: Partida | null | ((a: Partida | null) => Partida | null)) => void

const guardar = (p: Partida, mudar: Mudar, deNovo = false) =>
  void guardarPartida({ jogo: 'vf', ...totais(p.itens) }, new Date(p.inicio), deNovo).then((ok) => ok === (p.guardou !== false) || mudar((a) => a && { ...a, guardou: ok }))

export function VerdadeiroOuFalso() {
  const [p, mudar, esquecer] = useNaAba<Partida | null>('graoagrao.vf', () => null, confere)
  const umToque = useUmToque()
  useEffect(() => {
    if (p === null) void itensVistos('vf').then((v) => mudar((a) => a ?? novaPartida(v)))
  }, [p, mudar])
  useAoAbrir(p, (x) => x?.itens.every((i) => i.disse !== undefined) && guardar(x, mudar, true))

  if (!p)
    return (
      <Campo cor="pau" largura={LARGURA}>
        <Barra />
        <h1 className={mesa.titulo}>Verdadeiro ou falso</h1>
      </Campo>
    )
  if (p.atual === FRASES)
    return (
      <div {...umToque}>
        <Fim p={p} deNovo={() => mudar(null)} esquecer={esquecer} />
      </div>
    )
  return (
    <div {...umToque} className={mesa.corta}>
      <Vez key={`${p.inicio}/${p.atual}`} p={p} mudar={mudar} />
    </div>
  )
}

/** Uma frase no retalho solto. A resposta costura o retalho no lado dele. */
function Vez({ p, mudar }: { p: Partida; mudar: Mudar }) {
  const item = p.itens[p.atual]
  const a = porId(item.id)
  const respondeu = item.disse !== undefined
  const certo = acertou(item)
  const ultima = p.atual === FRASES - 1
  const lado = LADOS.find((l) => l.verdade === a.verdade)!
  const { pontos } = totais(p.itens)
  const id = useId()
  const alto = useRef<HTMLHeadingElement>(null)
  const frase = useRef<HTMLDivElement>(null)
  const etiqueta = useRef<HTMLSpanElement>(null)
  const botoes = useRef<HTMLDivElement>(null)
  /** Onde o retalho e os botões estavam na hora do toque. */
  const antes = useRef<number[]>(null)
  const medir = () => [frase, botoes].map((r) => r.current!.getBoundingClientRect().top)

  useEffect(() => {
    if (respondeu) return mostrarRetorno()
    scrollTo({ top: 0, behavior: 'instant' })
    alto.current?.focus({ preventScroll: true })
  }, [respondeu])

  // A explicação entra embaixo e empurra a tela: o retalho e os botões deslizam em vez de pular.
  useLayoutEffect(() => {
    if (!respondeu) return
    const desfazer = assentar(botoes.current!, { foco: etiqueta.current })
    const de = antes.current
    antes.current = null
    if (!de || document.documentElement.dataset.calmo === 'true') return desfazer
    const para = medir()
    ;[frase, botoes].forEach((r, i) => r.current!.animate([{ transform: `translateY(${de[i] - para[i]}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }))
    return desfazer
  }, [respondeu])

  function escolher(n: number) {
    if (respondeu || !LADOS[n]) return
    antes.current = medir()
    som(LADOS[n].verdade === a.verdade ? 'certo' : 'quase')
    const itens = p.itens.map((x) => (x === item ? { ...item, disse: LADOS[n].verdade } : x))
    mudar({ ...p, itens, ...(ultima && { guardou: true }) })
    void marcarVistos('vf', [item.id])
    if (LADOS[n].verdade !== a.verdade) void errou(`vf/${item.id}`)
    // A partida já acabou aqui: quem for ler e não voltar não perde os pontos.
    if (ultima) guardar({ ...p, itens }, mudar)
  }
  const seguir = () => {
    if (ultima) som('fim')
    mudar({ ...p, atual: p.atual + 1 })
  }
  useTeclas(escolher, respondeu ? seguir : undefined, TECLAS)

  return (
    <Campo
      cor="pau"
      largura={LARGURA}
      retorno={
        respondeu && (
          <Retorno referencia={a.ref} acertou={certo} seguir={{ nome: ultima ? 'Ver resultado' : 'Próxima', aoTocar: seguir }}>
            {certo ? 'Isso!' : 'Não foi essa.'} A frase é {a.verdade ? 'verdadeira' : 'falsa'}. {a.explicacao}
          </Retorno>
        )
      }
    >
      <Barra passos={p.itens.map((x, i) => (x.disse !== undefined ? (acertou(x) ? 'certa' : 'errada') : i === p.atual ? 'agora' : 'falta'))}>
        <span key={pontos} className={mesa.pontos}>
          {pontos} pontos
        </span>
      </Barra>
      <div className={mesa.jogo}>
        <div className={mesa.alto}>
          <h1 ref={alto} tabIndex={-1} aria-describedby={id} className={mesa.titulo}>
            Verdadeiro ou falso
          </h1>
          <p className={mesa.nivel}>
            {NOME_DO_NIVEL[a.nivel]}, vale {VALE[a.nivel]} pontos
          </p>
        </div>
        <div className={mesa.mesa}>
          <div ref={frase} className={css.frase} data-lado={respondeu ? lado.icone : undefined}>
            <Retalho costura={respondeu} className={css.retalho}>
              <p id={id} style={{ '--tam': `${tamanho(a.texto.length)}px`, '--l': maiorPalavra(a.texto) } as CSSProperties}>
                {a.texto}
              </p>
            </Retalho>
            {respondeu && (
              <span ref={etiqueta} className={css.etiqueta} aria-hidden="true">
                <Icone nome={lado.icone} tamanho={22} traco={3.6} />
                {lado.nome}
              </span>
            )}
          </div>
        </div>
        <div ref={botoes} className={`${mesa.baixo} ${css.botoes}`}>
          <Pecas rotulo="A frase é" duas>
            {LADOS.map((l, n) => {
              const estado = !respondeu ? 'livre' : l === lado ? 'certa' : l.verdade === item.disse ? 'errada' : 'fora'
              return (
                <Peca
                  key={l.nome}
                  estado={estado}
                  selo={estado === 'certa' ? (certo ? 'Certo' : 'Resposta') : estado === 'errada' ? 'Não foi essa' : undefined}
                  className={`${css.lado} ${css[l.icone]}`}
                  aria-keyshortcuts={l.teclas}
                  aria-disabled={respondeu}
                  onClick={() => escolher(n)}
                >
                  {!respondeu && <Icone nome={l.icone} tamanho={34} traco={3} />}
                  {l.nome}
                </Peca>
              )
            })}
          </Pecas>
        </div>
      </div>
    </Campo>
  )
}

function Fim({ p, deNovo, esquecer }: { p: Partida; deNovo: () => void; esquecer: () => void }) {
  useAoDeixar(esquecer)
  const { pontos, certas, total } = totais(p.itens)
  const frases = p.itens.map((i) => porId(i.id))
  return (
    <Campo cor="jenipapo">
      <Resultado
        titulo={certas === total ? `Você acertou todas as ${total}` : certas ? `Você acertou ${certas} de ${total}` : `${total} frases para conferir`}
        pesos={frases.flatMap((a) => pesosDasPalavras(a.texto))}
        reler={frases.filter((_, i) => !acertou(p.itens[i])).map((a) => ({ texto: a.texto, apoio: `${a.verdade ? 'Verdadeiro' : 'Falso'}. ${a.explicacao}`, ref: a.ref }))}
        novo={{ nome: 'Jogar de novo', aoTocar: deNovo }}
        guardou={p.guardou}
      >
        {pontos > 0 ? `Você ganhou ${pontos} pontos.` : 'Boa hora para conferir cada uma na Bíblia.'} Este tecido foi feito com as palavras das frases.
      </Resultado>
    </Campo>
  )
}
