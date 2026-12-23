'use client'
import { useEffect, useMemo, useRef, useState, type Ref } from 'react'
import { guardarPartida, itensVistos, marcarVistos } from '@/dados/jogo'
import { useAoAbrir, useNaAba } from '@/dados/naAba'
import { tocar as som } from '@/dados/som'
import { NOME_DO_NIVEL } from '@/nucleo/perguntas'
import { Botao } from '../Botao'
import { Barra } from '../jogo/Barra'
import { Campo } from '../jogo/Campo'
import { Resultado } from '../jogo/Resultado'
import { balancar, useDesliza, useUmToqueSo } from '../ordem/gestos'
import { Painel } from '../ordem/Painel'
import { useTitulo } from '../ordem/useTitulo'
import { useAoDeixar } from '../quem/toques'
import { Faixa, PANOS } from './Faixa'
import css from './Grupos.module.css'
import { Mesa } from './Mesa'
import { confere, conferir, embaralharRetalhos, novaPartida, porId, pronto, QUATRO, SEM_ENGANO, tocar, totais, verUm, type Partida } from './partida'

const LARGURA = 1080

type Mudar = (x: Partida | null | ((a: Partida | null) => Partida | null)) => void

const guardar = (p: Partida, mudar: Mudar, deNovo = false) =>
  void guardarPartida({ jogo: 'grupos', ...totais(p) }, new Date(p.inicio), deNovo).then((ok) => ok === (p.guardou !== false) || mudar((a) => a && { ...a, guardou: ok }))

export function Grupos() {
  const [p, mudar, esquecer] = useNaAba<Partida | null>('graoagrao.grupos', () => null, confere)
  const h1 = useTitulo(p?.fim)
  useUmToqueSo()
  // Quem termina e sai para outra tela do app começa outro quadro quando volta. Quem vai ler encontra tudo aqui.
  useAoDeixar(() => p && pronto(p) && esquecer())
  useAoAbrir(p, (x) => x && pronto(x) && guardar(x, mudar, true))
  useEffect(() => {
    if (p === null) void itensVistos('grupos').then((v) => mudar((a) => a ?? novaPartida(v)))
  }, [p, mudar])

  if (!p)
    return (
      <Campo cor="algodao" largura={LARGURA}>
        <Barra titulo="Grupos de quatro" />
        <h1 className={css.titulo}>Ache quatro que combinam</h1>
      </Campo>
    )
  if (p.fim) return <Fim p={p} outro={() => mudar(null)} />
  return <Jogo key={p.inicio} p={p} mudar={mudar} h1={h1} />
}

const quantas = (n: number) => (n === 1 ? 'Falta escolher mais uma.' : `Escolha mais ${n}.`)

