'use client'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { acharPalavra, casasEntre } from '@/nucleo/caca'
import type { Achada, Grade, TemaDaGrade } from '@/nucleo/jogos'
import { lerTrecho, nomeTrecho } from '@/nucleo/trecho'
import { Botao } from '../Botao'
import { Barra } from '../jogo/Barra'
import { Campo } from '../jogo/Campo'
import { Retorno } from '../jogo/Retorno'
import { QUANTAS, type Partida } from './aba'
import { corDaFita, Fita } from './Fita'
import css from './Jogo.module.css'
import { Palavras } from './Palavras'
import { useFocoNoTitulo } from './useFocoNoTitulo'
import { useTraco } from './useTraco'

const LADO = 10
const LINHAS = Array.from({ length: LADO }, (_, i) => i)
const CONVITE = 'Arraste sobre a palavra, ou toque na primeira e na última letra.'
const lugar = (k: number) => `linha ${Math.floor(k / LADO) + 1}, coluna ${(k % LADO) + 1}`
const jeito = () => (document.documentElement.dataset.calmo === 'true' ? 'instant' : 'smooth')
const pontas = (w: Achada) => ({ de: w.casas[0], ate: w.casas[w.casas.length - 1] })

export function Jogo({
  tema,
  p,
  grade,
  aoAchar,
  aoPedirDica,
  aoDesistir,
  aoTrocar,
  aoSeguir,
  aoSair,
}: {
  tema: TemaDaGrade
  p: Partida
  /** Sem valor enquanto é montada. */
  grade?: Grade
  aoAchar: (palavra: string) => void
  aoPedirDica: (palavra: string) => void
  aoDesistir: () => void
  aoTrocar: () => void
  aoSeguir: () => void
  /** Sair depois do fim. No meio, a partida espera. */
  aoSair: () => void
}) {
  const titulo = useFocoNoTitulo()
  const pano = useRef<HTMLDivElement>(null)
  /** A frase na tela e, quando muda, a que o leitor de tela diz. */
  const [aviso, setAviso] = useState<{ texto: string; dito?: string }>()
  const [falhou, setFalhou] = useState<{ de: number; ate: number; vez: number }>()
  /** Muda a cada pedido, para o sinal da dica piscar de novo. */
  const [pedidos, setPedidos] = useState(0)
  const acabou = p.etapa !== 'jogo'
  const faltam = QUANTAS - p.achadas.length

  // A pessoa vê a última tira chegar antes de o retorno subir, e um toque duplo na grade não cai em cima dele.
  const [retorno, setRetorno] = useState(acabou)
  useEffect(() => {
    if (!acabou) return
    const t = setTimeout(() => setRetorno(true), 600)
    return () => clearTimeout(t)
  }, [acabou])
  // Com o celular deitado, o retorno não fica preso embaixo: a página desce até ele.
  useEffect(() => {
    if (retorno && matchMedia('(max-height: 480px)').matches) scrollTo({ top: document.documentElement.scrollHeight, behavior: jeito() })
  }, [retorno])

  const verGrade = (block: ScrollLogicalPosition) => pano.current?.scrollIntoView({ block, behavior: jeito() })
  const { ponta, foco, setFoco, traco, eventos } = useTraco(
    LADO,
    acabou || !grade,
    (de, ate) => {
      const w = acharPalavra(grade!, de, ate)
      if (w && !p.achadas.includes(w.texto)) {
        const texto = `Isso! ${w.texto} está em ${nomeTrecho(lerTrecho(w.ref)!)}.`
        setAviso({ texto, dito: `${texto} ${faltam > 2 ? `Faltam ${faltam - 1}.` : faltam > 1 ? 'Falta 1.' : ''}` })
        return aoAchar(w.texto)
      }
      setAviso({ texto: w ? `${w.texto} você já achou.` : 'Essa não está na lista. Tente outra.' })
      if (!w) setFalhou((x) => ({ de, ate, vez: (x?.vez ?? 0) + 1 }))
    },
    () => setAviso(undefined),
  )

  const palavras = grade?.palavras ?? []
  const comDica = palavras.filter((w) => p.dicas.includes(w.texto) && !p.achadas.includes(w.texto) && !acabou)
  /** De que palavras achadas esta letra faz parte, para o leitor de tela. */
  const deQuem = (k: number) => palavras.filter((w) => w.casas.includes(k) && (acabou || p.achadas.includes(w.texto))).map((w) => w.texto)
  const marcando = traco && casasEntre(LADO, traco.de, traco.ate)!.map((k) => grade?.letras[k]).join('')

  return (
    <Campo
      cor="acafrao"
      largura={1120}
      retorno={
        retorno && (
          <Retorno acertou={!faltam} seguir={{ nome: 'Ver resultado', aoTocar: aoSeguir }}>
            {faltam ? `${faltam === 1 ? 'Faltava 1 palavra. Ela aparece' : `Faltavam ${faltam} palavras. Elas aparecem`} na grade com a borda tracejada.` : `Você achou as ${QUANTAS} palavras.`}
          </Retorno>
        )
      }
    >
      <Barra titulo="Caça-palavras" aoSair={acabou ? aoSair : undefined}>
        {p.achadas.length} de {QUANTAS}
        <span className="so"> palavras achadas</span>
      </Barra>
      <div className={css.jogo}>
        <h1 ref={titulo} tabIndex={-1} className={css.titulo}>
          {tema.titulo}
        </h1>
        <p className={`${css.fala} ${marcando ? css.letras : ''}`}>{marcando || aviso?.texto || (acabou ? '' : CONVITE)}</p>
        <div ref={pano} className={css.pano} {...eventos}>
          <svg viewBox={`0 0 ${LADO} ${LADO}`} aria-hidden="true">
            {palavras.map((w, i) => p.achadas.includes(w.texto) && <Fita key={w.texto} lado={LADO} {...pontas(w)} cor={corDaFita(i)} />)}
            {acabou && palavras.map((w) => !p.achadas.includes(w.texto) && <Fita key={w.texto} lado={LADO} {...pontas(w)} tipo="mostrada" />)}
            {falhou && <Fita key={falhou.vez} lado={LADO} de={falhou.de} ate={falhou.ate} tipo="falhou" />}
            {traco && <Fita lado={LADO} {...traco} tipo="agora" />}
            {comDica.map((w) => (
              <g key={`${w.texto} ${w.texto === p.dicas.at(-1) ? pedidos : ''}`} transform={`translate(${(w.casas[0] % LADO) + 0.5} ${Math.floor(w.casas[0] / LADO) + 0.5})`}>
                <rect className={css.dica} x={-0.42} y={-0.42} width={0.84} height={0.84} />
              </g>
            ))}
          </svg>
          <div role="grid" aria-label="Letras. Ande com as setas e aperte Enter na primeira e na última letra da palavra.">
            {LINHAS.map((l) => (
              <div role="row" key={l}>
                {LINHAS.map((c) => {
                  const k = l * LADO + c
                  const letra = grade?.letras[k]
                  const quem = deQuem(k)
                  return (
                    <button
                      key={c}
                      type="button"
                      role="gridcell"
                      data-k={k}
                      tabIndex={k === foco ? 0 : -1}
                      aria-label={letra && letra + (quem.length ? `, de ${quem.join(' e ')}` : '') + (comDica.some((w) => w.casas[0] === k) ? ', dica' : '')}
                      aria-selected={k === ponta}
                    >
                      {letra && <span style={{ '--n': l + c } as CSSProperties}>{letra}</span>}
                    </button>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
        <section className={css.lista}>
          <h2 className="so">Palavras para achar</h2>
          <Palavras
            palavras={palavras}
            p={p}
            aoPedirDica={(w) => {
              aoPedirDica(w.texto)
              setPedidos((n) => n + 1)
              setFoco(w.casas[0])
              setAviso({ texto: `${w.texto} começa na letra marcada.`, dito: `${w.texto} começa na ${lugar(w.casas[0])}.` })
              verGrade('nearest')
            }}
          />
          {!acabou && (
            <>
              <p className={css.conta}>Cada palavra vale 3 pontos. Com a dica, vale 1.</p>
              <div className={css.acoes}>
                <Botao
                  variante="contorno"
                  disabled={!grade}
                  onClick={() => {
                    setAviso(undefined)
                    aoDesistir()
                    verGrade('start')
                  }}
                >
                  Mostrar o que falta
                </Botao>
                <Botao variante="contorno" onClick={aoTrocar}>
                  Trocar de tema
                </Botao>
              </div>
            </>
          )}
        </section>
      </div>
      <p className="so" role="status">
        {ponta === undefined ? (aviso?.dito ?? aviso?.texto) : `Começo na letra ${grade?.letras[ponta]}, ${lugar(ponta)}.`}
      </p>
    </Campo>
  )
}
