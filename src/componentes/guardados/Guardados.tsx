'use client'
import { useLiveQuery } from 'dexie-react-hooks'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useMemo, useReducer, useState } from 'react'
import { TRADUCAO } from '@/dados/biblia'
import { CORES, NOME_COR, reabrir, ultimaPosicao } from '@/dados/banco'
import { enderecoLeitura } from '@/nucleo/referencia'
import { Botao } from '../Botao'
import { Anotacao } from '../leitura/Anotacao'
import { Tecido } from '../Tecido'
import css from './Guardados.module.css'
import { Item } from './Item'
import { LISTAS, ordenar, useGuardados, useVersos, type Guardado, type Guardados as Dados, type Lista } from './useGuardados'

const NOME: Record<Lista, string> = { marcacoes: 'Marcações', favoritos: 'Favoritos', notas: 'Anotações' }
/** Como cada lista aparece no endereço. */
const VER: Record<Lista, string> = { marcacoes: 'marcacoes', favoritos: 'favoritos', notas: 'anotacoes' }

type Recorte = { lista: Lista; cor?: string; ordem?: string }
function endereco({ lista, cor, ordem }: Recorte) {
  const q = new URLSearchParams({ ver: VER[lista] })
  if (cor) q.set('cor', cor)
  if (ordem) q.set('ordem', ordem)
  return `/guardados?${q}`
}

export function Guardados() {
  const q = useSearchParams()
  const [vez, tentar] = useReducer((n: number) => n + 1, 0)
  const dados = useGuardados(vez)
  const lista = LISTAS.find((l) => VER[l] === q.get('ver')) ?? 'marcacoes'
  const cor = lista === 'marcacoes' ? CORES.find((c) => c === q.get('cor')) : undefined
  const ordem = q.get('ordem') === 'biblia' ? 'biblia' : undefined

  return (
    <div className={css.guardados}>
      <Cabecalho dados={dados === 'erro' ? undefined : dados} lista={lista} ordem={ordem} />
      <div className={css.corpo} aria-busy={!dados}>
        {dados === 'erro' ? (
          <section className={css.recado}>
            <h2>Não deu para abrir seus guardados</h2>
            <p>Este navegador não deixou ler o que está no aparelho. Isso acontece em algumas abas privadas. A leitura continua funcionando.</p>
            <Botao
              onClick={() => {
                reabrir()
                tentar()
              }}
            >
              Tentar de novo
            </Botao>
          </section>
        ) : (
          dados && <Itens key={lista} todos={dados[lista]} recorte={{ lista, cor, ordem }} />
        )}
      </div>
    </div>
  )
}

/** O que aparece antes de o endereço ser lido. */
export const Abrindo = () => (
  <div className={css.guardados}>
    <Cabecalho />
  </div>
)

