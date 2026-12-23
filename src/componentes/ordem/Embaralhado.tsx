'use client'
import { useEffect, useRef, useState, type MouseEvent, type Ref } from 'react'
import itens from '../../../conteudo/jogos/embaralhados.json'
import { guardarPartida, itensVistos, marcarVistos } from '@/dados/jogo'
import { useAoAbrir, useNaAba } from '@/dados/naAba'
import { tocar as som } from '@/dados/som'
import { ordemCerta, pedacos, type Embaralhado } from '@/nucleo/jogos'
import { comecoCerto, ehOrdem, embaralharPedacos, escolherEmbaralhados, pontosDoEmbaralhado, type ComoMontou } from '@/nucleo/ordem'
import { pesosDasPalavras } from '@/nucleo/texto'
import { lerTrecho, nomeTrecho } from '@/nucleo/trecho'
import { Botao } from '../Botao'
import { Icone } from '../Icone'
import { Barra } from '../jogo/Barra'
import { Campo } from '../jogo/Campo'
import { Resultado } from '../jogo/Resultado'
import { Retorno } from '../jogo/Retorno'
import { Urdume } from '../jogo/Urdume'
import { useTextos } from '../jogo/useTextos'
import { useAoDeixar } from '../quem/toques'
import css from './Embaralhado.module.css'
import { useDesliza, useUmToqueSo } from './gestos'
import { Painel } from './Painel'
import { useTitulo } from './useTitulo'

const ITENS = itens as Embaralhado[]
const item = (id: string) => ITENS.find((e) => e.id === id)
const VERSICULOS = 5
/** Sem o urucum, que é a cor do campo. */
const CORES = ['var(--pau)', 'var(--claro)', 'var(--jenipapo)', 'var(--acafrao)']
const COMO: readonly ComoMontou[] = ['primeira', 'depois', 'viu']

interface Partida {
  ids: string[]
  /** Os pedaços do versículo da vez, na ordem em que aparecem embaixo. */
  ordem: number[]
  /** Os que já estão na linha do versículo. */
  postos: number[]
  /** Quantos, do começo, a última conferida confirmou. */
  firmes: number
  /** Acabou de conferir e ainda não era. */
  conferiu: boolean
  /** Já conferiu este versículo alguma vez: não é mais de primeira. */
  tentou: boolean
  /** Uma por versículo. Com uma a mais que `vez`, este já foi respondido. */
  respostas: ComoMontou[]
  vez: number
  fim?: boolean
  guardou?: boolean
  em: number
}

function confere(x: unknown): x is Partida | null {
  const p = x as Partida
  if (!p || !Array.isArray(p.ids) || p.ids.length !== VERSICULOS || !p.ids.every((id) => item(id))) return false
  const n = (item(p.ids[p.vez])?.cortes.length ?? -1) + 1
  return (
    n > 0 &&
    ehOrdem(p.ordem, n) &&
    Array.isArray(p.postos) &&
    new Set(p.postos).size === p.postos.length &&
    p.postos.every((i) => p.ordem.includes(i)) &&
    typeof p.firmes === 'number' &&
    typeof p.em === 'number' &&
    Array.isArray(p.respostas) &&
    p.respostas.every((r) => COMO.includes(r)) &&
    [p.vez, p.vez + 1].includes(p.respostas.length)
  )
}

const oVersiculo = (id: string) => ({ ordem: embaralharPedacos(item(id)!), postos: [], firmes: 0, conferiu: false, tentou: false })
/** Diz para a linha quanto os pedaços ocupam. Em tela baixa, os que já subiram saem de baixo: vale a altura do começo. */
function medirBanco(banco: HTMLElement | null) {
  if (!banco) return
  let largura = 0
  let alto = 0
  const olho = new ResizeObserver(() => {
    alto = Math.max(banco.offsetWidth === largura ? alto : 0, banco.offsetHeight)
    largura = banco.offsetWidth
    banco.parentElement!.style.setProperty('--banco', `${alto}px`)
  })
  olho.observe(banco)
  return () => olho.disconnect()
}
const saldo = ({ ids, respostas }: Partida) => ({
  pontos: respostas.reduce((s, r, i) => s + pontosDoEmbaralhado(item(ids[i])!.nivel, r), 0),
  certas: respostas.filter((r) => r !== 'viu').length,
  total: VERSICULOS,
})

type Mudar = (f: (p: Partida | null) => Partida | null) => void
const guardar = (p: Partida, mudar: Mudar, deNovo = false) =>
  void guardarPartida({ jogo: 'embaralhado', ...saldo(p) }, new Date(p.em), deNovo).then((ok) => ok === (p.guardou !== false) || mudar((a) => a && { ...a, guardou: ok }))

