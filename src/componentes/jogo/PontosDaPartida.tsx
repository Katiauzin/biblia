'use client'
import { useEffect, useState, type CSSProperties } from 'react'
import { useConsulta } from '@/dados/consulta'
import { useUltimaPartida } from '@/dados/jogo'
import { ganhoDe, lerDosPontos, type Ganho } from '@/dados/nivel'
import { pontosDe } from '@/dados/progresso'
import { NIVEIS_COM_NOME, subida } from '@/nucleo/niveis'
import { PanoDoNivel } from '../progresso/PanoDoNivel'
import css from './PontosDaPartida.module.css'

const numero = (n: number) => n.toLocaleString('pt-BR')
/** Uma partida que já estava guardada antes desta visita não diz quanto somou. Depois disto, aparece só o nível. */
const PACIENCIA = 700

/**
 * Quanto a partida somou e a barra do nível andando, no fim de um jogo ou de uma lição.
 * Espera o aparelho guardar e só então aparece, com o lugar já marcado: o número não muda na frente da pessoa.
 */
export function PontosDaPartida() {
  const ultima = useUltimaPartida()
  const dados = useConsulta(() => lerDosPontos().catch(() => null), [], null)
  const [esperou, setEsperou] = useState(false)
  const [ganho, setGanho] = useState<Ganho>()
  useEffect(() => {
    const t = setTimeout(() => setEsperou(true), PACIENCIA)
    return () => clearTimeout(t)
  }, [])

  if (dados && !ganho && ultima !== 'guardando') {
    const p = ultima && dados.partidas.find((x) => x.jogo === ultima.jogo && x.em === ultima.em)
    if (p) setGanho(ganhoDe(p, dados, ultima?.fim))
    else if (esperou) {
      const pontos = pontosDe(dados)
      setGanho({ partida: 0, missoes: 0, antes: pontos, depois: pontos })
    }
  }
  if (dados === null) return null

  const { partida, missoes, antes, depois } = ganho ?? { partida: 0, missoes: 0, antes: 0, depois: 0 }
  const s = subida(depois)
  const subiu = subida(antes).nivel < s.nivel
  const { pano } = NIVEIS_COM_NOME[Math.min(s.nivel, NIVEIS_COM_NOME.length) - 1]
  return (
    <section className={css.pontos} data-pronto={Boolean(ganho)} aria-label="Seu nível">
      <PanoDoNivel id={pano} className={css.pano} />
      <div>
        <h2>
          Nível {s.nivel}, {s.nome}
          {depois > antes && (
            <span className={css.mais}>
              <span aria-hidden="true">+{numero(depois - antes)}</span>
              <span className="so">, somou {numero(depois - antes)}</span>
            </span>
          )}
        </h2>
        {/* A barra já traz o que havia antes, e a parte desta partida entra depois. A frase diz o mesmo com números. */}
        <div className={css.barra} aria-hidden="true">
          <i key={depois} style={{ '--antes': subiu ? 0 : subida(antes).parte, '--agora': s.parte } as CSSProperties} />
        </div>
        <p>
          {missoes > 0 && (partida ? `São ${numero(partida)} ${ultima !== 'guardando' && ultima?.jogo === 'licao' ? 'da lição' : 'da partida'} e ${numero(missoes)} das missões do dia. ` : 'São das missões do dia. ')}
          {s.falta === 1 ? 'Falta 1 ponto' : `Faltam ${numero(s.falta)} pontos`} para o nível {s.nivel + 1}.
        </p>
      </div>
    </section>
  )
}
