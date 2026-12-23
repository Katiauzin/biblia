'use client'
import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Botao, BotaoIcone } from '@/componentes/Botao'
import { EscolherPassagem, type Passagem } from '@/componentes/EscolherPassagem'
import { Folha } from '@/componentes/Folha'
import { Tecido } from '@/componentes/Tecido'
import { useTelaAcesa } from '@/componentes/useTelaAcesa'
import { Comparar } from '@/componentes/versoes/Comparar'
import { TrocarVersao } from '@/componentes/versoes/TrocarVersao'
import { useAjustes } from '@/dados/ajustes'
import { doCapitulo, type DoCapitulo } from '@/dados/banco'
import { carregarCapitulo } from '@/dados/biblia'
import { umAdiante } from '@/dados/caminho'
import type { MotivoVoz } from '@/dados/voz'
import { referenciaDe } from '@/nucleo/citacao'
import { tempoDeLeitura } from '@/nucleo/leitura'
import { enderecoLeitura, formatar, vizinhos } from '@/nucleo/referencia'
import { acharVerso, numeroDe, pesosDoCapitulo, textoDe } from '@/nucleo/texto'
import type { Capitulo } from '@/nucleo/tipos'
import { codigoTrecho, ondeTermina, textoDoTrecho, trechoDe, versosDoTrecho, type Trecho } from '@/nucleo/trecho'
import type { IdVersao } from '@/nucleo/versoes'
import { Acoes } from './Acoes'
import { Anotacao } from './Anotacao'
import { Anotacoes } from './Anotacoes'
import { Cabecalho } from './Cabecalho'
import { Fim } from './Fim'
import folhas from './Folhas.module.css'
import css from './Leitura.module.css'
import { LetraETema } from './LetraETema'
import { Nota } from './Nota'
import { Controles, SemVoz } from './Ouvir'
import { alturaCoberta, areaLivre, cabecalhoSolto, descobrirVerso, elementoDoVerso, irAoVerso, mostrarVerso, naTela } from './rolagem'
import { noBloco, Partes, Texto } from './Texto'
import { anotarNoHistorico, usePosicao } from './usePosicao'
import { useVoz } from './useVoz'
import { useDeOnde, VoltarAoJogo } from './VoltarAoJogo'

export interface Aberto {
  l: string
  c: number
  /** A versão de `cap`. Muda sem trocar de tela, para a pessoa não perder o lugar. */
  versao: IdVersao
  cap: Capitulo
  dados: DoCapitulo
  lido: boolean
  /** Versículo em que a tela abre. */
  alvo?: number
  /** Os do trecho que a pessoa pediu para ver, como a resposta de um jogo: abrem destacados. */
  pedidos: readonly number[]
}

type FolhaAberta =
  | { tipo: 'passagem' | 'letra' | 'versao' }
  | { tipo: 'nota'; v: number; parte: number }
  | { tipo: 'comparar'; trecho: Trecho }
  | { tipo: 'anotacao'; trecho: Trecho; pergunta?: string }

const NINGUEM: { vs: readonly number[]; ancora: number | null } = { vs: [], ancora: null }
const NENHUM: readonly number[] = []
/** Quanto dura o destaque: o tempo de achar o trecho e ler com calma, em milésimos por letra. */
const DESTAQUE = { letra: 60, menor: 2600, maior: 30_000 }

