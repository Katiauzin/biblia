'use client'
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { guardarPartida, itensVistos, marcarVistos } from '@/dados/jogo'
import { useAoAbrir, useNaAba } from '@/dados/naAba'
import { comVao, palavrasDe } from '@/nucleo/jogos'
import { NOME_DO_NIVEL } from '@/nucleo/perguntas'
import { PONTOS } from '@/nucleo/quiz'
import { pesosDasPalavras } from '@/nucleo/texto'
import { Botao } from '../Botao'
import { assentar } from '../jogo/assentar'
import { Barra } from '../jogo/Barra'
import { Campo } from '../jogo/Campo'
import { Resultado } from '../jogo/Resultado'
import { Retorno } from '../jogo/Retorno'
import { useTextos } from '../jogo/useTextos'
import { Opcoes, type Opcao } from '../quem/Opcoes'
import { mostrarRetorno, useAoDeixar, useTeclas, useUmToque } from '../quem/toques'
import css from './complete.module.css'
import { acertou, confere, novaPartida, porId, tamanhoDaLetra, totais, VERSICULOS, type Partida } from './partida'

const LARGURA = 1080
/** Até aqui a palavra cabe em meia tela de 320 px. */
const CURTA = 11

type Mudar = (x: Partida | null | ((a: Partida | null) => Partida | null)) => void

const guardar = (p: Partida, mudar: Mudar, deNovo = false) =>
  void guardarPartida({ jogo: 'lacuna', ...totais(p.itens) }, new Date(p.inicio), deNovo).then((ok) => ok === (p.guardou !== false) || mudar((a) => a && { ...a, guardou: ok }))

export function Complete() {
  const [p, mudar, esquecer] = useNaAba<Partida | null>('graoagrao.complete', () => null, confere)
  const { textos, erro, tentar } = useTextos(p?.itens.map((i) => porId(i.id).ref))
  const umToque = useUmToque()
  useEffect(() => {
    if (p === null) void itensVistos('lacuna').then((v) => mudar((a) => a ?? novaPartida(v)))
  }, [p, mudar])
  useAoAbrir(p, (x) => x?.itens.every((i) => i.escolhida !== undefined) && guardar(x, mudar, true))

  if (p?.atual === VERSICULOS && (textos || erro))
    return (
      <div {...umToque}>
        <Fim p={p} textos={textos} deNovo={() => mudar(null)} esquecer={esquecer} />
      </div>
    )
  const texto = p && textos?.get(porId(p.itens[p.atual]?.id)?.ref)
  if (p && texto)
    return (
      <div {...umToque} className={css.corta}>
        <Vez key={`${p.inicio}/${p.atual}`} p={p} texto={texto} mudar={mudar} />
      </div>
    )
  return (
    <Campo cor="anil" largura={LARGURA}>
      <Barra />
      {erro ? <SemTexto tentar={tentar} /> : <h1 className={css.titulo}>Complete o versículo</h1>}
    </Campo>
  )
}

