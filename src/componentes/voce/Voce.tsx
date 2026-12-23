'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { TRADUCAO } from '@/dados/biblia'
import { pontosDe } from '@/dados/progresso'
import { quantosDeCor } from '@/dados/rever'
import type { Leitura } from '@/nucleo/guardados'
import { totalCapitulos } from '@/nucleo/referencia'
import { Icone } from '../Icone'
import { ComoGanhar } from '../progresso/ComoGanhar'
import { Nivel } from '../progresso/Nivel'
import { Progresso } from '../progresso/Progresso'
import { Tecidos } from '../progresso/Tecidos'
import { Tecido } from '../Tecido'
import { conta, resumirGuardados } from './contas'
import { Linha } from './Linha'
import { enderecoNovo, partePedida } from './partes'
import { NaoDeuParaLer, useGuardado } from './useGuardado'
import css from './voce.module.css'

const LIVROS = TRADUCAO.livros
const CAPITULOS = LIVROS.reduce((n, l) => n + l.versiculos.length, 0)

/** O que a pessoa já fez: nível, leitura, dias, acertos e medalhas. O que se ajusta fica em /ajustes. */
export function Voce() {
  const { dados, tentar } = useGuardado()
  const guardados = dados && resumirGuardados({ marcacoes: dados.marcacoes.length, favoritos: dados.favoritos.length, notas: dados.notas.length, decor: quantosDeCor(dados.rever) })
  useEnderecoAntigo()
  return (
    <div className={css.voce}>
      <div className={css.alto}>
        <div className={css.barra}>
          <Link href="/ajustes">
            <Icone nome="engrenagem" tamanho={22} traco={2} />
            Ajustes
          </Link>
        </div>
        <Nivel dados={dados} />
        <Lidos leituras={dados === null ? [] : dados?.leituras} />
      </div>
      <div className={css.resto} data-espera={dados === undefined}>
        {dados && (
          <>
            <Tecidos pontos={pontosDe(dados)} />
            <ComoGanhar partidas={dados.partidas} />
          </>
        )}
        <Progresso dados={dados} />
        <Linha href="/planos" titulo="Planos de leitura" apoio="A Bíblia em 1 ano ou uma parte dela em 30 ou 90 dias" />
        {dados === null ? (
          <NaoDeuParaLer aoTentar={tentar} />
        ) : (
          <Linha href={guardados?.href ?? '/guardados'} titulo="Guardados" apoio={guardados ? guardados.texto || 'O que você marcar, favoritar ou anotar' : undefined} />
        )}
      </div>
    </div>
  )
}

/** Quem chega por `/voce#backup` e parecidos segue para a mesma parte em Ajustes. */
function useEnderecoAntigo() {
  const router = useRouter()
  useEffect(() => {
    const olhar = () => {
      const novo = enderecoNovo(partePedida())
      if (novo) router.replace(novo)
    }
    olhar()
    addEventListener('hashchange', olhar)
    return () => removeEventListener('hashchange', olhar)
  }, [router])
}

/** Os livros desta edição em uma faixa só. Cada listra enche conforme os capítulos lidos. */
function Lidos({ leituras }: { leituras?: Leitura[] }) {
  const porLivro = new Map<string, number>()
  leituras?.forEach(({ cap }) => {
    const l = cap.slice(0, 3)
    porLivro.set(l, (porLivro.get(l) ?? 0) + 1)
  })
  const cor = (i: number) => {
    const { id } = LIVROS[i]
    const lidos = porLivro.get(id)
    if (!lidos) return 'var(--falta)'
    const tinta = i < 39 ? 'var(--antigo)' : 'var(--novo)'
    const parte = lidos / totalCapitulos(id)
    if (parte >= 1) return tinta
    // Um capítulo só em um livro grande seria um fio invisível: por isso o mínimo. De cima para baixo, porque embaixo está a franja.
    return `linear-gradient(${tinta} ${Math.max(16, parte * 100)}%, var(--falta) 0)`
  }
  return (
    <section className={css.lidos}>
      <h2>Sua leitura, livro por livro</h2>
      <p>
        {leituras &&
          (leituras.length
            ? `Você já leu ${leituras.length.toLocaleString('pt-BR')} dos ${CAPITULOS.toLocaleString('pt-BR')} capítulos, em ${conta(porLivro.size, 'livro', 'livros')}.`
            : 'O que você ler até o fim aparece aqui.')}
      </p>
      <div className={css.livros}>{leituras && <Tecido pesos={LIVROS.map((l) => l.letras)} cores={cor} altura={64} vao={1} tecer />}</div>
      <p className={css.pontas} aria-hidden="true">
        <span>Gênesis</span>
        <span>Apocalipse</span>
      </p>
      <p className={css.legenda}>Cada listra é um livro, no tamanho real. A cor mostra o que você já leu.</p>
    </section>
  )
}
