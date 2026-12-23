'use client'
import Link from 'next/link'
import { useEffect, useEffectEvent, useRef, useState, type CSSProperties, type Ref } from 'react'
import { TRADUCAO } from '@/dados/biblia'
import { guardarPartida, itensVistos, marcarVistos, mostrarGuardada } from '@/dados/jogo'
import { useAoAbrir, useNaAba } from '@/dados/naAba'
import { tocar as som } from '@/dados/som'
import { menosVistos } from '@/nucleo/acaso'
import { TRECHOS_DE_LIVROS } from '@/nucleo/jogos'
import { infoLivro, LIVROS } from '@/nucleo/livros'
import { completo, novoGrupo, saldoDosLivros, tocarLivro, type GrupoDeLivros } from '@/nucleo/ordem'
import { TEMPO } from '@/nucleo/quiz'
import { Icone } from '../Icone'
import { Barra } from '../jogo/Barra'
import { Campo } from '../jogo/Campo'
import { Fio } from '../jogo/Fio'
import { Peca, Pecas } from '../jogo/Pecas'
import { Resultado } from '../jogo/Resultado'
import { useEnderecoDoTrecho } from '../jogo/Retorno'
import { emMinutos, useRelogio } from '../jogo/useRelogio'
import { useAoDeixar } from '../quem/toques'
import { Tecido } from '../Tecido'
import { balancar, useUmToqueSo } from './gestos'
import css from './Livros.module.css'
import { useTitulo } from './useTitulo'

const TOTAL = TEMPO * 1000
const GRUPOS = 5
/** O tempo de ver a estante cheia, ou que o tempo acabou, antes de seguir. */
const PAUSA = 1000

const LETRAS = new Map(TRADUCAO.livros.map((l) => [l.id, Math.sqrt(l.letras)]))
const COR_DO_LIVRO = (id: string) => ['acafrao', 'pau', 'mate', 'urucum', 'anil', 'jenipapo'][LIVROS.findIndex((l) => l.id === id) % 6]
const CLARAS = ['acafrao', 'urucum']
const nome = (id: string) => infoLivro(id)!.nome
/** O número não se separa do nome quando a linha quebra. */
const nomeInteiro = (id: string) => nome(id).replace(/^(\d) /, '$1\u00a0')
const nomeDaParte = (id: string) => TRECHOS_DE_LIVROS.find((t) => t.id === id)!.nome
const plural = (n: number, um: string, muitos: string) => `${n} ${n === 1 ? um : muitos}`

interface Partida {
  modo: 'tempo' | 'livre'
  /** A ordem em que as partes da Bíblia entram. */
  fila: string[]
  grupos: GrupoDeLivros[]
  /** O que resta do relógio, em ms. */
  resta: number
  fim?: boolean
  guardou?: boolean
  em: number
}

const ehGrupo = (g: GrupoDeLivros) =>
  TRECHOS_DE_LIVROS.some((t) => t.id === g?.parte) &&
  Array.isArray(g.livros) &&
  g.livros.length > 1 &&
  g.livros.every((l) => infoLivro(l) && g.opcoes?.includes(l)) &&
  g.opcoes.length === g.livros.length &&
  Number.isInteger(g.postos) &&
  g.postos >= 0 &&
  g.postos <= g.livros.length

function confere(x: unknown): x is Partida | null {
  const p = x as Partida
  return Boolean(p) && ['tempo', 'livre'].includes(p.modo) && Array.isArray(p.fila) && p.fila.length === TRECHOS_DE_LIVROS.length && Array.isArray(p.grupos) && p.grupos.length > 0 && p.grupos.every(ehGrupo) && typeof p.resta === 'number' && typeof p.em === 'number'
}

type Mudar = (f: (p: Partida | null) => Partida | null) => void
function guardar(p: Partida, mudar: Mudar, deNovo = false) {
  const saldo = saldoDosLivros(p.grupos)
  // Quem deixou o relógio correr sem tocar em nada não jogou.
  if (saldo.total) void guardarPartida({ jogo: 'livros', modo: p.modo, ...saldo }, new Date(p.em), deNovo).then((ok) => ok === (p.guardou !== false) || mudar((a) => a && { ...a, guardou: ok }))
  else mostrarGuardada()
}

