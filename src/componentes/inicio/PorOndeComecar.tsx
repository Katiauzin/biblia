'use client'
import Link from 'next/link'
import { useRef, type ReactNode } from 'react'
import { TRADUCAO } from '@/dados/biblia'
import { UNIDADES } from '@/dados/trilha'
import { enderecoLeitura } from '@/nucleo/referencia'
import { Icone } from '../Icone'
import { JOGOS } from '../jogar/lista'
import { pedirCortina } from '../jogo/Cortina'
import { Tecido } from '../Tecido'
import { useSecao } from '../useSecao'
import css from './PorOndeComecar.module.css'

const [LICAO] = UNIDADES[0].licoes
/** O pano de cada saída. No de ler, cada listra é um capítulo de Marcos, do tamanho real. */
const SAIDAS: { href: string; nome: string; sobre: ReactNode; pesos: readonly number[]; cores: string[]; aoIr?: () => void }[] = [
  {
    href: enderecoLeitura({ l: 'MRK' }),
    nome: 'Ler a Bíblia aos poucos',
    sobre: 'Comece por Marcos, a vida de Jesus em 16 capítulos curtos',
    pesos: TRADUCAO.livros.find((l) => l.id === 'MRK')!.versiculos,
    cores: ['var(--anil)', 'var(--acafrao)'],
  },
  { href: `/licao?l=${LICAO.id}`, nome: 'Aprender com lições curtas', sobre: `A primeira se chama ${LICAO.titulo}`, pesos: [5, 2, 6, 2, 5], cores: ['var(--mate)', 'var(--acafrao)', 'var(--mate)', 'var(--urucum)'], aoIr: pedirCortina },
  { href: '/jogar', nome: 'Brincar', sobre: `Quiz, memória, caça-palavras e mais ${JOGOS.length - 3} jogos`, pesos: [3, 3, 2, 4, 2, 3], cores: ['var(--pau)', 'var(--acafrao)', 'var(--urucum)'] },
]

/** Quem abre o app pela primeira vez escolhe entre três saídas, todas a um toque. */
export function PorOndeComecar() {
  const secao = useRef<HTMLElement>(null)
  // "Como ganhar pontos" manda para as missões, que nesta primeira visita ainda são estas saídas.
  useSecao('missoes', secao)
  return (
    <section ref={secao} id="missoes" className={css.comecar} data-pronto aria-labelledby="comecar">
      <h2 id="comecar">Por onde começar</h2>
      <ul>
        {SAIDAS.map(({ href, nome, sobre, pesos, cores, aoIr }) => (
          <li key={href}>
            <Link href={href} onClick={aoIr}>
              <Tecido pesos={pesos} cores={cores} altura={52} />
              <span>
                <b>{nome}</b>
                <span className="sub">{sobre}</span>
              </span>
              <Icone nome="avanca" tamanho={20} />
            </Link>
          </li>
        ))}
      </ul>
      <Link href="/biblia" className={css.livros}>
        Ver os {TRADUCAO.livros.length} livros
      </Link>
    </section>
  )
}
