'use client'
import Link from 'next/link'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { guardarPartida, itensVistos, marcarVistos } from '@/dados/jogo'
import { useAoAbrir, useNaAba } from '@/dados/naAba'
import { tocar as som } from '@/dados/som'
import { PONTOS_DICA } from '@/nucleo/jogos'
import { pesosDasPalavras } from '@/nucleo/texto'
import { lerTrecho, nomeTrecho } from '@/nucleo/trecho'
import { Botao } from '../Botao'
import { Icone } from '../Icone'
import { assentar } from '../jogo/assentar'
import { Barra } from '../jogo/Barra'
import { Campo } from '../jogo/Campo'
import { Resultado } from '../jogo/Resultado'
import { Retorno, useEnderecoDoTrecho } from '../jogo/Retorno'
import { Opcoes } from './Opcoes'
import { abrirDica, confere, descobriu, novaPartida, pontosDe, porId, responder, SEGUIDOS, totais, valor, type Partida, type Rodada } from './partida'
import css from './quem.module.css'
import { useAoDeixar, useTeclas, useUmToque } from './toques'

/** O fundo de cada tira, da primeira dica à que decide. */
const TIRAS = ['acafrao', 'claro', 'jenipapo', 'urucum', 'algodao']
const LARGURA = 1080
const dicas = (n: number) => `${n} ${n > 1 ? 'dicas' : 'dica'}`

type Mudar = (x: Partida | null | ((a: Partida | null) => Partida | null)) => void

const guardar = (p: Partida, mudar: Mudar, deNovo = false) =>
  void guardarPartida({ jogo: 'quem', ...totais(p.rodadas) }, new Date(p.inicio), deNovo).then((ok) => ok === (p.guardou !== false) || mudar((a) => a && { ...a, guardou: ok }))

export function Quem() {
  const [p, mudar, esquecer] = useNaAba<Partida | null>('graoagrao.quem', () => null, confere)
  const umToque = useUmToque()
  useEffect(() => {
    if (p === null) void itensVistos('quem').then((v) => mudar((a) => a ?? novaPartida(v)))
  }, [p, mudar])
  useAoAbrir(p, (x) => x?.rodadas.every((r) => r.fim) && guardar(x, mudar, true))

  if (!p)
    return (
      <Campo cor="pau" largura={LARGURA}>
        <Barra />
        <h1 className={css.titulo}>Quem sou eu?</h1>
      </Campo>
    )
  if (p.atual === SEGUIDOS)
    return (
      <div {...umToque}>
        <Fim p={p} deNovo={() => mudar(null)} esquecer={esquecer} />
      </div>
    )
  return (
    <div {...umToque}>
      <Vez key={`${p.inicio}/${p.atual}`} p={p} mudar={mudar} />
    </div>
  )
}