export function OrdemDosLivros() {
  const [p, mudar, esquecer] = useNaAba<Partida | null>('graoagrao.livros', () => null, confere)
  const h1 = useTitulo(p?.fim)
  useUmToqueSo()
  useAoDeixar(() => p?.fim && esquecer())
  useAoAbrir(p, (x) => x?.fim && guardar(x, mudar, true))
  const comecando = useRef(false)

  async function comecar(modo: Partida['modo']) {
    if (comecando.current) return
    comecando.current = true
    const fila = menosVistos(TRECHOS_DE_LIVROS, await itensVistos('livros')).map((t) => t.id)
    comecando.current = false
    som('comeca')
    mudar({ modo, fila, grupos: [novoGrupo(fila[0])], resta: TOTAL, em: Date.now() })
  }
  if (p?.fim) return <Fim p={p} outra={() => mudar(null)} />
  return p ? <Jogo p={p} mudar={mudar} h1={h1} /> : <Escolha pronta={p === null} comecar={comecar} h1={h1} />
}

function Escolha({ pronta, comecar, h1 }: { pronta: boolean; comecar: (modo: Partida['modo']) => void; h1: Ref<HTMLHeadingElement> }) {
  return (
    <Campo cor="algodao">
      <Barra titulo="Ordem dos livros" />
      {pronta && (
        <div className={css.escolha}>
          <div className={css.pano}>
            <Tecido pesos={TRADUCAO.livros.map((l) => LETRAS.get(l.id)!)} cores={(i) => `var(--${COR_DO_LIVRO(LIVROS[i].id)})`} altura={200} vao={1} tecer />
          </div>
          <h1 ref={h1} tabIndex={-1}>
            Ponha os livros na ordem da Bíblia
          </h1>
          <div className={css.modos}>
            <button type="button" className={`${css.modo} ${css.forte}`} onClick={() => comecar('tempo')}>
              <span>
                Contra o tempo
                <small>90 segundos. Complete quantos grupos der.</small>
              </span>
              <Icone nome="avanca" />
            </button>
            <button type="button" className={css.modo} onClick={() => comecar('livre')}>
              <span>
                Sem relógio
                <small>5 grupos de livros, com calma.</small>
              </span>
              <Icone nome="avanca" />
            </button>
          </div>
        </div>
      )}
    </Campo>
  )
}

