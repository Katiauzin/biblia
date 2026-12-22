'use client'
import Link from 'next/link'
import { Fragment, memo, useEffect, useMemo, useRef } from 'react'
import { TOTAL_LIVROS, TRADUCAO } from '@/dados/biblia'
import { devePerguntar, guardarEPreparar, prepararBusca, usePreparo, type Resposta } from '@/dados/busca'
import { useSemInternet } from '@/dados/semInternet'
import { cabeEm, destacar, termosDe, type Achado, type Onde } from '@/nucleo/busca'
import { infoLivro, LIVROS, NOME_TESTAMENTO, type Testamento } from '@/nucleo/livros'
import { enderecoLeitura, formatar } from '@/nucleo/referencia'
import { Botao } from '../Botao'
import { Icone } from '../Icone'
import { Tecido } from '../Tecido'
import { comCores, tinta } from './cores'
import css from './Achados.module.css'

const numero = (x: number) => x.toLocaleString('pt-BR')
const versiculos = (x: number) => `${numero(x)} ${x === 1 ? 'versículo' : 'versículos'}`
const semAspas = (s: string) => s.replace(/["“”„«»]/g, '').trim()
const MEGAS = Math.ceil(TRADUCAO.livros.reduce((s, l) => s + l.bytes, 0) / 1e6)
const nomeDe = (onde: Onde) => NOME_TESTAMENTO[onde as Testamento] ?? infoLivro(onde)?.nome ?? 'Toda a Bíblia'

const Achado = memo(function Achado({ achado, termos }: { achado: Achado; termos: readonly string[] }) {
  return (
    <li>
      {/* Sem busca antecipada: seriam 30 de uma vez. */}
      <Link href={enderecoLeitura(achado)} prefetch={false} className={css.achado}>
        <span className={css.ref}>{formatar(achado)}</span>
        <span className={css.texto}>{destacar(achado.texto, termos).map((p, i) => (p.marca ? <mark key={i}>{p.t}</mark> : p.t))}</span>
      </Link>
    </li>
  )
})

/** Os versículos que têm as palavras da busca, com filtro e contagem. */
export function Achados({
  resposta,
  pronta,
  onde,
  aoMostrarMais,
  aoMudarOnde,
  aoMudarTexto,
}: {
  resposta: Resposta | null
  /** Falso enquanto a resposta na tela ainda é a da busca anterior. */
  pronta: boolean
  onde: Onde
  aoMostrarMais: () => void
  aoMudarOnde: (o: Onde) => void
  aoMudarTexto: (t: string) => void
}) {
  const preparo = usePreparo()
  const r = resposta?.livros && !preparo.falhou ? resposta : null
  const emTudo = r ? Object.values(r.porLivro).reduce((a, b) => a + b, 0) : 0
  const fora = r ? TOTAL_LIVROS - r.livros : 0

  const { estado, livros: guardados } = useSemInternet()
  const guardando = estado === 'baixando' && !preparo.carregando
  const perguntar = !guardando && devePerguntar()
  // Os livros acabaram de chegar ao aparelho: entram nesta busca.
  useEffect(() => {
    if (estado === 'pronto') prepararBusca()
  }, [estado])

  return (
    <div className={comCores} aria-busy={!pronta}>
      {emTudo > 0 && <Faixa resposta={r!} />}
      <div className={r ? css.barra : undefined}>
        {/* Fica sempre na página, para o leitor de tela anunciar cada total. */}
        <p role="status" className={css.total}>
          {r && (r.total ? versiculos(r.total) : `Nenhum versículo${r.onde ? ` em ${nomeDe(r.onde)}` : ''} com “${semAspas(r.texto)}”`)}
        </p>
        {r && (emTudo > 0 || onde) && <Filtro porLivro={r.porLivro} onde={onde} aoMudar={aoMudarOnde} />}
        {r && <Iguais resposta={r} />}
      </div>
      {fora > 0 && (
        <div className={css.fora}>
          <p>
            {fora === 1 ? '1 livro ficou de fora porque ainda não está neste aparelho.' : `${fora} livros ficaram de fora porque ainda não estão neste aparelho.`}
            {perguntar && ` Guardar a Bíblia inteira usa até ${MEGAS} MB.`}
          </p>
          {perguntar ? (
            <Botao variante="contorno" onClick={guardarEPreparar}>
              Guardar agora
            </Botao>
          ) : (
            <Botao variante="contorno" disabled={guardando || preparo.carregando} onClick={prepararBusca}>
              {guardando ? `Guardando: ${guardados} de ${TOTAL_LIVROS}` : preparo.carregando ? 'Tentando' : 'Tentar de novo'}
            </Botao>
          )}
        </div>
      )}
      {r?.total ? (
        <Lista resposta={r} aoMostrarMais={aoMostrarMais} />
      ) : r ? (
        <Vazio busca={r.texto} emTudo={emTudo} aoMudarOnde={aoMudarOnde} aoMudarTexto={aoMudarTexto} />
      ) : preparo.falhou ? (
        <Falha titulo="A busca não abriu" texto="Tente de novo. Se continuar assim, feche o app e abra outra vez." />
      ) : resposta && guardando ? (
        <Preparando titulo="Guardando a Bíblia no aparelho" livros={guardados} />
      ) : resposta && perguntar ? (
        <Falha
          titulo="A Bíblia ainda não está neste aparelho"
          texto={`Seu aparelho está economizando dados. Quer guardar a Bíblia inteira para buscar nela? São até ${MEGAS} MB.`}
          botao="Guardar agora"
          aoTocar={guardarEPreparar}
        />
      ) : resposta && !preparo.carregando ? (
        <Falha titulo="A Bíblia ainda não está neste aparelho" texto="Conecte-se à internet para buscar pela primeira vez." />
      ) : (
        <Preparando titulo="Preparando a busca na Bíblia inteira" livros={preparo.livros} />
      )}
    </div>
  )
}

/** Quantos têm mesmo a palavra: "fé" também acha "ferir", e o total sozinho enganaria. */
function Iguais({ resposta: { texto, total, exatos } }: { resposta: Resposta }) {
  if (!exatos || exatos === total) return null
  const palavra = semAspas(texto)
  return (
    <p className={`sub ${css.iguais}`}>
      {numero(exatos)} com {/\s/.test(palavra) ? 'as palavras iguais' : `a palavra “${palavra}”`}. {total - exatos === 1 ? 'O outro tem' : 'Os outros têm'} palavras que começam assim.
    </p>
  )
}

/** Uma listra por livro, com a largura do que foi achado nele. */
function Faixa({ resposta: { porLivro, onde } }: { resposta: Resposta }) {
  const livros = LIVROS.filter((l) => porLivro[l.id])
  return (
    <div className={css.faixa}>
      <Tecido pesos={livros.map((l) => porLivro[l.id])} cores={(i) => (cabeEm(livros[i].id, onde) ? tinta(livros[i].grupo) : 'var(--apagado)')} altura={24} vao={livros.length > 40 ? 1 : 2} />
    </div>
  )
}

function Filtro({ porLivro, onde, aoMudar }: { porLivro: Record<string, number>; onde: Onde; aoMudar: (o: Onde) => void }) {
  const quantos = (o: Onde) => numero(LIVROS.reduce((s, l) => s + (cabeEm(l.id, o) ? (porLivro[l.id] ?? 0) : 0), 0))
  return (
    <div className={css.filtro}>
      <select aria-label="Onde buscar" value={onde} onChange={(e) => aoMudar(e.target.value)}>
        {['', 'AT', 'NT'].map((o) => (
          <option key={o} value={o}>
            {nomeDe(o)} ({quantos(o)})
          </option>
        ))}
        <optgroup label="Um livro">
          {LIVROS.filter((l) => porLivro[l.id] || l.id === onde).map((l) => (
            <option key={l.id} value={l.id}>
              {l.nome} ({quantos(l.id)})
            </option>
          ))}
        </optgroup>
      </select>
      {/* A lista do aparelho mostra as contagens. Aqui basta o nome, porque o total está ao lado. */}
      <span aria-hidden="true">{nomeDe(onde)}</span>
      <Icone nome="desce" tamanho={18} />
    </div>
  )
}

function Lista({ resposta, aoMostrarMais }: { resposta: Resposta; aoMostrarMais: () => void }) {
  const { itens, total, exatos, texto } = resposta
  const termos = useMemo(() => termosDe(texto), [texto])

  // Depois de "Mostrar mais", o foco vai para o primeiro versículo novo.
  const lista = useRef<HTMLOListElement>(null)
  const primeiroNovo = useRef<number | null>(null)
  useEffect(() => {
    if (primeiroNovo.current === null || itens.length <= primeiroNovo.current) return
    lista.current!.querySelectorAll('a')[primeiroNovo.current].focus({ preventScroll: true })
    primeiroNovo.current = null
  }, [itens.length])

  return (
    <>
      <ol ref={lista} className={css.lista} aria-label="Versículos achados">
        {itens.map((a, i) => (
          <Fragment key={`${a.l}.${a.c}.${a.v}`}>
            {i > 0 && i === exatos && <li className={css.divisa}>Outras palavras que começam assim</li>}
            <Achado achado={a} termos={termos} />
          </Fragment>
        ))}
      </ol>
      {itens.length < total && (
        <div className={css.mais}>
          <p className="sub">
            {numero(itens.length)} de {versiculos(total)}
          </p>
          <Botao
            variante="suave"
            cheio
            onClick={() => {
              primeiroNovo.current = itens.length
              aoMostrarMais()
            }}
          >
            Mostrar mais
          </Botao>
        </div>
      )}
    </>
  )
}

/** Só aparece se demorar: em geral os livros já estão no aparelho. */
function Preparando({ titulo, livros }: { titulo: string; livros: number }) {
  return (
    <div className={`${css.preparando} ${comCores}`}>
      <p>{titulo}</p>
      <div role="progressbar" aria-label={titulo} aria-valuenow={livros} aria-valuemin={0} aria-valuemax={TOTAL_LIVROS}>
        <Tecido pesos={LIVROS.map(() => 1)} cores={(i) => (i < livros ? tinta(LIVROS[i].grupo) : 'var(--apagado)')} altura={24} vao={1} />
      </div>
      <p className="sub">
        {livros} de {TOTAL_LIVROS} livros
      </p>
    </div>
  )
}

function Falha({ titulo, texto, botao = 'Tentar de novo', aoTocar = prepararBusca }: { titulo: string; texto: string; botao?: string; aoTocar?: () => void }) {
  return (
    <div className={css.recado} role="alert">
      <h2>{titulo}</h2>
      <p>{texto}</p>
      <Botao onClick={aoTocar}>{botao}</Botao>
    </div>
  )
}

function Vazio({ busca, emTudo, aoMudarOnde, aoMudarTexto }: { busca: string; emTudo: number; aoMudarOnde: (o: Onde) => void; aoMudarTexto: (t: string) => void }) {
  if (emTudo)
    return (
      <div className={css.recado}>
        <p>No resto da Bíblia há {versiculos(emTudo)}.</p>
        <Botao onClick={() => aoMudarOnde('')}>Buscar em toda a Bíblia</Botao>
      </div>
    )
  const palavras = [...new Set(busca.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2))]
  const separar = palavras.length > 1 && busca !== semAspas(busca)
  return (
    <div className={css.recado}>
      <p>Tente uma palavra só ou apenas o começo dela.</p>
      {separar ? (
        <Botao variante="suave" onClick={() => aoMudarTexto(semAspas(busca))}>
          Buscar sem as aspas
        </Botao>
      ) : (
        palavras.length > 1 &&
        palavras.slice(0, 3).map((w) => (
          <Botao key={w} variante="suave" onClick={() => aoMudarTexto(w)}>
            Buscar só “{w}”
          </Botao>
        ))
      )}
    </div>
  )
}