/** Um capítulo aberto. Quem usa troca a `key` a cada capítulo, e tudo aqui recomeça. */
export function TelaCapitulo({ l, c, versao, cap, dados: iniciais, lido, alvo, pedidos, focar }: Aberto & { focar: boolean }) {
  const titulo = formatar({ l, c })
  const de = useDeOnde()
  const ajustes = useAjustes()
  const dados = useLiveQuery(() => doCapitulo(l, c).catch(() => iniciais), [l, c], iniciais)
  const [escolha, setEscolha] = useState(NINGUEM)
  const [folha, setFolha] = useState<FolhaAberta | null>(null)
  /** Versículos em destaque, para a pessoa achar o que pediu. */
  const [chegou, setChegou] = useState(pedidos)
  /** Os mesmos, ditos ao leitor de tela. */
  const [dito, setDito] = useState('')
  const raiz = useRef<HTMLDivElement>(null)
  const texto = useRef<HTMLDivElement>(null)
  const refTitulo = useRef<HTMLHeadingElement>(null)
  /** Por que não deu para ouvir. A resposta demora: se a pessoa abriu outra coisa nesse tempo, a explicação espera a vez. */
  const [semVoz, setSemVoz] = useState<MotivoVoz | null>(null)
  const { fala, voz } = useVoz(ajustes.voz, setSemVoz)
  const escolhidos = useMemo(() => cap.versos.filter((x) => escolha.vs.includes(x.v)), [cap, escolha])
  const ouvindo = fala.estado !== 'parada'
  // Ouvir segura a tela, porque no iPhone a voz para quando ela apaga. Quem dormiu com o capítulo repetindo não fica com ela acesa a noite toda.
  useTelaAcesa(fala.repetiu)
  const { vistos, topo, voltarAoLugar } = usePosicao(l, c, texto, pedidos.length > 0, ouvindo)

  const fecharFolha = useCallback(() => setFolha(null), [])
  const limpar = useCallback(() => setEscolha(NINGUEM), [])
  const abrir = (f: FolhaAberta) => {
    limpar()
    setFolha(f)
  }

  /* ---------- abrir no lugar certo ---------- */

  const primeiro = cap.versos[0].v
  useLayoutEffect(() => {
    const abrirNoLugar = () => {
      if (alvo && alvo !== primeiro) irAoVerso(alvo)
      else scrollTo({ top: 0, behavior: 'instant' })
    }
    // O app sabe em que versículo a pessoa estava; o navegador só sabe em que pixel.
    history.scrollRestoration = 'manual'
    abrirNoLugar()
    if (focar) refTitulo.current?.focus({ preventScroll: true })
    let mexeu = false
    const mexer = () => {
      mexeu = true
    }
    const gestos = ['wheel', 'touchmove', 'keydown', 'pointerdown'] as const
    gestos.forEach((g) => addEventListener(g, mexer, { passive: true }))
    if (alvo) void document.fonts?.ready.then(() => mexeu || abrirNoLugar())
    return () => {
      mexeu = true
      gestos.forEach((g) => removeEventListener(g, mexer))
      history.scrollRestoration = 'auto'
    }
  }, [alvo, primeiro, focar])

  useEffect(() => {
    document.title = `${titulo} | Grão a Grão`
  }, [titulo])

  useEffect(() => {
    if (!chegou.length) return
    const versos = cap.versos.filter((x) => chegou.includes(x.v))
    const letras = versos.reduce((n, x) => n + textoDe(x).length, 0)
    // Um instante depois, porque o leitor de tela só anuncia o que muda na página já aberta.
    const dizer = setTimeout(() => setDito(`Em destaque: ${referenciaDe(l, c, versos)}`), 300)
    const apagar = setTimeout(() => setChegou(NENHUM), Math.min(DESTAQUE.maior, Math.max(DESTAQUE.menor, letras * DESTAQUE.letra)))
    return () => {
      clearTimeout(dizer)
      clearTimeout(apagar)
      setDito('')
    }
  }, [chegou, cap, l, c])

  // Mudar a letra ou o jeito de ler não tira a pessoa do lugar.
  const jeito = `${ajustes.letra} ${ajustes.tamanho} ${ajustes.corrido}`
  const jeitoAntes = useRef(jeito)
  useLayoutEffect(() => {
    if (jeitoAntes.current === jeito) return
    jeitoAntes.current = jeito
    voltarAoLugar()
  }, [jeito, voltarAoLugar])

  // Nem trocar a versão. A voz para, porque lia o outro texto.
  const versaoAntes = useRef(versao)
  useLayoutEffect(() => {
    if (versaoAntes.current === versao) return
    versaoAntes.current = versao
    voz.current?.parar()
    voltarAoLugar(cap)
  }, [versao, cap, voltarAoLugar, voz])

  /* ---------- mudar de capítulo ---------- */

  const ir = useCallback((p: Passagem) => {
    const url = enderecoLeitura({ ...p, de })
    setFolha(null)
    if (url === location.pathname + location.search) {
      if (p.v) {
        const { v, ate = v } = p
        irAoVerso(acharVerso(cap, v)!.v, true)
        setChegou(cap.versos.filter((x) => (x.ate ?? x.v) >= v && x.v <= ate).map((x) => x.v))
      } else scrollTo({ top: 0 })
      return
    }
    anotarNoHistorico(l, c, topo.current.v)
    history.pushState({ antes: umAdiante() }, '', url)
  }, [l, c, cap, topo, de])

  // Junto com o desenho da tela: uma seta apertada assim que o texto aparece não se perde.
  useLayoutEffect(() => {
    const { antes, depois } = vizinhos(l, c)
    const tecla = (e: KeyboardEvent) => {
      const para = e.key === 'ArrowRight' ? depois : e.key === 'ArrowLeft' ? antes : null
      if (!para || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
      if (document.querySelector('dialog[open]') || (e.target as HTMLElement).closest?.('input, textarea, select, [contenteditable], [role="slider"]')) return
      e.preventDefault()
      ir(para)
    }
    addEventListener('keydown', tecla)
    return () => removeEventListener('keydown', tecla)
  }, [l, c, ir])

  /* ---------- escolher versículos ---------- */

  const letraAberta = folha?.tipo === 'letra'
  const tocar = useCallback(
    (v: number) => {
      if (letraAberta) return setFolha(null)
      setChegou(NENHUM)
      setEscolha((e) => {
        const vs = e.vs.includes(v) ? e.vs.filter((x) => x !== v) : [...e.vs, v]
        return vs.length ? { vs, ancora: e.ancora ?? v } : NINGUEM
      })
    },
    [letraAberta],
  )
  const abrirNota = useCallback((v: number, parte: number) => setFolha({ tipo: 'nota', v, parte }), [])

  /* ---------- anotar ---------- */

  /** A anotação aberta por último, e quem fica com o foco se ela for apagada e levar junto o botão que a abriu. */
  const anotada = useRef<{ ref: string; perto: () => HTMLElement | null | undefined } | null>(null)
  const abrirAnotacao = useCallback((trecho: Trecho, doFim = false, pergunta?: string) => {
    anotada.current = {
      ref: codigoTrecho(trecho),
      perto: () => (doFim ? raiz.current?.querySelector<HTMLElement>('[data-anotacoes] :is(h2, button)') : elementoDoVerso(ondeTermina(cap, trecho)!)?.querySelector<HTMLElement>('[data-numero]')),
    }
    setEscolha(NINGUEM)
    setFolha({ tipo: 'anotacao', trecho, pergunta })
  }, [cap])
  const abrirDoFim = useCallback((trecho: Trecho, pergunta?: string) => abrirAnotacao(trecho, true, pergunta), [abrirAnotacao])
  useEffect(() => {
    const a = anotada.current
    if (!a || folha || document.activeElement !== document.body || dados.notas.some((n) => n.ref === a.ref)) return
    anotada.current = null
    a.perto()?.focus({ preventScroll: true })
  }, [folha, dados.notas])

  /** Da lista do fim para o texto: leva ao começo do trecho e destaca os versículos dele. */
  const mostrarTrecho = useCallback((trecho: Trecho) => {
    const vs = versosDoTrecho(cap, trecho).map((x) => x.v)
    irAoVerso(vs[0], true)
    setChegou(vs)
    elementoDoVerso(vs[0])?.querySelector<HTMLElement>('[data-numero]')?.focus({ preventScroll: true })
  }, [cap])

  // Abre espaço no fim da página e traz o último escolhido para fora de trás da folha.
  const ultimo = escolha.vs.at(-1)
  /** O versículo escolhido enquanto o cabeçalho estava solto: ao voltar, ele não pode cobri-lo. */
  const semCabecalho = useRef<number>(undefined)
  useEffect(() => {
    const h = document.documentElement
    h.style.setProperty('--coberto', `${alturaCoberta()}px`)
    if (ultimo !== undefined) mostrarVerso(ultimo)
    else if (semCabecalho.current) descobrirVerso(semCabecalho.current)
    semCabecalho.current = cabecalhoSolto() ? ultimo : undefined
    return () => void h.style.removeProperty('--coberto')
  }, [ultimo, letraAberta, ouvindo, de])

  /* ---------- ouvir ---------- */

  const [comecou, setComecou] = useState<number>()
  /** Os versículos escolhidos ao tocar em Ouvir: é o que a voz repete, se a pessoa pedir. Sem nenhum, o capítulo. */
  const [trecho, setTrecho] = useState(NENHUM)
  const [repetindo, setRepetindo] = useState(false)
  const ouvir = () => {
    const falas = cap.versos.map((x) => ({ v: x.v, texto: textoDe(x) }))
    // Quem já passou do texto quer ouvir o capítulo, não só o último versículo.
    const desde = escolhidos[0]?.v ?? (topo.current.fim > 0 ? topo.current.v : primeiro)
    setComecou(desde)
    setTrecho(escolhidos.filter(textoDe).map((x) => x.v))
    setRepetindo(false)
    limpar()
    setFolha(null)
    setSemVoz(null)
    void voz.current?.tocar(falas, desde, ajustes.voz)
  }
  /** A tela vai junto, mesmo que a pessoa tenha rolado para outro lugar. */
  const voltar = () => {
    lidoAntes.current = null
    ultimoToque.current = 0
    voz.current?.voltar()
  }
  const repetir = () => {
    voz.current?.repetir(repetindo ? NENHUM : trecho.length ? trecho : cap.versos.map((x) => x.v))
    setRepetindo(!repetindo)
  }
  const ultimoVerso = cap.versos.at(-1)!.v
  /** A voz chegou ao fim do capítulo. Quem mandou ler só o último versículo ainda não ouviu o capítulo. */
  const ouviuTudo = ouvindo && fala.v === ultimoVerso && comecou !== ultimoVerso
  /** Os controles somem ao parar: o foco volta para o botão que começou a leitura. */
  const parar = () => {
    voz.current?.parar()
    raiz.current?.querySelector<HTMLElement>('[data-ouvir]')?.focus({ preventScroll: true })
  }
  const ultimoToque = useRef(0)
  useEffect(() => {
    const tocou = () => {
      ultimoToque.current = Date.now()
    }
    addEventListener('wheel', tocou, { passive: true })
    addEventListener('touchmove', tocou, { passive: true })
    return () => {
      removeEventListener('wheel', tocou)
      removeEventListener('touchmove', tocou)
    }
  }, [])
  const lidoAntes = useRef<number | null>(null)
  const parado = fala.estado !== 'falando' || escolha.vs.length > 0 || folha !== null
  useEffect(() => {
    if (fala.v === null) lidoAntes.current = null
    if (fala.v === null || parado) return
    const antes = lidoAntes.current
    lidoAntes.current = fala.v
    // Quem rolou para outro lugar não é puxado de volta. Quando a leitura reaparece na tela, volta a acompanhar.
    const longe = antes !== null && !naTela(antes) && !naTela(fala.v)
    if (longe || Date.now() - ultimoToque.current < 1500 || naTela(fala.v, true)) return
    const r = elementoDoVerso(fala.v)!.getBoundingClientRect()
    const { topo: alto, base } = areaLivre()
    if (r.height < base - alto) return irAoVerso(fala.v, true, 0, 24)
    // Versículo maior que a tela: acompanha por dentro dele.
    const y = r.top + r.height * fala.ja
    if (y < alto || y > alto + (base - alto) * 0.6) irAoVerso(fala.v, true, fala.ja, 24)
  }, [fala, parado])

  /* ---------- desenho ---------- */

  const pesos = useMemo(() => pesosDoCapitulo(cap), [cap])
  const letras = pesos.reduce((a, b) => a + b, 0)
  const realce = useMemo(() => (fala.v === null ? chegou : [fala.v]), [fala.v, chegou])
  const vao = pesos.length > 100 ? 0 : pesos.length > 50 ? 1 : 2
  const cores = (i: number) => {
    const cor = noBloco(cap.versos[i], (v) => dados.marcas.get(v))
    const base = cor ? `var(--f-${cor})` : i < vistos ? 'var(--texto)' : 'var(--apagado)'
    // Capítulo muito longo não tem espaço para vãos: a trama aparece alternando o tom.
    return vao || i % 2 ? base : `color-mix(in srgb, ${base} 72%, var(--folha))`
  }
  const partesDaNota = folha?.tipo === 'nota' ? (folha.v ? acharVerso(cap, folha.v)?.p : cap.titulo) : undefined
  const nota = folha?.tipo === 'nota' ? partesDaNota?.[folha.parte] : undefined
  /** O versículo cortado na fonte da Bíblia Livre, quando a nota aberta é a que conta isso. */
  const daNota = folha?.tipo === 'nota' && folha.v ? acharVerso(cap, folha.v) : undefined
  const verCompleto = daNota?.aviso === 'cortado' && nota === daNota.p.findLast((p) => typeof p === 'object' && 'n' in p) ? daNota : undefined

  return (
    <div ref={raiz} className={css.leitura}>
      <p role="status" className="so">
        {dito}
      </p>
      <Cabecalho
        l={l}
        titulo={titulo}
        refTitulo={refTitulo}
        aoAbrirTitulo={() => abrir({ tipo: 'passagem' })}
        versao={versao}
        aoAbrirVersao={() => abrir({ tipo: 'versao' })}
        faixa={<Tecido pesos={pesos} cores={cores} altura={24} vao={vao} />}
      >
        {fala.estado === 'falando' ? (
          <BotaoIcone data-ouvir rotulo="Pausar" nome="pausa" onClick={() => voz.current?.pausar()} />
        ) : fala.estado === 'pausada' ? (
          <BotaoIcone data-ouvir rotulo="Continuar" nome="som" onClick={() => voz.current?.continuar()} />
        ) : (
          <BotaoIcone data-ouvir rotulo="Ouvir" nome="som" aria-busy={ouvindo} className={ouvindo ? css.procura : ''} onClick={ouvir} />
        )}
        <BotaoIcone rotulo="Letra e tema" className={css.letra} aria-haspopup="dialog" onClick={() => (letraAberta ? fecharFolha() : abrir({ tipo: 'letra' }))}>
          Aa
        </BotaoIcone>
      </Cabecalho>

      {/* Logo depois do botão Ouvir no caminho do teclado. Na tela, fica preso na base. */}
      {ouvindo && (
        <Controles
          fala={fala}
          nome={fala.v ? `Versículo ${numeroDe(acharVerso(cap, fala.v)!)}` : ''}
          ritmo={ajustes.voz}
          repetir={!trecho.length ? 'capítulo' : trecho.length > 1 ? 'trecho' : 'versículo'}
          repetindo={repetindo}
          aoPausar={() => voz.current?.pausar()}
          aoContinuar={() => voz.current?.continuar()}
          aoParar={parar}
          aoAchar={() => fala.v && irAoVerso(fala.v, true, 0, 24)}
          aoVoltar={voltar}
          aoRepetir={repetir}
        />
      )}

      <div className={css.coluna}>
        <p className={css.tempo}>{tempoDeLeitura(letras)}</p>
        {cap.titulo && (
          <p className={css.salmo}>
            <Partes p={cap.titulo} notas={ajustes.notas} aoAbrirNota={abrirNota} />
          </p>
        )}
        <Texto
          ref={texto}
          cap={cap}
          dados={dados}
          corrido={ajustes.corrido}
          grande={ajustes.letra >= 28}
          notas={ajustes.notas}
          escolhidos={escolha.vs}
          realce={realce}
          aoTocar={tocar}
          aoAbrirNota={abrirNota}
          aoAbrirAnotacao={abrirAnotacao}
          ancora={escolhidos.length ? escolha.ancora : null}
          folha={
            <Acoes
              l={l}
              c={c}
              versao={versao}
              versos={escolhidos}
              dados={dados}
              aoFechar={limpar}
              aoAnotar={() => abrirAnotacao(trechoDe(l, c, escolhidos))}
              aoComparar={() => abrir({ tipo: 'comparar', trecho: trechoDe(l, c, escolhidos) })}
            />
          }
        />
        <Fim l={l} c={c} versao={versao} letras={letras} jaLido={lido} doMeio={Boolean(alvo) && !ouviuTudo} aoIr={ir} />
        <Anotacoes l={l} c={c} notas={dados.notas} aoAbrir={abrirDoFim} aoIr={mostrarTrecho} />
      </div>

      {!ouvindo && <VoltarAoJogo />}
      {folha?.tipo === 'passagem' && (
        <Folha titulo="Escolher capítulo" aoFechar={fecharFolha} className={folhas.folha}>
          <EscolherPassagem inicial={{ l, c }} aoEscolher={ir} />
        </Folha>
      )}
      {folha?.tipo === 'versao' && <TrocarVersao abrir={(v) => carregarCapitulo(l, c, v)} aoFechar={fecharFolha} className={folhas.folha} />}
      {folha?.tipo === 'comparar' && <Comparar trecho={folha.trecho} aoFechar={fecharFolha} aoTrocar={() => {
            fecharFolha()
            // De volta ao texto, o trecho que ela comparava aparece destacado na versão nova.
            setChegou(folha.trecho.vs)
          }} className={folhas.folha} />}
      {folha?.tipo === 'letra' && <LetraETema aoFechar={fecharFolha} />}
      {folha?.tipo === 'nota' && nota && typeof nota === 'object' && 'n' in nota && (
        <Nota titulo={folha.v ? `Nota de ${formatar({ l, c, v: folha.v, ate: acharVerso(cap, folha.v)?.ate })}` : `Nota de ${titulo}`} texto={nota.n} trecho={nota.k} aoFechar={fecharFolha}>
          {verCompleto && (
            <Botao variante="contorno" icone="troca" className={folhas.completo} onClick={() => setFolha({ tipo: 'comparar', trecho: trechoDe(l, c, [verCompleto]) })}>
              Ver o trecho completo em outra versão
            </Botao>
          )}
        </Nota>
      )}
      {folha?.tipo === 'anotacao' && (
        <Anotacao
          key={codigoTrecho(folha.trecho)}
          trecho={folha.trecho}
          atual={dados.notas.find((n) => n.ref === codigoTrecho(folha.trecho))}
          citacao={textoDoTrecho(cap, folha.trecho)}
          pergunta={folha.pergunta}
          aoFechar={fecharFolha}
        />
      )}
      {semVoz && !folha && !escolhidos.length && <SemVoz motivo={semVoz} aoTentar={ouvir} aoFechar={() => setSemVoz(null)} />}
    </div>
  )
}
