import Link from 'next/link'
import { diaCorrido } from '@/nucleo/calendario'
import type { Partida } from '@/nucleo/guardados'
import { feitasNoDia, MISSOES, PONTOS_DA_MISSAO, PONTOS_DAS_TRES } from '@/nucleo/missoes'
import { PONTOS_CAPITULO } from '@/nucleo/progresso'
import { PONTOS_DA_LICAO } from '@/nucleo/trilha'
import { Icone } from '../Icone'
import { useAgora } from '../inicio/useAgora'
import css from './ComoGanhar.module.css'

/** O que soma pontos, com o caminho de cada coisa, e como estão as missões de hoje. */
export function ComoGanhar({ partidas }: { partidas: readonly Partida[] }) {
  const agora = useAgora()
  const feitas = agora ? feitasNoDia(partidas, diaCorrido(agora)).length : 0
  const linhas = [
    { href: '/biblia', nome: 'Ler um capítulo', vale: `${PONTOS_CAPITULO} pontos` },
    { href: '/trilha', nome: 'Fazer uma lição da Trilha', vale: `${PONTOS_DA_LICAO} pontos ou mais` },
    { href: '/jogar', nome: 'Terminar um jogo', vale: 'Cada jogo mostra quanto vale' },
    {
      // Um #missoes se perderia quando o app aberto é de uma publicação anterior: a tela recarrega sem ele.
      href: '/?ver=missoes',
      nome: 'Cumprir as missões do dia',
      vale: feitas === MISSOES.length ? 'As três de hoje estão feitas' : `${PONTOS_DA_MISSAO} pontos cada uma, e mais ${PONTOS_DAS_TRES} pelas três. ${feitas ? `Hoje: ${feitas} de ${MISSOES.length}.` : ''}`,
    },
  ]
  return (
    <section className={css.como} aria-labelledby="como-ganhar">
      <h2 id="como-ganhar">Como ganhar pontos</h2>
      <ul>
        {linhas.map((l) => (
          <li key={l.href}>
            <Link href={l.href}>
              <span>
                <b>{l.nome}</b>
                <span className="sub">{l.vale}</span>
              </span>
              <Icone nome="avanca" tamanho={20} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
