'use client'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { responder, seguir, useHora, type Estado } from '@/dados/sala'
import { tocar as som } from '@/dados/som'
import { FOLGA, passoDaDica, type RodadaNoAr, type Visao } from '@/nucleo/sala'
import { lerTrecho, nomeTrecho } from '@/nucleo/trecho'
import { Botao } from '../Botao'
import { Fio } from '../jogo/Fio'
import { Peca, Pecas, type Estado as EstadoDaPeca } from '../jogo/Pecas'
import { PanoDoNivel } from '../progresso/PanoDoNivel'
import { useTeclas } from '../quem/toques'
import { corDoTipo, emPontos, emSegundos, quemAcertou } from './frases'
import { Moldura } from './Moldura'
import { Placar, tetoDaPartida } from './Placar'
import css from './Rodada.module.css'

/** A pergunta aparece sozinha, às vezes debaixo do dedo: um toque dado antes disto era para a tela de antes. */
const CHEGOU_AGORA = 350
/** Duas alternativas lado a lado, só quando a palavra mais comprida cabe inteira em tela estreita. */
const cabemDuas = (alternativas: string[]) => alternativas.every((a) => a.length <= 14 && a.split(' ').every((p) => p.length <= 11))
const tamanho = (s: string) => (s.length < 46 ? 'curta' : s.length <= 84 ? 'media' : 'longa')

/** Uma pergunta, da hora em que aparece até a resposta com o placar. Monte com uma `key` por pergunta. */
export function Rodada({ sala, eu, minha, envio, antes, rede, recado, aoSair }: { sala: Visao; eu: string; minha?: string; envio?: Estado['envio']; antes?: Estado['antes']; rede: Estado['rede']; recado?: string; aoSair: () => void }) {
  const { momento, rodada, revelada, partida } = sala
  const { i, ate } = momento
  const r = rodada!
  const jogo = sala.jogam.includes(eu)
  const alto = useRef<HTMLHeadingElement>(null)
  const nasceu = useRef(0)
  const acabou = useHora((h) => h >= ate) && !revelada

  useEffect(() => {
    nasceu.current = performance.now()
    scrollTo({ top: 0, behavior: 'instant' })
    alto.current?.focus({ preventScroll: true })
  }, [])
  useEffect(() => {
    if (i === 0) som('comeca')
  }, [i])
  // Só na hora da resposta: antes disso, o acerto ainda é segredo. Vale a que chegou à sala, e não o toque: a atrasada não conta, mesmo certa.
  const dei = revelada?.respostas[eu]
  const resultado = jogo && dei !== undefined ? (dei === revelada!.certa ? 'certo' : 'quase') : undefined
  useEffect(() => {
    if (resultado) som(resultado)
  }, [resultado])
  const escolher = (n: number, tecla = false) => {
    if (!jogo || acabou || revelada || (!tecla && performance.now() - nasceu.current < CHEGOU_AGORA)) return
    som('toque')
    responder(n)
  }
  useTeclas((n) => escolher(n, true))

  const duas = !revelada && cabemDuas(r.alternativas)
  const meu = envio?.partida === partida && envio.i === i ? envio.como : undefined
  const aviso = revelada ? '' : meu === 'de-novo' ? 'Sua resposta ainda não foi. Estamos tentando de novo.' : meu === 'tarde' ? 'Sua resposta não chegou a tempo. A próxima já vem.' : ''
  return (
    <Moldura cor={corDoTipo(r.tipo)} aoSair={aoSair} rede={rede} aviso={aviso} recado={recado} meio={`Pergunta ${i + 1} de ${sala.total}`} lado={revelada ? undefined : <Relogio ate={ate} />}>
      <Tempo de={momento.de} ate={ate} />
      <div className={css.rodada} data-revelada={Boolean(revelada)}>
        <div className={css.pergunta}>
          <Enunciado r={r} titulo={alto} certa={revelada && r.alternativas[revelada.certa]} de={momento.de} segundos={sala.config.segundos} />
        </div>
        {!revelada && <Respondendo sala={sala} eu={eu} respondi={minha !== undefined && meu !== 'tarde'} />}
        <div className={css.alternativas} data-duas={duas}>
          <Pecas rotulo="Alternativas" duas={duas}>
            {r.alternativas.map((a, n) => {
              const escolhida = a === minha
              const certa = n === revelada?.certa
              // Depois da resposta, ficam só a certa e a que a pessoa escolheu.
              if (revelada && !certa && !escolhida) return null
              const estado: EstadoDaPeca = certa ? 'certa' : revelada ? 'errada' : minha === undefined && jogo && !acabou ? 'livre' : escolhida ? 'livre' : 'fora'
              const selo = certa ? (escolhida && dei !== undefined ? 'Certo' : 'Resposta') : revelada ? 'Não foi essa' : escolhida ? 'Sua resposta' : undefined
              return (
                <Peca key={a} estado={estado} selo={selo} tecla={n + 1} className={`${css.peca} ${escolhida && !revelada ? css.minha : ''}`} aria-disabled={estado !== 'livre' || escolhida} onClick={() => escolher(n)}>
                  {a}
                </Peca>
              )
            })}
          </Pecas>
        </div>
        {revelada && <Revelada sala={sala} revelada={revelada} eu={eu} minha={minha} jogo={jogo} antes={antes?.partida === partida && antes.i === i ? antes.pontos : undefined} />}
      </div>
      <p className="so" role="status">
        {acabou ? 'O tempo acabou.' : ''}
      </p>
    </Moldura>
  )
}