export function VersiculoEmbaralhado() {
  const [p, mudar, esquecer] = useNaAba<Partida | null>('graoagrao.embaralhado', () => null, confere)
  const h1 = useTitulo(p?.fim)
  useUmToqueSo()
  useAoDeixar(() => p?.respostas.length === VERSICULOS && esquecer())
  useAoAbrir(p, (x) => x?.respostas.length === VERSICULOS && guardar(x, mudar, true))

  useEffect(() => {
    if (p !== null) return
    let vivo = true
    void itensVistos('embaralhado').then((vistos) => {
      if (!vivo) return
      const ids = escolherEmbaralhados(ITENS, vistos).map((e) => e.id)
      mudar({ ids, ...oVersiculo(ids[0]), respostas: [], vez: 0, em: Date.now() })
    })
    return () => void (vivo = false)
  }, [p, mudar])

  const { textos, erro, tentar } = useTextos(p?.ids.map((id) => item(id)!.ref))
  if (p?.fim) return <Fim p={p} textos={textos} outra={() => mudar(null)} />
  if (p && textos) return <Jogo key={p.vez} p={p} texto={textos.get(item(p.ids[p.vez])!.ref)!} mudar={mudar} h1={h1} />
  return (
    <Campo cor="urucum">
      <Barra titulo="Versículo embaralhado" />
      <div className={css.espera}>
        <h1>{erro ? 'Falta baixar um livro' : 'Ponha o versículo na ordem'}</h1>
        {erro ? (
          <div role="alert">
            <p>Um dos versículos desta partida ainda não está no aparelho. Conecte à internet e tente de novo.</p>
            <Botao cheio variante="claro" onClick={tentar}>
              Tentar de novo
            </Botao>
          </div>
        ) : (
          <p role="status">Abrindo os versículos</p>
        )}
      </div>
    </Campo>
  )
}

