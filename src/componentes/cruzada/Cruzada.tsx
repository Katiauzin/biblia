'use client'
import { useEffect, useMemo } from 'react'
import { guardarPartida, itensVistos, marcarVistos } from '@/dados/jogo'
import { useAoAbrir, useNaAba } from '@/dados/naAba'
import { tocar as som } from '@/dados/som'
import { ler, QUANTAS } from '@/nucleo/cruzada'
import { lerTrecho, nomeTrecho } from '@/nucleo/trecho'
import { Barra } from '../jogo/Barra'
import { Campo } from '../jogo/Campo'
import { Resultado } from '../jogo/Resultado'
import { ListaDeTrechos } from '../memoria/ListaDeTrechos'
import { useUmToqueForaDasLetras } from '../palavra/Teclado'
import { useAoDeixar } from '../quem/toques'
import { Jogo, LARGURA } from './Jogo'
import { comMaiuscula } from './Pistas'
import { confere, contas, idDe, novaPartida, pistaDe, type Partida } from './partida'

export function Cruzada() {
  const [p, mudar, esquecer] = useNaAba<Partida | null>('graoagrao.cruzada', () => null, (x): x is Partida => confere(x))
  useUmToqueForaDasLetras()
  useEffect(() => {
    if (p === null) void itensVistos('cruzada').then((v) => mudar((a) => a ?? novaPartida(v)))
  }, [p, mudar])
  const postas = p?.postas
  const m = useMemo(() => postas && ler(postas), [postas])

  const guardar = (x: Partida, deNovo = false) =>
    void guardarPartida({ jogo: 'cruzada', ...contas(x) }, new Date(x.em), deNovo).then((ok) => ok === (x.guardou !== false) || mudar((a) => (a?.em === x.em ? { ...a, guardou: ok } : a)))
  useAoAbrir(p, (x) => x && x.etapa !== 'jogo' && guardar(x, true))
  useAoDeixar(() => {
    if (p && p.etapa !== 'jogo') esquecer()
  })

  if (!p || !m)
    return (
      <Campo cor="jenipapo" largura={LARGURA}>
        <Barra titulo="Cruzadinha" />
        <h1 className="so">Cruzadinha</h1>
      </Campo>
    )

  const andar = (nova: Partida) => {
    mudar(nova)
    if (nova.etapa !== 'fim' || p.etapa !== 'jogo') return
    void marcarVistos('cruzada', nova.postas.map((w) => idDe(w.palavra)))
    // A partida já acabou aqui: quem for ler e não voltar não perde os pontos.
    guardar(nova)
  }
  const verResultado = () => {
    som('fim')
    mudar({ ...p, etapa: 'resultado' })
  }
  if (p.etapa !== 'resultado') return <Jogo key={p.em} p={p} m={m} mudar={andar} aoSeguir={verResultado} />

  const { pontos } = contas(p)
  const n = p.dicas.length
  const itens = p.postas.map(({ palavra }) => ({ texto: comMaiuscula(palavra), apoio: pistaDe(palavra).pista, ref: pistaDe(palavra).ref }))
  return (
    <Campo cor="jenipapo">
      <Resultado
        titulo="Cruzadinha completa"
        pesos={itens.flatMap((x) => [x.texto.length, ...nomeTrecho(lerTrecho(x.ref)!).split(' ').map((w) => w.length)])}
        novo={{ nome: 'Outra cruzadinha', aoTocar: () => mudar(null) }}
        guardou={p.guardou}
      >
        <p>
          Você ganhou {pontos} pontos. {n === 0 ? `As ${QUANTAS} palavras saíram sem ajuda.` : n === QUANTAS ? 'Agora vale ler onde cada uma aparece.' : `${QUANTAS - n === 1 ? '1 palavra saiu' : `${QUANTAS - n} palavras saíram`} sem ajuda.`}
        </p>
        <ListaDeTrechos titulo="As palavras" itens={itens} />
      </Resultado>
    </Campo>
  )
}