/** O número grande. Nos últimos segundos ganha moldura: não é só a cor que muda. */
function Relogio({ ate }: { ate: number }) {
  const s = useHora((h) => Math.max(0, Math.ceil((ate - h) / 1000)))
  // Só os três últimos segundos, para não cansar.
  useEffect(() => {
    if (s > 0 && s <= 3) som('contagem')
  }, [s])
  return (
    <>
      <span role="timer" className={css.relogio} data-pouco={s <= 5}>
        <span className="so">Faltam </span>
        {s}
        <span className="so"> segundos</span>
      </span>
      <span className="so" role="status">
        {s === 5 && 'Faltam 5 segundos'}
      </span>
    </>
  )
}
/** A linha que encurta: o tempo da resposta e, depois, o da próxima pergunta. */
function Tempo({ de, ate }: { de: number; ate: number }) {
  const resta = useHora((h) => Math.min(1, Math.max(0, Math.round(((ate - h) / (ate - de)) * 200) / 200)))
  return (
    <div className={css.tempo} aria-hidden="true">
      <i style={{ '--resta': resta } as CSSProperties} />
    </div>
  )
}

const TIRAS = ['acafrao', 'claro', 'jenipapo', 'urucum', 'algodao']

function Enunciado({ r, titulo, certa, de, segundos }: { r: RodadaNoAr; titulo: React.RefObject<HTMLHeadingElement | null>; certa?: string; de: number; segundos: number }) {
  const [inicio, fim] = r.texto?.split('____') ?? []
  return (
    <>
      <h1 ref={titulo} tabIndex={-1} data-tamanho={r.texto || r.dicas ? 'jogo' : tamanho(r.pergunta)}>
        {r.pergunta}
      </h1>
      {r.texto && (
        <p className={css.texto} data-longo={r.texto.length > 110 || undefined}>
          {fim === undefined ? (
            `“${r.texto}”`
          ) : (
            <>
              {inicio}
              <span className={css.vao} data-cheio={Boolean(certa)}>
                {certa ?? <span className="so">(palavra que falta)</span>}
              </span>
              {fim}
            </>
          )}
        </p>
      )}
      {r.dicas && !certa && <Dicas dicas={r.dicas} de={de} passo={passoDaDica(segundos, r.dicas.length)} />}
    </>
  )
}
/** Uma dica nova a cada tanto do tempo. As que ainda vêm aparecem fechadas. */
function Dicas({ dicas, de, passo }: { dicas: string[]; de: number; passo: number }) {
  const abertas = useHora((h) => Math.min(dicas.length, Math.max(1, 1 + Math.floor((h - de) / passo))))
  return (
    <>
      <ol className={css.dicas} aria-label="Dicas">
        {dicas.map((d, n) => (
          <li key={n} data-aberta={n < abertas} data-escura={TIRAS[n % TIRAS.length] === 'jenipapo'} style={{ '--t': `var(--${TIRAS[n % TIRAS.length]})` } as CSSProperties}>
            {n < abertas ? <span>{d}</span> : <span className="so">Dica {n + 1}, ainda fechada</span>}
          </li>
        ))}
      </ol>
      <p className="so" role="status">
        {abertas > 1 && `Dica ${abertas}: ${dicas[abertas - 1]}`}
      </p>
    </>
  )
}