function Jogo({ p, texto, mudar, h1 }: { p: Partida; texto: string; mudar: Mudar; h1: Ref<HTMLHeadingElement> }) {
  const { ids, vez, ordem, postos, firmes, tentou, respostas } = p
  const { id, ref, nivel, cortes, tambem } = item(ids[vez])!
  const certos = pedacos(texto, cortes)
  const como = respostas[vez] as ComoMontou | undefined
  const mesa = useRef<HTMLDivElement>(null)
  const marcar = useDesliza(mesa)
  const [disse, setDisse] = useState('')
  const troca = (parte: Partial<Partida>) => mudar((a) => a && { ...a, ...parte })
  const todos = postos.length === ordem.length

  useEffect(() => void marcarVistos('embaralhado', [id]), [id])

  /** Para onde vai o foco de quem usa o teclado: o botão que ele tocou sai do lugar. */
  const focar = useRef<string>(null)
  useEffect(() => {
    if (!focar.current) return
    document.querySelector<HTMLElement>(focar.current)?.focus()
    focar.current = null
  }, [postos])

  function por(n: number, e: MouseEvent) {
    som('toque')
    marcar()
    const novos = [...postos, n]
    const livres = ordem.filter((x) => !novos.includes(x))
    if (!e.detail) focar.current = livres.length ? `[data-livre="${livres.find((x) => ordem.indexOf(x) > ordem.indexOf(n)) ?? livres[0]}"]` : '[data-conferir]'
    troca({ postos: novos, conferiu: false })
    setDisse(`${certos[n]}, no lugar ${novos.length} de ${ordem.length}`)
  }
  function devolver(n: number, e: MouseEvent) {
    som('toque')
    marcar()
    if (!e.detail) focar.current = `[data-livre="${n}"]`
    troca({ postos: postos.filter((x) => x !== n), firmes: Math.min(firmes, postos.indexOf(n)), conferiu: false })
    setDisse(`${certos[n]} voltou`)
  }

  function responder(r: ComoMontou) {
    const novas = [...respostas, r]
    troca({ respostas: novas })
    scrollTo({ top: 0, behavior: 'instant' })
    // Guarda na última resposta, e não no botão seguinte: quem sai daqui para ler não perde a partida.
    if (novas.length === VERSICULOS) guardar({ ...p, respostas: novas }, mudar)
  }
  function conferir(e: MouseEvent) {
    const tentativa = postos.map((n) => certos[n])
    const certo = ordemCerta(tentativa, certos, tambem)
    som(certo ? 'certo' : 'quase')
    if (certo) return responder(tentou ? 'depois' : 'primeira')
    marcar()
    const bons = comecoCerto(tentativa, certos, tambem)
    if (!e.detail) focar.current = `[data-livre="${ordem.find((x) => !postos.slice(0, bons).includes(x))}"]`
    troca({ postos: postos.slice(0, bons), firmes: bons, conferiu: true, tentou: true })
  }
  function seguir() {
    if (vez + 1 === VERSICULOS) {
      som('fim')
      return troca({ fim: true })
    }
    troca({ vez: vez + 1, ...oVersiculo(ids[vez + 1]) })
  }

  const { pontos } = saldo(p)
  const outraOrdem = como && como !== 'viu' && postos.some((n, i) => certos[n] !== certos[i])
  return (
    <Campo
      cor="urucum"
      retorno={
        como ? (
          <Retorno referencia={ref} acertou={como !== 'viu'} seguir={{ nome: vez + 1 < VERSICULOS ? 'Próximo' : 'Ver resultado', aoTocar: seguir }}>
            {como === 'viu'
              ? 'Este é o versículo.'
              : `${como === 'primeira' ? 'Isso! Você montou de primeira.' : 'Isso! Agora está na ordem.'} ${outraOrdem ? 'A sua ordem também vale. Na Bíblia, está assim.' : ''} Você ganhou ${pontosDoEmbaralhado(nivel, como)}\u00a0pontos.`}
          </Retorno>
        ) : (
          <Painel
            acoes={
              <>
                {tentou && (
                  <Botao variante="contorno" onClick={() => responder('viu')}>
                    Ver o versículo
                  </Botao>
                )}
                <Botao data-conferir disabled={!todos} onClick={conferir}>
                  Conferir
                </Botao>
              </>
            }
          >
            {p.conferiu
              ? firmes
                ? `Ainda não. ${firmes === 1 ? 'O primeiro pedaço já está certo' : `Os ${firmes} primeiros já estão certos`}. Continue daí.`
                : 'Ainda não. Tente outro começo.'
              : todos
                ? 'Para tirar um pedaço da linha, toque nele.'
                : 'Toque nos pedaços, em ordem.'}
          </Painel>
        )
      }
    >
      <Barra passos={ids.map((_, i) => (respostas[i] ? (respostas[i] === 'viu' ? 'errada' : 'certa') : i === vez ? 'agora' : 'falta'))}>
        {pontos} {pontos === 1 ? 'ponto' : 'pontos'}
      </Barra>
      <h1 ref={h1} tabIndex={-1} className={como ? 'so' : css.titulo}>
        Ponha o versículo na ordem
      </h1>
      <p className="so" role="status">
        {disse}
      </p>
      {como ? (
        <blockquote className={css.versiculo}>{texto}</blockquote>
      ) : (
        <div ref={mesa} className={css.mesa}>
          <ol className={css.linha} aria-label="Linha do versículo">
            {postos.map((n, i) => (
              <li key={n} data-d={n}>
                <button type="button" className={css.pedaco} data-firme={i < firmes} aria-label={`Tirar: ${certos[n]}`} onClick={(e) => devolver(n, e)}>
                  {i < firmes && <Icone nome="certo" tamanho={16} traco={3.4} />}
                  {certos[n]}
                </button>
              </li>
            ))}
          </ol>
          <div ref={medirBanco} role="group" aria-label="Pedaços do versículo" className={css.banco}>
            {ordem.map((n) =>
              postos.includes(n) ? (
                <span key={n} className={`${css.pedaco} ${css.saiu}`} aria-hidden="true">
                  {certos[n]}
                </span>
              ) : (
                <button key={n} type="button" data-d={n} data-livre={n} className={css.pedaco} onClick={(e) => por(n, e)}>
                  {certos[n]}
                </button>
              ),
            )}
          </div>
        </div>
      )}
      {/* O que sobra da tela é o tear: os fios esperam, e viram pano com o versículo pronto. */}
      <div className={css.tecido}>
        <Urdume pesos={pesosDasPalavras(texto)} pronto={Boolean(como)} cores={CORES} />
      </div>
    </Campo>
  )
}

function Fim({ p, textos, outra }: { p: Partida; textos?: ReadonlyMap<string, string>; outra: () => void }) {
  const { pontos, certas } = saldo(p)
  const refs = p.ids.map((id) => item(id)!.ref)
  const nome = (ref: string) => nomeTrecho(lerTrecho(ref)!)
  return (
    <Campo cor="jenipapo">
      <Resultado
        titulo={certas ? `Você montou ${certas} de ${VERSICULOS}` : 'Você leu 5 versículos'}
        pesos={refs.flatMap((r) => pesosDasPalavras(textos?.get(r) ?? nome(r)))}
        reler={refs.flatMap((ref, i) => (p.respostas[i] === 'primeira' ? [] : [{ texto: textos?.get(ref) ?? nome(ref), ref }]))}
        novo={{ nome: 'Jogar de novo', aoTocar: outra }}
        guardou={p.guardou}
      >
        <p>{pontos ? `Você ganhou ${pontos} pontos.` : 'Boa hora para reler os versículos.'}</p>
      </Resultado>
    </Campo>
  )
}
