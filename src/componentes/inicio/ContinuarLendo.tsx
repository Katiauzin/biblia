'use client'
import { useLiveQuery } from 'dexie-react-hooks'
import Link from 'next/link'
import { TRADUCAO } from '@/dados/biblia'
import { doCapitulo, VAZIO } from '@/dados/banco'
import { useConsulta } from '@/dados/consulta'
import { infoLivro } from '@/nucleo/livros'
import { enderecoLeitura, formatar } from '@/nucleo/referencia'
import { pesosDoCapitulo } from '@/nucleo/texto'
import { Botao } from '../Botao'
import { Icone } from '../Icone'
import { Tecido } from '../Tecido'
import css from './ContinuarLendo.module.css'
import { LinhaDoInicio } from './LinhaDoInicio'
import { emAndamento, useNova, type Retomada } from './retomar'
import { useCapitulo } from './useCapitulo'

export function ContinuarLendo() {
  const lista = useConsulta(emAndamento, [], [])
  const nova = useNova()
  if (!lista || nova === undefined) return <div className={css.espera} />
  // Quem já faz lições ou joga não é apresentado ao app todo dia: as missões e a Trilha é que vêm primeiro.
  if (!lista.length) return nova ? <PorOndeComecar /> : <LinhaDoInicio href="/biblia" titulo="Ler a Bíblia" apoio="Escolha um livro para começar" />
  const [atual, ...outros] = lista
  return (
    <>
      <Atual r={atual} />
      {outros.length > 0 && (
        <ul className={css.outros} aria-label="Outros livros em andamento">
          {outros.map((r) => (
            <li key={r.l}>
              <Link href={enderecoLeitura(r)}>
                <span className={css.linha}>
                  <b>{formatar({ l: r.l, c: r.c })}</b>
                  <Onde r={r} />
                </span>
                <Mapa r={r} altura={12} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

function Atual({ r }: { r: Retomada }) {
  const fim = r.lido?.l === r.l && r.lido.c === r.c
  return (
    <section className={css.atual}>
      <div className={css.linha}>
        <h2>{fim ? `Você terminou ${formatar({ l: r.l })}` : `Continuar ${r.l === 'PSA' ? 'no' : 'em'} ${formatar({ l: r.l, c: r.c })}`}</h2>
        {!fim && <Onde r={r} />}
      </div>
      <Mapa r={fim ? { ...r, v: Infinity } : r} altura={28} />
      <Botao variante="ler" cheio href={fim ? '/biblia' : enderecoLeitura(r)}>
        {fim ? 'Escolher outro livro' : 'Continuar lendo'}
      </Botao>
    </section>
  )
}

const Onde = ({ r }: { r: Retomada }) => <span className="sub">{r.lido ? `${formatar(r.lido)} lido` : `versículo ${r.v}`}</span>

/** A faixa do capítulo: escuro até onde parou, colorido onde há marcação. */
function Mapa({ r, altura }: { r: Retomada; altura: number }) {
  const { cap } = useCapitulo(r.l, r.c)
  const { marcas } = useLiveQuery(() => doCapitulo(r.l, r.c).catch(() => VAZIO), [r.l, r.c], VAZIO)
  return (
    <div className={css.mapa} style={{ height: altura }}>
      {cap && (
        <Tecido
          pesos={pesosDoCapitulo(cap)}
          cores={(i) => {
            const { v } = cap.versos[i]
            const cor = marcas.get(v)
            return cor ? `var(--f-${cor})` : v <= (r.v ?? 0) ? 'var(--texto)' : 'var(--apagado)'
          }}
          altura={altura}
          vao={2}
        />
      )}
    </div>
  )
}

const SUGESTOES = [
  { l: 'MRK', sobre: 'A vida de Jesus em 16 capítulos curtos', cores: ['var(--anil)', 'var(--acafrao)'] },
  { l: 'PSA', sobre: 'Orações e cânticos, para ler um de cada vez', cores: ['var(--mate)', 'var(--urucum)'] },
  { l: 'GEN', sobre: 'As primeiras histórias da Bíblia', cores: ['var(--pau)', 'var(--acafrao)'] },
  { l: 'RUT', sobre: 'Uma história inteira em 4 capítulos', cores: ['var(--urucum)', 'var(--anil)'] },
]

function PorOndeComecar() {
  return (
    <section className={css.comecar}>
      <h2>Por onde começar</h2>
      <ul>
        {SUGESTOES.map(({ l, sobre, cores }) => (
          <li key={l}>
            <Link href={enderecoLeitura({ l })}>
              {/* Cada listra é um capítulo, do tamanho real. */}
              <Tecido pesos={TRADUCAO.livros.find((x) => x.id === l)!.versiculos} cores={cores} altura={48} className={css.amostra} />
              <span>
                <b>{infoLivro(l)!.nome}</b>
                <small>{sobre}</small>
              </span>
              <Icone nome="avanca" tamanho={20} />
            </Link>
          </li>
        ))}
      </ul>
      <Botao variante="ler" cheio href="/biblia">
        Ver os {TRADUCAO.livros.length} livros desta edição
      </Botao>
    </section>
  )
}
