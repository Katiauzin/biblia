'use client'
import Link from 'next/link'
import { useState } from 'react'
import { lerGuardado } from '@/dados/backup'
import { reabrir } from '@/dados/banco'
import { TRADUCAO } from '@/dados/biblia'
import { useConsulta } from '@/dados/consulta'
import { pontosDe } from '@/dados/progresso'
import type { Leitura } from '@/nucleo/guardados'
import { totalCapitulos } from '@/nucleo/referencia'
import type { Versiculo } from '@/nucleo/tipos'
import { Botao } from '../Botao'
import { ConviteInstalar } from '../ConviteInstalar'
import { Icone } from '../Icone'
import { ComoGanhar } from '../progresso/ComoGanhar'
import { Nivel } from '../progresso/Nivel'
import { Progresso } from '../progresso/Progresso'
import { Tecidos } from '../progresso/Tecidos'
import { Tecido } from '../Tecido'
import { Ajustes } from './Ajustes'
import { ApagarTudo, Backup } from './Backup'
import { conta, resumirGuardados } from './contas'
import { SemInternet } from './SemInternet'
import css from './voce.module.css'

const LIVROS = TRADUCAO.livros
const CAPITULOS = LIVROS.reduce((n, l) => n + l.versiculos.length, 0)

export function Voce({ amostra }: { amostra: Versiculo[] }) {
  const [vez, setVez] = useState(0)
  // Sem valor enquanto lê. Nulo se o aparelho não deixou ler.
  const dados = useConsulta(() => lerGuardado().catch(() => null), [vez], null)
  const guardados = dados && resumirGuardados({ marcacoes: dados.marcacoes.length, favoritos: dados.favoritos.length, notas: dados.notas.length })
  return (
    <div className={css.voce}>
      <div className={css.alto}>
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
          <section className={css.bloco} role="alert">
            <h2>Não deu para ler o que está guardado</h2>
            <p className={css.apoio}>O navegador não abriu os dados deste aparelho. Se a aba for privada, abra o app em uma aba comum.</p>
            <Botao
              variante="contorno"
              onClick={() => {
                reabrir()
                setVez(vez + 1)
              }}
            >
              Tentar de novo
            </Botao>
          </section>
        ) : (
          <Linha href={guardados?.href ?? '/guardados'} titulo="Guardados" apoio={guardados ? guardados.texto || 'O que você marcar, favoritar ou anotar' : undefined} />
        )}
        <Ajustes amostra={amostra} />
        <SemInternet />
        <ConviteInstalar sempre />
        <Backup dados={dados} />
        <Linha href="/sobre" titulo="Sobre" apoio="Texto bíblico, correções, licenças e privacidade" />
        <ApagarTudo dados={dados} />
      </div>
    </div>
  )
}

function Linha({ href, titulo, apoio }: { href: string; titulo: string; apoio?: string }) {
  return (
    <Link href={href} className={css.linha}>
      <span>
        <b>{titulo}</b>
        <span className="sub">{apoio}</span>
      </span>
      <Icone nome="avanca" tamanho={20} />
    </Link>
  )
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
