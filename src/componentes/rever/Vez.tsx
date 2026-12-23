'use client'
import { BASE } from '@/nucleo/versoes'
import { useEffect, useRef, type ReactNode, type Ref } from 'react'
import { deCorDe, exercicioDe, licaoDe } from '@/dados/itensDeRever'
import { tocar as som } from '@/dados/som'
import { referenciaDe } from '@/nucleo/citacao'
import { daParte } from '@/nucleo/decor'
import { acharVerso, textoDe } from '@/nucleo/texto'
import type { Passo } from '@/nucleo/trilha'
import { Botao } from '../Botao'
import { LevantarPano } from '../decor/LevantarPano'
import { PrimeiraLetra } from '../decor/PrimeiraLetra'
import { useCapitulo } from '../inicio/useCapitulo'
import { Barra, type Passo as NaBarra } from '../jogo/Barra'
import { Campo, type CorDoCampo } from '../jogo/Campo'
import { Retorno, useEnderecoDoTrecho } from '../jogo/Retorno'
import { mostrarRetorno } from '../quem/toques'
import { DoTipo } from '../trilha/Exercicio'
import { cor, temaDaCor, temaDe } from '../trilha/tema'
import { useCapitulos } from '../trilha/useCapitulos'
import { chaveDoPasso, mexer, pular, responder, seguir, soDeCor, tirar, type Partida } from './partida'
import css from './rever.module.css'
import { trechoDoItem, versoDoItem } from './versos'

/** Cada item na cor do jogo de onde ele veio. */
const CORES: Record<Exclude<Passo['t'], 'ordem' | 'pares'>, CorDoCampo> = { escolha: 'acafrao', vf: 'pau', lacuna: 'anil', disse: 'anil' }
const temaDo = (item: string, t: Passo['t']) => {
  const licao = licaoDe(item)
  return licao || t === 'ordem' || t === 'pares' ? temaDe(licao?.parte ?? 0) : temaDaCor(CORES[t])
}

const naBarra = (p: Partida): NaBarra[] => p.pontos.map((x, i) => (x.vez.certa !== undefined ? (x.vez.certa ? 'certa' : 'errada') : i === p.atual ? 'agora' : 'falta'))
const voltaEm = (dias: number) => (!dias ? 'Este já ficou.' : dias === 1 ? 'Volta amanhã.' : `Volta daqui a ${dias} dias.`)

interface DaVez {
  p: Partida
  mudar: (f: (p: Partida | null) => Partida | null) => void
  guardar: (p: Partida) => void
  h1: Ref<HTMLHeadingElement>
}

/** Um item da lista, na tela de onde ele veio. */
export const Vez = (v: DaVez) => (exercicioDe(v.p.pontos[v.p.atual].r.item) ? <DeJogo {...v} /> : <DeCor {...v} />)

/** O que todo item tem: o alto da tela, a resposta e o que vem depois dela. */
function useVez({ p, mudar, guardar }: DaVez) {
  const x = p.pontos[p.atual]
  const guardou = p.guardou !== false
  const { item } = x.r
  const { certa } = x.vez
  const endereco = useEnderecoDoTrecho()
  const ultimo = p.atual === p.pontos.length - 1
  const mudarEsta = (f: (p: Partida) => Partida) => mudar((y) => y && f(y))
  const passar = (nova: Partida) => {
    mudar(() => nova)
    guardar(nova)
  }
  const adiante = () => {
    if (ultimo) som('fim')
    mudarEsta(seguir)
  }
  return {
    x,
    item,
    certa,
    mudarEsta,
    adiante,
    dar(sim: boolean, vez?: Parameters<typeof responder>[2]) {
      if (certa !== undefined) return
      som(sim ? 'certo' : 'quase')
      passar(responder(p, sim, vez))
    },
    semTexto: { guardou, pular: p.pontos.length > 1 ? () => passar(pular(p)) : undefined },
    barra: (
      <Barra sair="/" rotulo="Voltar ao Início" passos={naBarra(p)}>
        {p.pontos.length > 1 && `${p.atual + 1} de ${p.pontos.length}`}
      </Barra>
    ),
    retorno: (texto: ReactNode) => (
      <Retorno
        acertou={certa}
        seguir={{ nome: ultimo ? 'Terminar' : 'Continuar', aoTocar: adiante }}
        ver={
          <Botao variante="ler" href={endereco(trechoDoItem(item))}>
            Ler na Bíblia
          </Botao>
        }
        depois={
          <div className={css.volta}>
            <p role="status">{!guardou ? 'Este aparelho não deixou guardar.' : x.fora ? 'Saiu da lista.' : voltaEm(x.volta!)}</p>
            {/* O que passou por todas as voltas já saiu sozinho. */}
            {guardou && x.volta! > 0 && (
              <button type="button" onClick={() => passar(tirar(p, !x.fora))}>
                {x.fora ? 'Pôr de volta' : 'Tirar da lista'}
              </button>
            )}
          </div>
        }
      >
        {texto}
      </Retorno>
    ),
  }
}