/** Um personagem: as dicas, os nomes e, no fim, quem era. */
function Vez({ p, mudar }: { p: Partida; mudar: Mudar }) {
  const r = p.rodadas[p.atual]
  const q = porId(r.id)
  const ultimo = p.atual === SEGUIDOS - 1
  const alto = useRef<HTMLHeadingElement>(null)
  const nomes = useRef<HTMLDivElement>(null)
  const jogo = useRef<HTMLDivElement>(null)
  const endereco = useEnderecoDoTrecho()
  const [aviso, setAviso] = useState('')

  useEffect(() => {
    if (r.fim) return
    scrollTo({ top: 0, behavior: 'instant' })
    alto.current?.focus({ preventScroll: true })
  }, [r.fim])
  useLayoutEffect(() => (r.fim ? assentar(jogo.current!) : undefined), [r.fim])

  function muda(nova: Rodada, antes = '') {
    if (nova === r) return
    // `antes` só vem quando o nome não era aquele. Sem ele, a pessoa pediu mais uma dica.
    som(nova.fim ? (nova.achou ? 'certo' : 'quase') : antes ? 'quase' : 'toque')
    const rodadas = p.rodadas.map((x) => (x === r ? nova : x))
    mudar({ ...p, rodadas, ...(nova.fim && ultimo && { guardou: true }) })
    if (!nova.fim) return setAviso(`${antes}Dica ${nova.abertas}: ${q.dicas[nova.abertas - 1].texto} Vale ${valor(nova)} pontos.`)
    setAviso('')
    scrollTo({ top: 0, behavior: 'instant' })
    void marcarVistos('quem', [r.id])
    // A partida já acabou aqui: quem for ler e não voltar não perde os pontos.
    if (ultimo) guardar({ ...p, rodadas }, mudar)
  }
  function maisUma() {
    const nova = abrirDica(r)
    // Este botão some na última dica.
    if (nova.abertas === PONTOS_DICA.length) nomes.current?.querySelector<HTMLElement>('[aria-disabled="false"]')?.focus({ preventScroll: true })
    muda(nova)
  }
  const escolher = (n: number) => r.nomes[n] && muda(responder(r, r.nomes[n]), 'Não foi esse. ')
  const seguir = () => {
    if (ultimo) som('fim')
    mudar({ ...p, atual: p.atual + 1 })
  }
  useTeclas(escolher, r.fim ? seguir : undefined)

  return (
    <Campo
      cor="pau"
      largura={LARGURA}
      retorno={
        r.fim && (
          <Retorno referencia={q.dicas.at(-1)!.ref} acertou={r.achou} seguir={{ nome: ultimo ? 'Ver resultado' : 'Próximo personagem', aoTocar: seguir }}>
            {r.achou ? `Isso! Com ${dicas(r.abertas)}, você ganhou ${pontosDe(r)} pontos.` : `Você escolheu ${r.fora.at(-1)}. Era ${q.nome}.`} A dica que decide está em
          </Retorno>
        )
      }
    >
      <Barra passos={p.rodadas.map((x, i) => (x.fim ? (descobriu(x) ? 'certa' : 'errada') : i === p.atual ? 'agora' : 'falta'))}>
        <span key={String(r.fim) + valor(r)} className={css.valor}>
          {r.fim ? `${totais(p.rodadas).pontos} pontos` : `Vale ${valor(r)} pontos`}
        </span>
      </Barra>
      <div ref={jogo} className={css.jogo} data-fim={r.fim}>
        <div className={css.alto}>
          <h1 ref={alto} tabIndex={-1} className={css.titulo}>
            {r.fim ? <span className={css.nome} style={{ '--letras': Math.max(...q.nome.split(' ').map((x) => x.length)) } as CSSProperties}>{q.nome}</span> : 'Quem sou eu?'}
          </h1>
          {r.fim && <p className={css.resumo}>{q.resumo}</p>}
        </div>
        <ol className={css.tiras} aria-label="Dicas">
          {q.dicas.map((d, i) => {
            const aberta = r.fim || i < r.abertas
            const nova = r.fim ? i >= r.abertas : i > 0 && i === r.abertas - 1
            const aqui = r.achou && i === r.abertas - 1
            const dentro = (
              <>
                <b data-passou={!r.fim && i < r.abertas - 1}>
                  <span className="so">{i < r.abertas - 1 && !r.fim ? 'Valia ' : 'Vale '}</span>
                  {PONTOS_DICA[i]}
                  <span className="so"> pontos. </span>
                </b>
                <span className={css.texto}>
                  {d.texto} {r.fim && <u>{nomeTrecho(lerTrecho(d.ref)!)}</u>}
                </span>
                {aqui && (
                  <em>
                    <Icone nome="certo" traco={3.4} />
                    <span className="so">Você descobriu aqui</span>
                  </em>
                )}
              </>
            )
            return (
              <li key={i} data-aberta={aberta} data-nova={nova} style={{ '--t': `var(--${TIRAS[i]})`, '--n': r.fim ? Math.max(0, i - r.abertas) : 0 } as CSSProperties} data-escura={TIRAS[i] === 'jenipapo'}>
                <div className={css.dobra}>
                  {!aberta ? (
                    <span className="so">Dica {i + 1}, fechada</span>
                  ) : r.fim ? (
                    <Link href={endereco(d.ref)} className={css.dica}>
                      {dentro}
                    </Link>
                  ) : (
                    <div className={css.dica}>{dentro}</div>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
        {!r.fim && (
          <div className={css.escolha}>
            <div className={css.mais}>
              {r.abertas < PONTOS_DICA.length ? (
                <Botao variante="contorno" cheio onClick={maisUma}>
                  <span>Mais uma dica</span>
                  <small>Passa a valer {PONTOS_DICA[r.abertas]} pontos</small>
                </Botao>
              ) : (
                <p>Esta é a última dica. Agora é com você.</p>
              )}
            </div>
            <div ref={nomes}>
              <Opcoes rotulo="Quem é?" opcoes={r.nomes.map((n) => (r.fora.includes(n) ? { texto: n, estado: 'errada', selo: 'Não foi esse' } : { texto: n, estado: 'livre' }))} aoEscolher={escolher} />
            </div>
          </div>
        )}
      </div>
      <p className="so" role="status">
        {aviso}
      </p>
    </Campo>
  )
}

const TITULOS = ['Três histórias para conhecer', 'Você descobriu 1 de 3', 'Você descobriu 2 de 3', 'Você descobriu os três']

function Fim({ p, deNovo, esquecer }: { p: Partida; deNovo: () => void; esquecer: () => void }) {
  useAoDeixar(esquecer)
  const { pontos, certas } = totais(p.rodadas)
  return (
    <Campo cor="jenipapo">
      <Resultado
        titulo={TITULOS[certas]}
        pesos={p.rodadas.flatMap((r) => porId(r.id).dicas.slice(0, r.abertas).flatMap((d) => pesosDasPalavras(d.texto)))}
        tituloReler="Quem apareceu"
        reler={p.rodadas.map((r) => {
          const q = porId(r.id)
          return { texto: q.nome, apoio: descobriu(r) ? `Com ${dicas(r.abertas)}: ${pontosDe(r)} pontos.` : 'Ficou para a próxima.', ref: q.dicas.at(-1)!.ref }
        })}
        novo={{ nome: 'Jogar de novo', aoTocar: deNovo }}
        guardou={p.guardou}
      >
        {pontos > 0 ? `Você ganhou ${pontos} pontos.` : 'Vale a pena ler sobre cada um.'} Este tecido foi feito com as palavras das dicas que você abriu.
      </Resultado>
    </Campo>
  )
}
