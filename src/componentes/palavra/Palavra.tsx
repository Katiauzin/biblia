'use client'
import { useEffect, useMemo } from 'react'
import { useConsulta } from '@/dados/consulta'
import { guardarPartida, itensVistos, marcarVistos, mostrarGuardada, partidaDoDia, procurarUltima } from '@/dados/jogo'
import { useAoAbrir, useNaAba } from '@/dados/naAba'
import { tocar as som } from '@/dados/som'
import { diaCorrido, porExtenso } from '@/nucleo/calendario'
import { useAgora } from '../inicio/useAgora'
import { Barra } from '../jogo/Barra'
import { Campo } from '../jogo/Campo'
import { useAoDeixar } from '../quem/toques'
import { Fim, type Final } from './Fim'
import { CHAVE_TREINO, completa, confere, contas, diaDe, ficouParaTras, useDoDia, type Rodada } from './guardada'
import { Jogo, LARGURA } from './Jogo'
import { idDe, outraPalavra, palavraDeHoje } from './partida'
import { useUmToqueForaDasLetras } from './Teclado'

/** `deNovo`: a tela abriu com ela já completa. A do dia vale uma vez, e vale a primeira. */
async function guardar(r: Rodada, deNovo = false): Promise<boolean> {
  const quando = new Date(r.em)
  if (r.modo === 'dia') {
    procurarUltima()
    const ja = await partidaDoDia(diaCorrido(quando), 'palavra')
    if (ja) {
      mostrarGuardada(ja)
      return true
    }
  }
  return guardarPartida({ jogo: 'palavra', modo: r.modo, ...contas(r) }, quando, deNovo)
}

const doTreino = (x: unknown): x is Rodada => confere(x) && x.modo === 'treino' && !ficouParaTras(x)

export function Palavra() {
  const agora = useAgora()
  const hoje = agora && diaCorrido(agora)
  const [doDia, mudarDoDia] = useDoDia()
  const [treino, mudarTreino, esquecerTreino] = useNaAba<Rodada | null>(CHAVE_TREINO, () => null, doTreino)
  const feita = useConsulta(async () => (hoje === null ? undefined : { dia: hoje, partida: await partidaDoDia(hoje, 'palavra') }), [hoje], hoje === null ? undefined : { dia: hoje, partida: undefined })
  /** Antes da primeira letra não há nada para guardar, e a palavra acompanha a virada do dia. */
  const vazia = useMemo(() => agora && palavraDeHoje(agora), [agora])
  useUmToqueForaDasLetras()

  const anotar = (r: Rodada, guardou: boolean) => {
    if (guardou === !r.naoGuardou) return
    const por = (x: Rodada | null) => (x?.em === r.em ? { ...x, naoGuardou: !guardou } : x)
    if (r.modo === 'dia') mudarDoDia(por)
    else mudarTreino(por)
  }
  const terminar = (r: Rodada) => {
    void marcarVistos('palavra', [idDe(r.palavra)])
    void guardar(r).then((ok) => anotar(r, ok))
  }
  // Recarregar no instante em que a partida termina corta a gravação no meio.
  useAoAbrir(doDia !== undefined && treino !== undefined ? { doDia, treino } : undefined, async (abertas) => {
    // O treino por último: quando há um, é o fim dele que está na tela.
    for (const r of [abertas.doDia, abertas.treino]) if (r && completa(r)) anotar(r, await guardar(r, true))
  })
  useAoDeixar(() => {
    if (treino && completa(treino)) esquecerTreino()
  })

  // Outro aparelho, por um backup, já trouxe o resultado de hoje: vale o que está guardado.
  const deFora = hoje !== null && feita?.dia === hoje && treino === null && doDia !== undefined && (!doDia || (diaDe(doDia) === hoje && !completa(doDia))) ? feita.partida : undefined
  useEffect(() => {
    if (deFora) mostrarGuardada(deFora)
  }, [deFora])

  if (!hoje || !vazia || doDia === undefined || treino === undefined || feita?.dia !== hoje)
    return (
      <Campo cor="mate" largura={LARGURA}>
        <Barra />
        <h1 className="so">Palavra do dia</h1>
      </Campo>
    )

  const maisUma = { nome: 'Mais uma palavra', aoTocar: () => void itensVistos('palavra').then((v) => mudarTreino(outraPalavra(v))) }
  const final = (r: Rodada): Final => ({ ...r, pontos: contas(r).pontos, guardou: !r.naoGuardou, hoje: diaDe(r) === hoje, dia: porExtenso(new Date(r.em)).replace(/^.*?, /, '') })

  if (treino) {
    if (treino.vista) return <Fim key={treino.em} f={final(treino)} novo={maisUma} />
    return <Jogo key={treino.em} r={treino} mudar={(r) => mudarTreino(r)} aoTerminar={terminar} aoSeguir={() => {
          som('fim')
          mudarTreino({ ...treino, vista: true })
        }} />
  }

  if (deFora) return <Fim f={{ ...vazia, pontos: deFora.pontos, tentativas: undefined, guardou: true, hoje: true, dia: '' }} novo={maisUma} />

  if (doDia?.vista) return <Fim f={final(doDia)} novo={diaDe(doDia) === hoje ? maisUma : { nome: 'Palavra de hoje', aoTocar: () => mudarDoDia(() => null) }} />
  return (
    <Jogo
      key={doDia ? diaDe(doDia) : hoje}
      r={doDia ?? vazia}
      // A palavra é a do dia em que a primeira letra foi escrita.
      mudar={(r) => mudarDoDia((antes) => (antes ? r : { ...palavraDeHoje(new Date()), letras: r.letras, tentativas: r.tentativas }))}
      aoTerminar={terminar}
      aoSeguir={() => {
        som('fim')
        mudarDoDia((r) => r && { ...r, vista: true })
      }}
    />
  )
}
