'use client'
import { useEffect, useState } from 'react'
import { guardarPartida, marcarVistos } from '@/dados/jogo'
import { useNaAba } from '@/dados/naAba'
import { pontosDaCaca } from '@/nucleo/caca'
import { montarGrade, type Grade } from '@/nucleo/jogos'
import { lerTrecho, nomeTrecho } from '@/nucleo/trecho'
import { Campo } from '../jogo/Campo'
import { Resultado } from '../jogo/Resultado'
import { ListaDeTrechos } from '../memoria/ListaDeTrechos'
import { useUmToqueSo } from '../ordem/gestos'
import { CHAVE, confere, QUANTAS, semTema, TEMAS, type Aba, type Partida } from './aba'
import { Jogo } from './Jogo'
import { Temas } from './Temas'

export function Caca() {
  const [aba, mudar] = useNaAba<Aba>(CHAVE, () => ({ tema: null, partidas: {} }), confere)
  useUmToqueSo()
  const tema = TEMAS.find((t) => t.id === aba?.tema)
  const p = tema && aba!.partidas[tema.id]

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

  if (!aba) return <Campo cor="acafrao">{null}</Campo>
  if (!tema || !p) return <Temas partidas={aba.partidas} aoEscolher={(id) => mudar((a) => ({ tema: id, partidas: { [id]: { semente: Math.floor(Math.random() * 2 ** 32), inicio: Date.now(), achadas: [], dicas: [], etapa: 'jogo' }, ...a.partidas } }))} />

  const daVez = (m: Partial<Partida>) => mudar((a) => (a.partidas[tema.id] ? { ...a, partidas: { ...a.partidas, [tema.id]: { ...a.partidas[tema.id], ...m } } } : a))
  const terminar = (achadas: string[]) => {
    if (p.etapa !== 'jogo') return
    daVez({ achadas, etapa: 'fim' })
    void marcarVistos('caca', [tema.id])
    // Quem só pediu para ver as palavras não jogou.
    if (achadas.length || p.dicas.length) void guardarPartida({ jogo: 'caca', pontos: pontosDaCaca(achadas, p.dicas), certas: achadas.length, total: QUANTAS }, new Date(p.inicio)).then((guardou) => daVez({ guardou }))
  }

  // Quem termina e sai para outra tela do app começa pelos temas quando volta. Quem vai ler encontra o resultado aqui.
  const aoSair = () => {
    try {
      sessionStorage.setItem(CHAVE, JSON.stringify(semTema(aba, tema.id)))
    } catch {
      // Sem espaço ou bloqueado: a aba já não guardava nada.
    }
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
        aoSeguir={() => daVez({ etapa: 'resultado' })}
        aoSair={aoSair}
      />
    )

  const n = p.achadas.length
  const pontos = pontosDaCaca(p.achadas, p.dicas)
  return (
    <div style={{ display: 'contents' }} onClickCapture={(e) => (e.target as Element).closest('a:not([href^="/ler"])') && aoSair()}>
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
    </div>
  )
}