/** Os panos de quem joga: o de quem já respondeu está inteiro, e o de quem falta é só o contorno. */
function Respondendo({ sala, eu, respondi }: { sala: Visao; eu: string; respondi: boolean }) {
  const gente = sala.jogam.flatMap((id) => sala.placar.find((x) => x.id === id) ?? [])
  const foi = (id: string) => sala.responderam.includes(id) || (id === eu && respondi)
  const foram = gente.filter((x) => foi(x.id)).length
  const jogo = sala.jogam.includes(eu)
  const ultima = sala.momento.i === sala.total - 1
  return (
    <div className={css.respondendo}>
      <ul aria-hidden="true" data-muitas={gente.length > 4 || undefined}>
        {gente.map((x) => (
          <li key={x.id} data-foi={foi(x.id)}>
            <PanoDoNivel key={String(foi(x.id))} id={x.pano} parte={foi(x.id) ? 1 : 0} className={css.pano} />
            <span>{x.nome}</span>
          </li>
        ))}
      </ul>
      <p>{!jogo ? `Você chegou no meio desta. ${ultima ? 'Ela é a última, e o resultado já vem.' : 'Na próxima, você já joga.'}` : foram === gente.length ? 'Todos responderam' : foram ? `${foram} de ${gente.length} já ${foram === 1 ? 'respondeu' : 'responderam'}` : 'Quem já respondeu aparece aqui'}</p>
    </div>
  )
}

/** A explicação, quem acertou, o placar andando e a próxima. */
function Revelada({ sala, revelada, eu, minha, jogo, antes }: { sala: Visao; revelada: NonNullable<Visao['revelada']>; eu: string; minha?: string; jogo: boolean; antes?: Record<string, number> }) {
  const { momento, placar } = sala
  const caixa = useRef<HTMLDivElement>(null)
  const dei = revelada.respostas[eu]
  const acertei = dei === revelada.certa
  const ganhei = antes && (placar.find((x) => x.id === eu)?.pontos ?? 0) - (antes[eu] ?? 0)
  const certos = Object.keys(revelada.respostas).filter((id) => revelada.respostas[id] === revelada.certa)
  const cuido = sala.dono === eu
  const ultima = momento.i === sala.total - 1
  const onde = nomeTrecho(lerTrecho(revelada.ref)!)
  const falta = useHora((h) => Math.max(1, Math.ceil((momento.ate - h) / 1000)))
  // Antes da folga, uma resposta ainda pode estar chegando.
  const pronta = useHora((h) => h - momento.de > FOLGA)
  const [indo, setIndo] = useState(false)
  useLayoutEffect(() => {
    scrollTo({ top: 0, behavior: 'instant' })
    caixa.current?.focus({ preventScroll: true })
  }, [])
  const passar = async () => {
    if (!cuido || indo || !pronta) return
    setIndo(true)
    await seguir()
    setIndo(false)
  }
  return (
    <div ref={caixa} className={css.revelada} tabIndex={-1} role="group" aria-label="Resposta">
      {acertei && <Fio noTopo />}
      <div className={css.dentro}>
        <p role="status">
          <b>{acertei ? `Isso!${ganhei ? ` Mais ${emPontos(ganhei)}.` : ''}` : dei !== undefined ? 'Não foi essa.' : !jogo ? '' : minha === undefined ? (momento.cedo ? 'Os outros já responderam.' : 'O tempo acabou.') : 'Sua resposta não chegou a tempo.'}</b> {revelada.explicacao} {!revelada.explicacao.includes(onde) && <strong>{onde}</strong>}
        </p>
        <h2>
          {quemAcertou(
            placar.filter((x) => certos.includes(x.id)).map((x) => x.nome),
            placar.every((x) => x.saiu || certos.includes(x.id)),
          )}
        </h2>
        <Placar linhas={placar} eu={eu} teto={tetoDaPartida(sala.total, sala.config.segundos)} antes={antes} certos={certos} />
      </div>
      <div className={css.proxima}>
        <p>
          {ultima ? 'O resultado' : 'A próxima'} vem em {emSegundos(falta)}
        </p>
        {cuido && (
          <Botao onClick={passar} aria-disabled={!pronta || indo}>
            {indo ? 'Indo...' : ultima ? 'Ver agora' : 'Ir agora'}
          </Botao>
        )}
      </div>
    </div>
  )
}