function Jogo({ p, mudar, h1 }: { p: Partida; mudar: Mudar; h1: Ref<HTMLHeadingElement> }) {
  const { nivel, grupos } = porId(p.id)
  const todos = useMemo(() => grupos.flatMap((g) => g.itens), [grupos])
  const mesa = useRef<HTMLDivElement>(null)
  const jogo = useRef<HTMLDivElement>(null)
  const marcar = useDesliza(mesa)
  /** O que a última ação respondeu. Some quando a pessoa mexe de novo. */
  const [aviso, setAviso] = useState('')
  const [pedindo, setPedindo] = useState(false)
  /** A faixa que acabou de ser costurada e de onde veio cada retalho. */
  const [chegada, setChegada] = useState<{ g: number; de: ReadonlyMap<string, DOMRect> }>()
  const acabou = pronto(p)
  const { pontos, certas } = totais(p)
  const faltam = QUATRO - p.escolhidos.length

  /** Para onde vai o foco: o botão que a pessoa tocou some ou deixa de valer. */
  const focar = useRef<string>(null)
  useEffect(() => {
    if (!focar.current) return
    jogo.current?.closest('main')?.querySelector<HTMLElement>(focar.current)?.focus({ preventScroll: true })
    focar.current = null
  }, [p, pedindo])

  function costurar(nova: Partida, diz: string) {
    const g = nova.faixas.at(-1)!.g
    marcar()
    setChegada({ g, de: new Map([...mesa.current!.querySelectorAll<HTMLElement>('[data-d]')].map((e) => [e.dataset.d!, e.getBoundingClientRect()])) })
    focar.current = pronto(nova) ? '[data-seguir]' : `[data-faixa="${nova.faixas.length - 1}"]`
    setPedindo(false)
    setAviso(diz)
    scrollTo({ top: 0, behavior: 'instant' })
    mudar({ ...nova, ...(pronto(nova) && { guardou: true }) })
    if (nova.faixas.length === 1) void marcarVistos('grupos', [p.id])
    // O quadro já acabou aqui: quem sair sem ver o resultado não perde os pontos.
    if (pronto(nova)) guardar(nova, mudar)
  }
  function escolher(item: string) {
    const nova = tocar(p, item)
    setAviso(nova === p ? 'Já são quatro. Solte uma para trocar.' : '')
    if (nova === p) return
    som('toque')
    mudar(nova)
  }
  function aoConferir() {
    const r = conferir(p)
    if (!r) return setAviso(quantas(faltam))
    som(r.como === 'achou' ? 'junta' : 'quase')
    if (r.como === 'achou') return costurar(r.p, `Isso! ${grupos[r.p.faixas.at(-1)!.g].nome}. Toque na faixa para saber mais.`)
    for (const e of mesa.current!.querySelectorAll('[aria-pressed="true"]')) balancar(e)
    setAviso(r.como === 'falta-uma' ? 'Falta uma. Três destas combinam.' : r.como === 'repetida' ? 'Estas quatro você já conferiu.' : 'Não foi essa. Tente outra combinação.')
    mudar(r.p)
  }
  function pedir(sim: boolean) {
    focar.current = sim ? '[data-mostrar]' : '[data-pedir]'
    setPedindo(sim)
    setAviso('')
  }
  function mostrar() {
    const nova = verUm(p)
    som('costura')
    costurar(nova, `${grupos[nova.faixas.at(-1)!.g].nome}. Tente achar os outros.`)
  }

  const diz = acabou
    ? certas === QUATRO
      ? 'Você achou os quatro grupos.'
      : 'Os quatro grupos estão prontos.'
    : pedindo
      ? 'Um grupo aparece pronto. Ele não vale pontos, e o jogo continua.'
      : aviso || (faltam === QUATRO ? (p.faixas.length ? 'Ache outros quatro que combinam.' : 'Toque em quatro que têm algo em comum.') : faltam ? quantas(faltam) : 'Já são quatro. Agora é só conferir.')

  return (
    <Campo
      cor="algodao"
      largura={LARGURA}
      retorno={
        <Painel
          acoes={
            acabou ? (
              <Botao
                data-seguir
                onClick={() => {
                  som('fim')
                  mudar({ ...p, fim: true })
                }}
              >
                Ver resultado
              </Botao>
            ) : pedindo ? (
              <>
                <div className={css.miudas}>
                  <Botao variante="suave" onClick={() => pedir(false)}>
                    Agora não
                  </Botao>
                </div>
                <Botao data-mostrar className={css.conferir} onClick={mostrar}>
                  Mostrar o grupo
                </Botao>
              </>
            ) : (
              <>
                <div className={css.miudas}>
                  <Botao variante="suave" onClick={() => (marcar(), setAviso(''), mudar(embaralharRetalhos(p)))}>
                    Embaralhar
                  </Botao>
                  <Botao variante="suave" aria-disabled={!p.escolhidos.length} onClick={() => (setAviso(''), p.escolhidos.length && mudar({ ...p, escolhidos: [] }))}>
                    Limpar
                  </Botao>
                  <Botao variante="suave" data-pedir onClick={() => pedir(true)}>
                    Ver um grupo
                  </Botao>
                </div>
                <Botao className={css.conferir} aria-disabled={faltam > 0} onClick={aoConferir}>
                  Conferir
                </Botao>
              </>
            )
          }
        >
          <span className={css.diz} data-forte={Boolean(aviso) && !acabou}>
            {diz}
          </span>
        </Painel>
      }
    >
      <Barra titulo="Grupos de quatro">{pontos} pontos</Barra>
      <div ref={jogo} className={css.jogo} data-pronto={acabou}>
        <h1 ref={h1} tabIndex={-1} className={css.titulo}>
          Ache quatro que combinam
        </h1>
        <div className={css.tear}>
          {p.faixas.length > 0 && (
            <ul aria-label="Grupos prontos">
              {p.faixas.map(({ g, viu }, n) => (
                <Faixa key={g} n={n} grupo={grupos[g]} viu={viu} aberta={p.aberta === g} de={chegada?.g === g ? chegada.de : undefined} aoTocar={() => mudar({ ...p, aberta: p.aberta === g ? undefined : g })} />
              ))}
            </ul>
          )}
          {!acabou && (
            <div className={css.fios}>
              {!p.faixas.length && (
                <p>
                  <span className={css.folgada}>Nível {NOME_DO_NIVEL[nivel].toLowerCase()}. </span>
                  Os grupos achados ficam aqui.
                  <span className={css.folgada}> Cada um vale 10 pontos.</span>
                </p>
              )}
            </div>
          )}
        </div>
        {!acabou && <Mesa caixa={mesa} todos={todos} ordem={p.ordem} escolhidos={p.escolhidos} aoTocar={escolher} />}
      </div>
    </Campo>
  )
}

function Fim({ p, outro }: { p: Partida; outro: () => void }) {
  const { pontos, certas } = totais(p)
  const semEngano = certas > 0 && !p.enganos.length
  const feitos = p.faixas.map((f) => porId(p.id).grupos[f.g])
  return (
    <Campo cor="jenipapo">
      <Resultado
        titulo={certas === QUATRO ? 'Você achou os quatro grupos' : certas ? `Você achou ${certas} de ${QUATRO}` : 'Quatro grupos para conhecer'}
        pesos={feitos.flatMap((g) => g.itens.map((i) => i.length))}
        cores={PANOS.flatMap(({ pano, linha }) => [pano, linha, pano, linha].map((c) => `var(--${c})`))}
        tituloReler="Os grupos deste quadro"
        reler={feitos.map((g) => ({ texto: `${g.nome}: ${g.itens.join(', ')}`, apoio: g.explicacao, ref: g.refs[0] }))}
        novo={{ nome: 'Outro quadro', aoTocar: outro }}
        guardou={p.guardou}
      >
        {pontos ? `Você ganhou ${pontos} pontos.` : 'Vale a pena ler sobre cada um.'}
        {semEngano && ` ${SEM_ENGANO} deles são por não ter nenhum engano.`}
      </Resultado>
    </Campo>
  )
}
