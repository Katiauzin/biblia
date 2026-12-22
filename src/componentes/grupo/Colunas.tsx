import type { CSSProperties } from 'react'
import { acertosDasEquipes, colocacao, maximo, type Lugar, type Partida } from '@/nucleo/grupo'
import css from './Colunas.module.css'
import { Pano } from './equipe'

/** Do meio para as pontas: 6º, 4º, 2º, 1º, 3º, 5º. */
const emPodio = (l: Lugar[]) => l.reduce<Lugar[]>((r, x, i) => (i % 2 ? [x, ...r] : [...r, x]), [])

/**
 * O placar: uma coluna de tecido para cada equipe, com um pedaço por acerto. Com muitas equipes em tela estreita,
 * os nomes não cabem embaixo das colunas e vão para uma lista. Quem usa leitor de tela recebe sempre a lista.
 * `modo`: na rodada, a coluna cresce o que a equipe ganhou; no pódio, cresce inteira, do último ao primeiro lugar.
 */
export function Colunas({ partida, modo }: { partida: Partida; modo: 'rodada' | 'podio' | 'parado' }) {
  const lugares = colocacao(partida)
  const acertos = acertosDasEquipes(partida)
  // A escala guarda espaço para crescer, e a primeira colocada nunca passa do alto.
  const teto = Math.max(lugares[0].pontos, maximo(partida) / 2)
  const colunas = modo === 'podio' ? emPodio(lugares) : [...lugares].sort((a, b) => a.equipe - b.equipe)
  const antes = ({ pontos, ganhou }: Lugar) => (modo === 'podio' ? 0 : modo === 'rodada' ? pontos - ganhou : pontos)
  return (
    <div className={css.quadro}>
      <div className={css.conjunto} data-muitas={lugares.length > 3} data-modo={modo}>
        <div className={css.colunas} aria-hidden="true">
          {colunas.map((l) => (
            <div
              key={l.equipe}
              className={css.coluna}
              style={{ '--agora': l.pontos / teto, '--antes': antes(l) / teto, '--e': l.equipe, '--n': modo === 'podio' ? lugares.length - lugares.indexOf(l) : 1 } as CSSProperties}
            >
              <div className={css.trilho}>
                {modo === 'rodada' && l.ganhou > 0 && <small>+{l.ganhou}</small>}
                <b>{l.pontos}</b>
                <div className={css.tear}>
                  <div className={css.pedacos}>
                    {acertos[l.equipe].map((pontos, i) => (
                      <Pano key={i} equipe={l.equipe} style={{ flex: pontos }} />
                    ))}
                  </div>
                  <Pano equipe={l.equipe} className={css.barra} />
                </div>
              </div>
              <span className={css.nome}>
                <b>{l.lugar}º</b> <span>{partida.equipes[l.equipe]}</span>
              </span>
            </div>
          ))}
        </div>
        <ol className={css.lista} aria-label="Placar">
          {lugares.map((l) => (
            <li key={l.equipe}>
              <b>{l.lugar}º</b>
              <Pano equipe={l.equipe} className={css.amostra} />
              <span>{partida.equipes[l.equipe]}</span>
              <strong>
                {l.pontos}
                <span className="so">
                  {' pontos'}
                  {modo === 'rodada' && l.ganhou > 0 && `, ${l.ganhou} nesta rodada`}
                </span>
              </strong>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}
