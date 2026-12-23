'use client'
import { useLiveQuery } from 'dexie-react-hooks'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useCallback, useMemo, useReducer, useState } from 'react'
import { TRADUCAO } from '@/dados/biblia'
import { CORES, naOrdem, NOME_COR, reabrir, ultimaPosicao, type Cor } from '@/dados/banco'
import { enderecoLeitura } from '@/nucleo/referencia'
import { acharVerso } from '@/nucleo/texto'
import { codigoTrecho, type Trecho } from '@/nucleo/trecho'
import { Botao } from '../Botao'
import { useUmToqueSo } from '../ordem/gestos'
import { Tecido } from '../Tecido'
import { Caderno } from './Caderno'
import { DeCor } from './DeCor'
import { endereco, VER, type Recorte } from './endereco'
import { Escrever, type Alvo } from './Escrever'
import css from './Guardados.module.css'
import { Item } from './Item'
import { Faltam, Ordem } from './Partes'
import { capituloAberto, LISTAS, useGuardados, useLivros, type Guardado, type Guardados as Dados, type Lista } from './useGuardados'

const NOME: Record<Lista, string> = { marcacoes: 'Marcações', favoritos: 'Favoritos', notas: 'Anotações', decor: 'De cor' }

export function Guardados() {
  const q = useSearchParams()
  const [vez, tentar] = useReducer((n: number) => n + 1, 0)
  const lidos = useGuardados(vez)
  const dados = lidos === 'erro' ? undefined : lidos
  const lista = LISTAS.find((l) => VER[l] === q.get('ver')) ?? 'marcacoes'
  const cor = lista === 'marcacoes' ? CORES.find((c) => c === q.get('cor')) : undefined
  const ordem = q.get('ordem') === 'biblia' ? 'biblia' : undefined
  const [alvo, setAlvo] = useState<Alvo>()
  const [nova, setNova] = useState<string>()
  // Depois de apagar, a lista sobe: o segundo toque cairia no Apagar do item seguinte.
  useUmToqueSo(500)

  const editar = useCallback((trecho: Trecho) => setAlvo({ trecho }), [])
  const comecar = async () => {
    const p = await ultimaPosicao().catch(() => undefined)
    setNova(undefined)
    setAlvo({ inicial: p && { l: p.livro, c: p.c } })
  }
  const escolher = (trecho: Trecho) => {
    setAlvo((a) => a && { ...a, trecho })
    // A busca sai do endereço, e do campo, para não esconder a anotação que está nascendo.
    history.replaceState(null, '', endereco({ lista, ordem }))
  }
  const fechar = () => {
    if (alvo?.trecho && 'inicial' in alvo) setNova(codigoTrecho(alvo.trecho))
    setAlvo(undefined)
    // O botão que abriu a folha pode ter saído da tela, junto com a anotação apagada ou com o convite da lista vazia.
    requestAnimationFrame(() => document.activeElement === document.body && document.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true }))
  }

  return (
    <div className={css.guardados}>
      <Cabecalho dados={dados} lista={lista} ordem={ordem} />
      <div className={css.corpo} aria-busy={!lidos}>
        {lidos === 'erro' && (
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
        )}
        {dados &&
          (!dados[lista].length ? (
            <Vazio lista={lista} aoNova={comecar} />
          ) : lista === 'notas' ? (
            <Caderno notas={dados.notas} ordem={ordem} nova={nova} aoMostrar={() => setNova(undefined)} aoNova={comecar} aoEditar={editar} />
          ) : lista === 'decor' ? (
            <DeCor todos={dados.decor} ordem={ordem} />
          ) : (
            <Itens key={lista} todos={dados[lista]} recorte={{ lista, cor, ordem }} aoEditar={editar} />
          ))}
      </div>
      {alvo && <Escrever alvo={alvo} notas={dados?.notas ?? []} aoEscolher={escolher} aoFechar={fechar} />}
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
  const comAlgo = new Set(dados && [...dados.marcacoes, ...dados.favoritos, ...dados.decor].map((i) => i.onde.l).concat(dados.notas.map((n) => n.trecho.l)))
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

/** As marcações ou os favoritos. */
function Itens({ todos, recorte, aoEditar }: { todos: Guardado[]; recorte: Recorte & { lista: 'marcacoes' | 'favoritos'; cor?: Cor }; aoEditar: (t: Trecho) => void }) {
  const { lista, cor, ordem } = recorte
  const itens = useMemo(() => {
    const l = cor ? todos.filter((i) => i.cor === cor) : todos
    return ordem ? [...l].sort(naOrdem) : l
  }, [todos, cor, ordem])
  const { pronto, falhas, tentar } = useLivros(itens.map((i) => i.onde.l))
  const versoDe = ({ onde }: Guardado) => {
    const cap = capituloAberto(onde.l, onde.c)
    return cap && acharVerso(cap, onde.v)
  }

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
        <Ordem {...recorte} />
      </div>
      {falhas.size > 0 && <Faltam aoTentar={tentar} />}
      {!itens.length && cor && (
        <div className={css.recado}>
          <p>Nenhuma marcação em {NOME_COR[cor].toLowerCase()}.</p>
          <Botao variante="contorno" href={endereco({ lista, ordem })}>
            Ver todas
          </Botao>
        </div>
      )}
      <ul className={css.itens} style={pronto ? undefined : { visibility: 'hidden' }}>
        {itens.map((i) => (
          <Item key={i.ref} item={i} lista={lista} verso={versoDe(i)} falhou={falhas.has(i.onde.l)} aoEditar={aoEditar} />
        ))}
      </ul>
    </>
  )
}

const COMO: Record<Lista, { titulo: string; texto: string }> = {
  marcacoes: { titulo: 'Suas marcações ficam aqui', texto: 'Na leitura, toque em um versículo e escolha uma cor.' },
  favoritos: { titulo: 'Seus favoritos ficam aqui', texto: 'Na leitura, toque em um versículo e depois em Favoritar.' },
  notas: { titulo: 'Suas anotações ficam aqui', texto: 'Escolha um trecho e escreva o que quiser lembrar. Durante a leitura, toque em um versículo, ou em vários, e depois em Anotar.' },
  decor: { titulo: 'Os versículos que você guarda de cor ficam aqui', texto: 'Escolha um e treine em quatro passos curtos. Durante a leitura, toque em um versículo e depois em Guardar de cor.' },
}

function Vazio({ lista, aoNova }: { lista: Lista; aoNova: () => void }) {
  const posicao = useLiveQuery(() => ultimaPosicao().catch(() => undefined), [])
  const nota = lista === 'notas'
  const decor = lista === 'decor'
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
      <div className={css.convite}>
        {nota && (
          <Botao icone="mais" onClick={aoNova}>
            Nova anotação
          </Botao>
        )}
        {decor && <Botao href="/de-cor">Escolher um versículo</Botao>}
        <Botao variante={nota || decor ? 'contorno' : 'ler'} href={enderecoLeitura(posicao ? { l: posicao.livro, c: posicao.c, v: posicao.v } : { l: 'MRK' })}>
          Ler na Bíblia
        </Botao>
      </div>
    </section>
  )
}