function Cabecalho({ dados, lista, ordem }: { dados?: Dados; lista?: Lista; ordem?: string }) {
  const comAlgo = new Set(dados && LISTAS.flatMap((l) => dados[l].map((i) => i.onde.l)))
  return (
    <header className={css.topo}>
      <h1 tabIndex={-1}>Guardados</h1>
      {/* Os livros da Bíblia no tamanho real. Os acesos têm algo guardado. */}
      <Tecido pesos={TRADUCAO.livros.map((l) => l.letras)} cores={(i) => (comAlgo.has(TRADUCAO.livros[i].id) ? 'var(--acafrao)' : 'rgb(255 255 255 / 0.24)')} altura={28} vao={1} />
      <nav aria-label="Listas">
        <ul className={css.abas}>
          {LISTAS.map((l) => (
            <li key={l}>
              <Link href={endereco({ lista: l, ordem })} aria-current={l === lista ? 'page' : undefined}>
                <b>{dados?.[l].length}</b> <span>{NOME[l]}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  )
}

function Itens({ todos, recorte }: { todos: Guardado[]; recorte: Recorte }) {
  const { lista, cor, ordem } = recorte
  const router = useRouter()
  const itens = useMemo(() => ordenar(cor ? todos.filter((i) => i.cor === cor) : todos, ordem === 'biblia'), [todos, cor, ordem])
  const { pronto, falhas, tentar, versoDe } = useVersos(itens)
  const [editando, setEditando] = useState<Guardado>()
  const bloco = editando && versoDe(editando)
  if (!todos.length) return <Vazio lista={lista} />

  const cores = CORES.map((c) => ({ c, n: todos.filter((i) => i.cor === c).length })).filter(({ c, n }) => n || c === cor)
  return (
    <>
      <div className={css.ajustes}>
        {lista === 'marcacoes' && (
          <nav aria-label="Filtrar por cor">
            <ul className={css.cores}>
              <li>
                <Link href={endereco({ lista, ordem })} aria-current={cor ? undefined : 'true'}>
                  Todas
                </Link>
              </li>
              {cores.map(({ c, n }) => (
                <li key={c}>
                  <Link href={endereco({ lista, ordem, cor: c })} aria-current={c === cor ? 'true' : undefined}>
                    <i style={{ background: `var(--m-${c})`, borderColor: `var(--f-${c})` }} />
                    {NOME_COR[c]} {n}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
        <label className={css.ordem}>
          <span>Ordem</span>
          <select value={ordem ?? ''} onChange={(e) => router.replace(endereco({ lista, cor, ordem: e.target.value }), { scroll: false })}>
            <option value="">Mais recentes</option>
            <option value="biblia">Ordem da Bíblia</option>
          </select>
        </label>
      </div>
      {falhas.size > 0 && (
        <div className={css.recado}>
          <p>Alguns livros ainda não estão no aparelho, e a internet não respondeu. O que você guardou continua aqui.</p>
          <Botao variante="contorno" onClick={tentar}>
            Tentar de novo
          </Botao>
        </div>
      )}
      {!itens.length && (
        <div className={css.recado}>
          <p>Nenhuma marcação em {NOME_COR[cor as keyof typeof NOME_COR].toLowerCase()}.</p>
          <Botao variante="contorno" href={endereco({ lista, ordem })}>
            Ver todas
          </Botao>
        </div>
      )}
      <ul className={css.itens} style={pronto ? undefined : { visibility: 'hidden' }}>
        {itens.map((i) => (
          <Item key={i.ref} item={i} lista={lista} verso={versoDe(i)} falhou={falhas.has(i.onde.l)} aoEditar={setEditando} />
        ))}
      </ul>
      {/* `v` é o da anotação: em um bloco como Marcos 5:18-19, ela pode estar no segundo versículo. */}
      {editando && bloco && (
        <Anotacao l={editando.onde.l} c={editando.onde.c} verso={{ ...bloco, v: editando.onde.v }} quantos={1} atual={editando.nota ?? ''} aoFechar={() => setEditando(undefined)} />
      )}
    </>
  )
}

const COMO: Record<Lista, { titulo: string; texto: string }> = {
  marcacoes: { titulo: 'Suas marcações ficam aqui', texto: 'Na leitura, toque em um versículo e escolha uma cor.' },
  favoritos: { titulo: 'Seus favoritos ficam aqui', texto: 'Na leitura, toque em um versículo e depois em Favoritar.' },
  notas: { titulo: 'Suas anotações ficam aqui', texto: 'Na leitura, toque em um versículo e depois em Anotar.' },
}

function Vazio({ lista }: { lista: Lista }) {
  const posicao = useLiveQuery(() => ultimaPosicao().catch(() => undefined), [])
  return (
    <section className={css.vazio}>
      {/* Desenho de uma página, com um versículo tocado. */}
      <div className={css.pagina} data-lista={lista} aria-hidden="true">
        {[92, 64, 100, 78, 46, 88, 58].map((w, i) => (
          <i key={i} style={{ width: `${w}%` }} />
        ))}
      </div>
      <h2>{COMO[lista].titulo}</h2>
      <p>{COMO[lista].texto}</p>
      <Botao variante="ler" href={enderecoLeitura(posicao ? { l: posicao.livro, c: posicao.c, v: posicao.v } : { l: 'MRK' })}>
        Ler na Bíblia
      </Botao>
    </section>
  )
}
