'use client'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { tocar as som } from '@/dados/som'
import { LADO, QUANTAS, type Montada } from '@/nucleo/cruzada'
import { BotaoIcone } from '../Botao'
import { useFocoNoTitulo } from '../caca/useFocoNoTitulo'
import { Barra } from '../jogo/Barra'
import { Campo } from '../jogo/Campo'
import { Retorno } from '../jogo/Retorno'
import { Teclado, useTecladoDeVerdade } from '../palavra/Teclado'
import css from './Jogo.module.css'
import { certa, cheia, faltam, pistaDe, por, presa, revelar, type Partida } from './partida'
import { comMaiuscula, nomeDaPosta, Pistas } from './Pistas'

export const LARGURA = 1080
/** O tempo de a última palavra se costurar na tela antes de o retorno subir. */
const COSTURA = 900
const PRONTA = 'Esta palavra já está certa.'
const restam = (n: number) => (n === 1 ? 'Falta 1 palavra' : `Faltam ${n} palavras`)

export function Jogo({ p, m, mudar, aoSeguir }: { p: Partida; m: Montada; mudar: (p: Partida) => void; aoSeguir: () => void }) {
  const titulo = useFocoNoTitulo()
  const grade = useRef<HTMLDivElement>(null)
  const painel = useRef<HTMLDivElement>(null)
  const vazia = (n: number) => m.palavras[n].casas.find((k) => !p.letras[k]) ?? m.palavras[n].casas.find((k) => !presa(m, p, k)) ?? m.palavras[n].casas[0]
  /** A palavra e a casa em que a pessoa está. */
  const [aqui, setAqui] = useState(() => {
    const n = Math.max(0, m.palavras.findIndex((_, i) => !certa(m, p, i)))
    return { n, k: vazia(n) }
  })
  /** A frase na tela e a que o leitor de tela diz. */
  const [fala, setFala] = useState<{ texto: string; dito?: string; vez: number }>()
  const falar = (texto: string, dito?: string) => setFala((x) => ({ texto, dito, vez: (x?.vez ?? 0) + 1 }))
  const acabou = p.etapa !== 'jogo'
  const { palavra, casas } = m.palavras[aqui.n]
  const prontas = QUANTAS - faltam(m, p)

  const [retorno, setRetorno] = useState(acabou)
  useEffect(() => {
    if (!acabou) return
    const t = setTimeout(() => setRetorno(true), document.documentElement.dataset.calmo === 'true' ? 300 : COSTURA)
    return () => clearTimeout(t)
  }, [acabou])
  useEffect(() => {
    if (retorno) scrollTo({ top: matchMedia('(max-height: 480px)').matches ? document.documentElement.scrollHeight : 0, behavior: 'instant' })
  }, [retorno])

  // A pista com foco e a casa escolhida ficam acima do painel, que tem a altura da pista.
  useLayoutEffect(() => {
    const e = painel.current
    if (!e) return
    const medir = () => e.parentElement!.style.setProperty('--painel', `${getComputedStyle(e).bottom === '0px' ? e.offsetHeight + 12 : 20}px`)
    const olho = new ResizeObserver(medir)
    olho.observe(e)
    return () => olho.disconnect()
  }, [retorno])
  const mostrar = (k: number) => grade.current?.querySelector(`[data-k="${k}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'instant' })

  function ir(n: number, k = vazia(n), rolar = true) {
    setAqui({ n, k })
    if (rolar) mostrar(k)
  }
  function outra(passo: number) {
    for (let i = 1; i <= QUANTAS; i++) {
      const n = (aqui.n + passo * i + QUANTAS * i) % QUANTAS
      // Com tudo pronto, menos a escolhida, os botões ainda andam pelas pistas.
      if (!certa(m, p, n) || prontas >= QUANTAS - 1) {
        ir(n)
        return falar('', `${nomeDaPosta(m, n)}. ${pistaDe(m.palavras[n].palavra).pista}`)
      }
    }
  }
  function tocar(k: number) {
    if (acabou) return
    const { deitada, empe } = m.casas.get(k)!
    const atual = m.palavras[aqui.n].deitada
    // A mesma casa de novo troca a direção. Uma casa nova segue na direção em que a pessoa estava, se passar palavra por ali.
    const n = (k === aqui.k ? (atual ? empe : deitada) : atual ? deitada : empe) ?? deitada ?? empe!
    ir(n, k, false)
    if (n !== aqui.n || fala?.texto === PRONTA) falar('', `${nomeDaPosta(m, n)}. ${pistaDe(m.palavras[n].palavra).pista}`)
  }

  /** O que muda na tela depois de uma letra: palavra que ficou certa, grade cheia, para onde ir. */
  function andar(nova: Partida, n: number, seguinte: () => number, dito: string, foco = true) {
    if (nova === p) return
    mudar(nova)
    const novas = m.palavras.filter((_, i) => certa(m, nova, i) && !certa(m, p, i))
    const resta = faltam(m, nova)
    if (novas.length) som('junta')
    if (!resta) return falar('', `Isso! ${novas.map((w) => comMaiuscula(w.palavra)).join(' e ')}.`)
    const errou = cheia(m, nova) ? `Tudo preenchido. Falta acertar ${resta} ${resta === 1 ? 'palavra' : 'palavras'}.` : ''
    if (novas.length) falar(errou, `Isso! ${novas.map((w) => comMaiuscula(w.palavra)).join(' e ')}. ${errou || `${restam(resta)}.`}`)
    else falar(errou, errou || dito)
    if (!foco) return setAqui({ n, k: m.palavras[n].casas.find((k) => !nova.letras[k]) ?? aqui.k })
    if (!certa(m, nova, n)) return setAqui({ n, k: seguinte() })
    // A palavra travou: a próxima que falta já fica escolhida.
    for (let i = 1; i < QUANTAS; i++) {
      const outraN = (n + i) % QUANTAS
      if (certa(m, nova, outraN)) continue
      const k = m.palavras[outraN].casas.find((x) => !nova.letras[x]) ?? m.palavras[outraN].casas.find((x) => !presa(m, nova, x))!
      setAqui({ n: outraN, k })
      return mostrar(k)
    }
  }
  function letra(x: string) {
    if (acabou) return
    const i = casas.indexOf(aqui.k)
    const livre = (k: number) => !presa(m, p, k)
    // Quem está em cima de uma letra que já travou escreve na próxima livre.
    const k = livre(aqui.k) ? aqui.k : [...casas.slice(i), ...casas.slice(0, i)].find(livre)
    if (k === undefined) return falar(PRONTA)
    const j = casas.indexOf(k)
    const nova = por(m, p, k, x)
    const depois = () => casas.slice(j + 1).find((c) => !nova.letras[c]) ?? casas.slice(j + 1).find(livre) ?? casas.find((c) => !nova.letras[c]) ?? k
    if (nova === p) return setAqui({ n: aqui.n, k: depois() })
    andar(nova, aqui.n, depois, x)
  }
  function apagar() {
    if (acabou) return
    const i = casas.indexOf(aqui.k)
    const tem = (k: number) => p.letras[k] && !presa(m, p, k)
    const k = tem(aqui.k) ? aqui.k : casas.slice(0, i).findLast(tem)
    if (k === undefined) return
    mudar(por(m, p, k))
    setAqui({ n: aqui.n, k })
    falar('', `Apagada a letra ${p.letras[k]}.`)
  }
  function umaLetra() {
    const r = revelar(m, p, aqui.n, aqui.k)
    if (!r) return falar(PRONTA)
    const dito = `Entrou a letra ${r.p.letras[r.k]}. Esta palavra vale 2 pontos.`
    const segue = () => casas.find((c) => !r.p.letras[c]) ?? r.k
    andar(r.p, aqui.n, segue, dito)
  }
  function seta(dl: number, dc: number) {
    if (acabou) return
    const [l, c] = [Math.floor(aqui.k / LADO) + dl, (aqui.k % LADO) + dc]
    const k = l * LADO + c
    if (c < 0 || c >= LADO || !m.casas.has(k)) return
    const { deitada, empe } = m.casas.get(k)!
    ir((dc ? deitada : empe) ?? deitada ?? empe!, k)
  }
  /** Pelo campo da pista, a palavra entra do começo. O que já travou fica como está. */
  function escrever(n: number, texto: string, antes: string) {
    let nova = p
    m.palavras[n].casas.forEach((k, i) => {
      if (i < texto.length) nova = por(m, nova, k, texto[i])
      else if (i < antes.length) nova = por(m, nova, k)
    })
    const inteira = texto.length === m.palavras[n].casas.length
    andar(nova, n, () => aqui.k, inteira ? 'Ainda não bate com a pista.' : '', false)
  }
  useTecladoDeVerdade(!acabou || retorno, { letra, apagar, enter: () => (retorno ? aoSeguir() : outra(1)), seta })

  const vale = p.dicas.includes(palavra) ? 2 : 5
  return (
    <Campo
      cor="jenipapo"
      largura={LARGURA}
      retorno={
        retorno && (
          <Retorno acertou seguir={{ nome: 'Ver resultado', aoTocar: aoSeguir }}>
            Isso! As {QUANTAS} palavras estão no lugar.
          </Retorno>
        )
      }
    >
      <Barra>
        {prontas} de {QUANTAS}
        <span className="so"> palavras prontas</span>
      </Barra>
      <div className={css.jogo} style={{ '--linhas': m.linhas, '--colunas': m.colunas } as CSSProperties}>
        <h1 ref={titulo} tabIndex={-1}>
          Cruzadinha
        </h1>
        {/* Tudo o que está aqui, quem usa leitor de tela encontra nas pistas. */}
        <div ref={grade} className={css.grade} aria-hidden="true" data-letra onMouseDown={(e) => e.preventDefault()}>
          {m.palavras.map(
            (w, n) =>
              certa(m, p, n) && (
                <i key={n} className={css.tira} data-deitada={w.deitada} style={{ gridRow: `${Math.floor(w.casas[0] / LADO) + 1} / span ${w.deitada ? 1 : w.casas.length}`, gridColumn: `${(w.casas[0] % LADO) + 1} / span ${w.deitada ? w.casas.length : 1}` }} />
              ),
          )}
          {[...m.casas].map(([k, casa]) => {
            const feitas = [casa.deitada, casa.empe].map((n) => n !== undefined && certa(m, p, n))
            const [l, c] = [Math.floor(k / LADO), k % LADO]
            return (
              <button
                key={k}
                type="button"
                tabIndex={-1}
                data-k={k}
                data-feita={feitas.some(Boolean)}
                // Onde duas tiras se cruzam, uma passa por cima e a seguinte por baixo, como em uma trama.
                data-por-cima={feitas.every(Boolean) && (l + c) % 2 === 0 ? true : undefined}
                data-da-palavra={!acabou && casas.includes(k)}
                data-aqui={!acabou && k === aqui.k}
                data-revelada={p.reveladas.includes(k)}
                style={{ gridRow: l + 1, gridColumn: c + 1 }}
                onClick={() => tocar(k)}
              >
                {casa.numero && <small>{casa.numero}</small>}
                <span>{p.letras[k]}</span>
              </button>
            )
          })}
        </div>
        <div className={css.lista}>
          {!acabou && <p className={css.conta}>Cada palavra vale 5 pontos. Com uma letra de ajuda, vale 2.</p>}
          <Pistas m={m} p={p} escolhida={aqui.n} aoEscolher={(n, rolar) => ir(n, undefined, Boolean(rolar))} aoEscrever={escrever} />
        </div>
        {!retorno && (
          <div ref={painel} className={css.painel} data-parado={acabou}>
            {fala?.texto && <p className={css.fala}>{fala.texto}</p>}
            <div className={css.pista} data-letra>
              <BotaoIcone rotulo="Pista anterior" nome="volta" onClick={() => outra(-1)} />
              <p>
                <b>
                  {nomeDaPosta(m, aqui.n)}
                  {vale === 2 && ', vale 2 pontos'}
                </b>
                <span>{pistaDe(palavra).pista}</span>
              </p>
              <BotaoIcone rotulo="Próxima pista" nome="avanca" onClick={() => outra(1)} />
            </div>
            <Teclado
              aoTocar={letra}
              aoApagar={apagar}
              desligado={acabou}
              antes={
                <button type="button" className={css.ajuda} onClick={umaLetra} aria-label={`Uma letra. ${vale === 5 ? 'A palavra passa a valer 2 pontos.' : 'A palavra já vale 2 pontos.'}`}>
                  Uma letra
                </button>
              }
            />
          </div>
        )}
      </div>
      <p className="so" role="status">
        {fala && <span key={fala.vez}>{fala.dito ?? fala.texto}</span>}
      </p>
    </Campo>
  )
}