/** Enquanto o versículo não abre, ou quando o livro dele não está no aparelho. */
function SemTexto({ h1, erro, tentar, guardou, pular }: { h1: DaVez['h1']; erro: boolean; tentar: () => void; guardou: boolean; pular?: () => void }) {
  return (
    <div className={css.dentro}>
      <h1 ref={h1} tabIndex={-1}>
        {erro ? 'Falta baixar este versículo' : 'Abrindo o versículo'}
      </h1>
      {erro && (
        <>
          <p role="alert">O livro dele ainda não está neste aparelho, e a internet não respondeu.{guardou && ' O que você já reviu está guardado.'}</p>
          <Botao variante="claro" cheio onClick={tentar}>
            Tentar de novo
          </Botao>
          {pular && (
            <Botao variante="contorno" cheio onClick={pular}>
              Deixar este para depois
            </Botao>
          )}
        </>
      )}
    </div>
  )
}

/** Uma pergunta de um jogo ou de uma lição. */
function DeJogo(v: DaVez) {
  const { x, item, certa, mudarEsta, adiante, dar, semTexto, barra, retorno } = useVez(v)
  const e = exercicioDe(item)!
  const trecho = trechoDoItem(item)
  const { de, erro, tentar } = useCapitulos([trecho])
  const tema = temaDo(item, e.t)
  const caixa = useRef<HTMLDivElement>(null)

  // Com o versículo dentro, a resposta pode ser mais alta do que a tela: ela aparece do começo.
  useEffect(() => {
    const r = certa === false && caixa.current?.querySelector('main')?.lastElementChild
    if (r && r.clientHeight > innerHeight) r.scrollIntoView({ block: 'start', behavior: 'instant' })
  }, [certa])

  const tela = (miolo: ReactNode, embaixo: ReactNode) => (
    <div ref={caixa} className={css.tela} data-errou={certa === false}>
      <Campo cor={tema.cor} largura={1080} retorno={embaixo}>
        {barra}
        {miolo}
      </Campo>
    </div>
  )
  if (!de && (e.t === 'lacuna' || e.t === 'disse')) return tela(<SemTexto {...{ h1: v.h1, erro, tentar, ...semTexto }} />, null)

  // Em completar e quem disse, o versículo já está na tela.
  const verso = certa === false && de && 'evidencia' in e ? versoDoItem(de(trecho), x.r).texto : ''
  return (
    <DoTipo
      p={e}
      item={x}
      vez={x.vez}
      cap={de?.(trecho)}
      fios={[...tema.fios.map(cor), 'var(--claro)']}
      h1={v.h1}
      bloqueado={false}
      tela={tela}
      mexer={(vez) => mudarEsta((y) => mexer(y, vez))}
      responder={dar}
      seguir={adiante}
      retorno={(texto) =>
        retorno(
          <>
            {certa ? 'Isso!' : 'Não foi essa.'} {!certa && e.t === 'escolha' && `A resposta certa: ${e.resposta}.`} {e.t === 'vf' && `A frase é ${e.verdade ? 'verdadeira' : 'falsa'}.`} {texto}
            {verso && <blockquote className={css.verso}>{verso}</blockquote>}
          </>,
        )
      }
    />
  )
}

/** Um versículo guardado de cor: primeiro com as letras e, se ele veio, com o pano por cima. */
function DeCor(v: DaVez) {
  const { x, item, certa, mudarEsta, dar, semTexto, barra, retorno } = useVez(v)
  const onde = deCorDe(item)!
  const { versao = BASE, ...parte } = x.r.decor ?? {}
  const { cap, erro, tentar } = useCapitulo(onde.l, onde.c, versao)
  // Com o celular deitado, a resposta entra abaixo do fim da tela.
  useEffect(() => {
    if (certa !== undefined) mostrarRetorno()
  }, [certa])
  const verso = cap && acharVerso(cap, onde.v)
  const texto = verso ? daParte(textoDe(verso), parte) : ''
  if (!texto)
    return (
      <div className={css.tela}>
        <Campo cor="jenipapo">
          {barra}
          <SemTexto {...{ h1: v.h1, tentar, ...semTexto }} erro={erro || Boolean(cap)} />
        </Campo>
      </div>
    )
  const passo = {
    chave: chaveDoPasso(item, x.semLetras ? 4 : 3),
    texto,
    referencia: referenciaDe(onde.l, onde.c, [verso!]),
    barra,
    h1: v.h1,
    feito: 4,
    retorno: certa === undefined ? undefined : retorno(certa ? 'Você lembrou!' : 'Cada vez que você diz, ele fica mais seu.'),
  }
  return x.semLetras ? <LevantarPano {...passo} aoTerminar={(sim) => dar(sim)} /> : <PrimeiraLetra {...passo} aoTerminar={(sim) => (sim ? mudarEsta(soDeCor) : dar(false))} />
}
