'use client'
import { useEffect, useState } from 'react'
import { guardarPartida, marcarVistos, mostrarGuardada } from '@/dados/jogo'
import { useAoAbrir, useNaAba } from '@/dados/naAba'
import { tocar as som } from '@/dados/som'
import { pontosDaCaca } from '@/nucleo/caca'
import { montarGrade, type Grade } from '@/nucleo/jogos'
import { lerTrecho, nomeTrecho } from '@/nucleo/trecho'
import { Campo } from '../jogo/Campo'
import { Resultado } from '../jogo/Resultado'
import { ListaDeTrechos } from '../memoria/ListaDeTrechos'
import { useUmToqueSo } from '../ordem/gestos'
import { useAoDeixar } from '../quem/toques'
import { CHAVE, confere, QUANTAS, semTema, TEMAS, type Aba, type Partida } from './aba'
import { Jogo } from './Jogo'
import { Temas } from './Temas'

export function Caca() {
  const [aba, mudar] = useNaAba<Aba>(CHAVE, () => ({ tema: null, partidas: {} }), confere)
  useUmToqueSo()
  const tema = TEMAS.find((t) => t.id === aba?.tema)
  const p = tema && aba!.partidas[tema.id]

  // Quem termina e sai para outra tela do app começa pelos temas quando volta. Quem vai ler encontra o resultado aqui.
  useAoDeixar(() => {
    if (!tema || !p || p.etapa === 'jogo') return
    try {
      sessionStorage.setItem(CHAVE, JSON.stringify(semTema(aba!, tema.id)))
    } catch {
      // Sem espaço ou bloqueado: a aba já não guardava nada.
    }
  })

  // Montar a grade pode levar alguns quadros em um celular lento: a tela aparece antes, com as casas vazias.
  const chave = tema && p && `${tema.id}/${p.semente}`
  const [montada, setMontada] = useState<{ chave: string; grade: Grade }>()
  useEffect(() => {
    if (!chave) return
    const t = setTimeout(() => setMontada({ chave, grade: montarGrade(tema, QUANTAS, p.semente) }))
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a chave já diz o tema e a semente
  }, [chave])
  const grade = montada?.chave === chave ? montada?.grade : undefined

  const mudarUma = (id: string, m: Partial<Partida>) => mudar((a) => (a.partidas[id] ? { ...a, partidas: { ...a.partidas, [id]: { ...a.partidas[id], ...m } } } : a))
  const guardar = async (id: string, x: Partida, deNovo = false) => {
    // Quem só pediu para ver as palavras não jogou.
    if (!x.achadas.length && !x.dicas.length) return mostrarGuardada()
    await guardarPartida({ jogo: 'caca', pontos: pontosDaCaca(x.achadas, x.dicas), certas: x.achadas.length, total: QUANTAS }, new Date(x.inicio), deNovo).then((ok) => ok === (x.guardou !== false) || mudarUma(id, { guardou: ok }))
  }
  useAoAbrir(aba, async (a) => {
    // O tema aberto por último: é o fim dele que está na tela.
    const prontas = Object.entries(a.partidas).filter(([, x]) => x.etapa !== 'jogo')
    for (const [id, x] of prontas.sort(([um], [outro]) => Number(um === a.tema) - Number(outro === a.tema))) await guardar(id, x, true)
  })

  if (!aba) return <Campo cor="acafrao">{null}</Campo>
  if (!tema || !p) return <Temas partidas={aba.partidas} aoEscolher={(id) => {
          const ja = aba.partidas[id]
          // Voltar a um tema já terminado mostra os pontos dele, e não os do último.
          if (ja && ja.etapa !== 'jogo') void guardar(id, ja, true)
          mudar((a) => ({ tema: id, partidas: { [id]: { semente: Math.floor(Math.random() * 2 ** 32), inicio: Date.now(), achadas: [], dicas: [], etapa: 'jogo' }, ...a.partidas } }))
        }} />

  const daVez = (m: Partial<Partida>) => mudarUma(tema.id, m)
  const terminar = (achadas: string[]) => {
    if (p.etapa !== 'jogo') return
    daVez({ achadas, etapa: 'fim' })
    void marcarVistos('caca', [tema.id])
    void guardar(tema.id, { ...p, achadas })
  }

  if (p.etapa !== 'resultado')
    return (
      <Jogo
        key={chave}
        tema={tema}
        p={p}
        grade={grade}
        aoAchar={(w) => (p.achadas.length + 1 < QUANTAS ? daVez({ achadas: [...p.achadas, w] }) : terminar([...p.achadas, w]))}
        aoPedirDica={(w) => p.dicas.includes(w) || daVez({ dicas: [...p.dicas, w] })}
        aoDesistir={() => terminar(p.achadas)}
        aoTrocar={() => mudar((a) => ({ ...a, tema: null }))}
        aoSeguir={() => {
          som('fim')
          daVez({ etapa: 'resultado' })
        }}
      />
    )

  const n = p.achadas.length
  const pontos = pontosDaCaca(p.achadas, p.dicas)
  return (
    <Campo cor="jenipapo">
      {grade && (
        <Resultado
          titulo={n === QUANTAS ? `Você achou as ${QUANTAS} palavras` : n ? `Você achou ${n} de ${QUANTAS} palavras` : `Aqui estão as ${QUANTAS} palavras`}
          pesos={grade.palavras.flatMap((w) => [w.casas.length, ...nomeTrecho(lerTrecho(w.ref)!).split(' ').map((x) => x.length)])}
          novo={{ nome: 'Jogar outro tema', aoTocar: () => mudar((a) => semTema(a, tema.id)) }}
          guardou={p.guardou}
        >
          <p>{pontos ? `Você ganhou ${pontos} ${pontos === 1 ? 'ponto' : 'pontos'}.` : 'Boa hora para ler onde cada uma aparece.'}</p>
          <ListaDeTrechos titulo={tema.titulo} itens={grade.palavras.map(({ texto, ref }) => ({ texto, ref }))} />
        </Resultado>
      )}
    </Campo>
  )
}