/** Um versículo com o vão, as 4 palavras e, depois da resposta, a referência. */
function Vez({ p, texto, mudar }: { p: Partida; texto: string; mudar: Mudar }) {
  const item = p.itens[p.atual]
  const l = porId(item.id)
  const v = comVao(texto, l.i)
  const respondeu = item.escolhida !== undefined
  const certo = acertou(item)
  const ultimo = p.atual === VERSICULOS - 1
  const id = useId()
  const alto = useRef<HTMLHeadingElement>(null)
  const palavra = useRef<HTMLSpanElement>(null)
  const opcoes = useRef<HTMLDivElement>(null)
  /** Onde a palavra certa e as opções estavam na hora do toque. */
  const antes = useRef<{ palavra: DOMRect; topo: number }>(null)

  useEffect(() => {
    if (respondeu) return mostrarRetorno()
    scrollTo({ top: 0, behavior: 'instant' })
    alto.current?.focus({ preventScroll: true })
  }, [respondeu])

  // A palavra certa sai da peça e entra no vão.
  useLayoutEffect(() => {
    if (!respondeu || !palavra.current || !opcoes.current) return
    const desfazer = assentar(opcoes.current, { foco: palavra.current })
    const a = antes.current
    antes.current = null
    if (!a || document.documentElement.dataset.calmo === 'true') return desfazer
    const para = palavra.current.getBoundingClientRect()
    const mola = { easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'backwards' } as const
    palavra.current.animate([{ transform: `translate(${a.palavra.left - para.left}px, ${a.palavra.top - para.top}px) scale(${a.palavra.height / para.height})` }, { transform: 'none' }], { ...mola, duration: 480 })
    opcoes.current.animate([{ transform: `translateY(${a.topo - opcoes.current.getBoundingClientRect().top}px)` }, { transform: 'none' }], { ...mola, duration: 260 })
    return desfazer
  }, [respondeu])

  function escolher(n: number) {
    const escolhida = item.palavras[n]
    if (respondeu || !escolhida) return
    const pecas = opcoes.current!.querySelectorAll('button > span:first-child')
    antes.current = { palavra: pecas[item.palavras.indexOf(l.palavra)].getBoundingClientRect(), topo: opcoes.current!.getBoundingClientRect().top }
    const itens = p.itens.map((x) => (x === item ? { ...item, escolhida } : x))
    mudar({ ...p, itens, ...(ultimo && { guardou: true }) })
    void marcarVistos('lacuna', [item.id])
    // A partida já acabou aqui: quem for ler e não voltar não perde os pontos.
    if (ultimo) guardar({ ...p, itens }, mudar)
  }
  const seguir = () => mudar({ ...p, atual: p.atual + 1 })
  useTeclas(escolher, respondeu ? seguir : undefined)

  const opcao = (texto: string): Opcao => {
    if (!respondeu) return { texto, estado: 'livre' }
    if (texto === l.palavra) return { texto, estado: 'certa', selo: certo ? 'Certo' : 'Resposta' }
    return texto === item.escolhida ? { texto, estado: 'errada', selo: 'Não foi essa' } : { texto, estado: 'fora' }
  }
  // A pontuação grudada na palavra não pode ir sozinha para outra linha.
  const [, inicio, abre] = /^(.*?)(\S*)$/s.exec(v.antes)!
  const [, fecha, resto] = /^(\S*)(.*)$/s.exec(v.depois)!

  return (
    <Campo
      cor="anil"
      largura={LARGURA}
      retorno={
        respondeu && (
          <Retorno referencia={l.ref} acertou={certo} seguir={{ nome: ultimo ? 'Ver resultado' : 'Próximo', aoTocar: seguir }}>
            {certo ? 'Isso!' : 'Não foi essa.'} O versículo diz “{v.palavra}”.
          </Retorno>
        )
      }
    >
      <Barra passos={p.itens.map((x, i) => (x.escolhida !== undefined ? (acertou(x) ? 'certa' : 'errada') : i === p.atual ? 'agora' : 'falta'))}>
        <span key={totais(p.itens).pontos} className={css.pontos}>
          {totais(p.itens).pontos} pontos
        </span>
      </Barra>
      <div className={css.jogo}>
        <div className={css.alto}>
          <h1 ref={alto} tabIndex={-1} aria-describedby={id} className={css.titulo}>
            Complete o versículo
          </h1>
          <p className={css.nivel}>
            {NOME_DO_NIVEL[l.nivel]}, vale {PONTOS[l.nivel]} pontos
          </p>
          <p id={id} className={css.verso} style={{ '--tam': `${tamanhoDaLetra(texto.length)}px` } as CSSProperties}>
            {inicio}
            <span className={css.junto}>
              {abre}
              <span className={css.vao} data-cheio={respondeu}>
                {!respondeu && <span className="so">(palavra que falta)</span>}
                <span ref={palavra} className={css.palavra} data-certo={certo} aria-hidden={!respondeu}>
                  {v.palavra}
                </span>
              </span>
              {fecha}
            </span>
            {resto}
          </p>
        </div>
        <Pano texto={texto} falta={l.i} cheio={respondeu} />
        <div ref={opcoes} className={css.opcoes}>
          <Opcoes rotulo="Palavras" duas={item.palavras.every((w) => w.length <= CURTA)} opcoes={item.palavras.map(opcao)} aoEscolher={escolher} />
        </div>
      </div>
    </Campo>
  )
}

/** O versículo em tecido: uma listra por palavra, com a falha onde falta a palavra. Só enfeite. */
const Pano = ({ texto, falta, cheio }: { texto: string; falta: number; cheio: boolean }) => (
  <div className={css.pano} data-cheio={cheio} aria-hidden="true">
    {palavrasDe(texto).map((w, i) => (
      <i key={i} style={{ '--w': w.length, '--n': i } as CSSProperties} data-falta={i === falta} />
    ))}
  </div>
)

function SemTexto({ tentar }: { tentar: () => void }) {
  const [tentando, setTentando] = useState(false)
  useEffect(() => {
    if (!tentando) return
    const t = setTimeout(() => setTentando(false), 1500)
    return () => clearTimeout(t)
  }, [tentando])
  return (
    <div className={css.sem}>
      <div role="alert">
        <h1>Falta baixar o texto deste jogo</h1>
        <p>Os versículos desta partida ainda não estão neste aparelho, e a internet não respondeu.</p>
      </div>
      <Botao
        variante="claro"
        cheio
        onClick={() => {
          setTentando(true)
          tentar()
        }}
      >
        {tentando ? 'Procurando...' : 'Tentar de novo'}
      </Botao>
      <Botao variante="contorno" cheio href="/jogar">
        Escolher outro jogo
      </Botao>
    </div>
  )
}

function Fim({ p, textos, deNovo, esquecer }: { p: Partida; textos?: ReadonlyMap<string, string>; deNovo: () => void; esquecer: () => void }) {
  useAoDeixar(esquecer)
  const { pontos, certas, total } = totais(p.itens)
  const refs = p.itens.map((i) => porId(i.id).ref)
  return (
    <Campo cor="jenipapo">
      <Resultado
        titulo={certas === total ? 'Você completou os seis' : certas ? `Você completou ${certas} de ${total}` : 'Seis versículos para conhecer'}
        pesos={refs.flatMap((r) => pesosDasPalavras(textos?.get(r) ?? r))}
        reler={p.itens.filter((i) => !acertou(i)).map((i) => ({ texto: textos?.get(porId(i.id).ref) ?? '', ref: porId(i.id).ref }))}
        novo={{ nome: 'Jogar de novo', aoTocar: deNovo }}
        guardou={p.guardou}
      >
        {pontos > 0 ? `Você ganhou ${pontos} pontos.` : 'Boa hora para reler cada um.'} Este tecido foi feito com as palavras dos versículos.
      </Resultado>
    </Campo>
  )
}