function Jogo({ p, mudar, h1 }: { p: Partida; mudar: Mudar; h1: Ref<HTMLHeadingElement> }) {
  const { modo, grupos } = p
  const g = grupos.at(-1)!
  const vez = grupos.length
  const cheio = completo(g)
  const semTempo = modo === 'tempo' && p.resta <= 0
  const parado = cheio || semTempo
  const [engano, setEngano] = useState<string>()
  const opcoes = useRef<HTMLDivElement>(null)
  const anterior = g.livros[g.postos - 1]

  useRelogio(modo === 'tempo' && !parado, (ms) => mudar((a) => a && { ...a, resta: Math.max(0, a.resta - ms) }))
  useEffect(() => void marcarVistos('livros', [g.parte]), [g.parte, vez])

  const seguir = useEffectEvent(() => {
    if (!semTempo && (modo === 'tempo' || vez < GRUPOS)) {
      const novo = novoGrupo(p.fila[vez % p.fila.length])
      return mudar((a) => a && { ...a, grupos: [...a.grupos, novo] })
    }
    som('fim')
    mudar((a) => a && { ...a, fim: true })
    guardar(p, mudar)
  })
  useEffect(() => {
    if (!parado) return
    const t = setTimeout(seguir, PAUSA)
    return () => clearTimeout(t)
  }, [parado, vez])

  useEffect(() => {
    if (!engano) return
    const t = setTimeout(() => setEngano(undefined), 1600)
    return () => clearTimeout(t)
  }, [engano])

  function tocar(livro: string) {
    const botoes = [...opcoes.current!.querySelectorAll('button')]
    const meu = botoes.find((b) => b.dataset.livro === livro)
    if (parado || !meu) return
    if (livro !== g.livros[g.postos]) {
      som('quase')
      setEngano(livro)
      balancar(meu)
    } else {
      som(g.postos + 1 === g.livros.length ? 'junta' : 'toque')
      setEngano(undefined)
      // O botão vai sair: quem está nele com o teclado segue no próximo que ficou.
      if (document.activeElement === meu) (botoes[botoes.indexOf(meu) + 1] ?? botoes.find((b) => b !== meu))?.focus()
    }
    mudar((a) => a && { ...a, grupos: [...a.grupos.slice(0, -1), tocarLivro(a.grupos.at(-1)!, livro)] })
  }
  const tecla = useEffectEvent((e: KeyboardEvent) => {
    const livro = /^[1-6]$/.test(e.key) && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey ? g.opcoes[Number(e.key) - 1] : undefined
    if (livro) tocar(livro)
  })
  useEffect(() => {
    const ouvir = (e: KeyboardEvent) => tecla(e)
    addEventListener('keydown', ouvir)
    return () => removeEventListener('keydown', ouvir)
  }, [])

  const { certas } = saldoDosLivros(grupos)
  const media = g.livros.reduce((s, l) => s + LETRAS.get(l)!, 0) / g.livros.length
  const segundos = Math.ceil(p.resta / 1000)
  const pergunta = anterior ? `Qual vem depois de ${nome(anterior)}?` : 'Qual destes vem primeiro?'

  return (
    <Campo cor="algodao">
      {modo === 'tempo' ? (
        <>
          <Barra titulo={certas ? plural(certas, 'grupo', 'grupos') : 'Contra o tempo'}>
            <span role="timer" aria-label={`Restam ${segundos} segundos`}>
              {emMinutos(p.resta)}
            </span>
          </Barra>
          <div className={css.tempo} data-pouco={segundos <= 10} aria-hidden="true">
            <i style={{ transform: `scaleX(${p.resta / TOTAL})` }} />
          </div>
          <p className="so" role="status">
            {segundos <= 0 ? '' : segundos <= 10 ? 'Faltam 10 segundos' : segundos <= 30 ? 'Faltam 30 segundos' : ''}
          </p>
        </>
      ) : (
        <Barra passos={Array.from({ length: GRUPOS }, (_, i) => (!grupos[i] ? 'falta' : !completo(grupos[i]) ? 'agora' : grupos[i].engano ? 'errada' : 'certa'))}>{plural(saldoDosLivros(grupos).pontos, 'ponto', 'pontos')}</Barra>
      )}
      <div className={css.jogo} key={vez}>
        <div className={css.alto}>
          <h1 ref={h1} tabIndex={-1}>
            {nomeDaParte(g.parte)}
          </h1>
          <p role="status">
            {semTempo ? 'O tempo acabou.' : cheio ? 'Tudo na ordem.' : engano ? `Ainda não. ${pergunta}` : pergunta}
          </p>
          <div className={css.movel}>
            <ol className={css.estante} aria-label="Estante">
              {g.livros.map((l, i) => {
                const cor = COR_DO_LIVRO(l)
                return i < g.postos ? (
                  <li key={i} className={css.livro} style={{ '--w': LETRAS.get(l)! / media, '--k': `var(--${cor})`, '--t': CLARAS.includes(cor) ? 'var(--jenipapo)' : '#fff', '--h': [0, 14, 5, 20, 9, 16][i] } as CSSProperties}>
                    <span>{nome(l)}</span>
                  </li>
                ) : (
                  <li key={i} className={css.vaga} data-agora={i === g.postos && !semTempo}>
                    <span className="so">Lugar vazio </span>
                    <b>{i + 1}</b>
                  </li>
                )
              })}
            </ol>
            {cheio && <Fio />}
          </div>
        </div>
        <div ref={opcoes} className={css.opcoes}>
          <Pecas duas rotulo="Livros para pôr na estante">
            {g.opcoes.map((l, i) =>
              g.livros.indexOf(l) < g.postos ? (
                <span key={l} className={css.saiu} />
              ) : (
                <Peca key={l} data-livro={l} tecla={i + 1} disabled={semTempo} estado={engano === l ? 'errada' : 'livre'} className={css.opcao} onClick={() => tocar(l)}>
                  {nomeInteiro(l)}
                  <small aria-hidden="true">{engano === l ? 'Ainda não' : ''}</small>
                  <kbd aria-hidden="true">{i + 1}</kbd>
                </Peca>
              ),
            )}
          </Pecas>
        </div>
      </div>
    </Campo>
  )
}

function Fim({ p, outra }: { p: Partida; outra: () => void }) {
  const endereco = useEnderecoDoTrecho()
  const { pontos, certas } = saldoDosLivros(p.grupos)
  const resto = p.grupos.at(-1)!
  const postos = p.grupos.flatMap((g) => g.livros.slice(0, g.postos))
  return (
    <Campo cor="jenipapo">
      <Resultado
        titulo={certas ? `Você completou ${plural(certas, 'grupo', 'grupos')}` : 'O tempo acabou'}
        pesos={(postos.length ? postos : LIVROS.map((l) => l.id)).map((l) => LETRAS.get(l)!)}
        novo={{ nome: 'Jogar de novo', aoTocar: outra }}
        guardou={p.guardou}
      >
        <p>{pontos ? `Você ganhou ${pontos} pontos.` : 'A ordem dos livros vem aos poucos. Você também pode jogar sem relógio.'}</p>
        {!completo(resto) && (
          <section className={css.resto}>
            <h2>A ordem que faltou: {nomeDaParte(resto.parte)}</h2>
            <ol>
              {resto.livros.map((l) => (
                <li key={l}>
                  <Link href={endereco(`${l}.1.1`)}>{nome(l)}</Link>
                </li>
              ))}
            </ol>
          </section>
        )}
      </Resultado>
    </Campo>
  )
}
