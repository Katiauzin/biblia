'use client'
import Link from 'next/link'
import { useEffect, useRef, type CSSProperties } from 'react'
import { diaCorrido } from '@/nucleo/calendario'
import { MISSOES, PONTOS_DA_MISSAO, PONTOS_DAS_TRES } from '@/nucleo/missoes'
import { enderecoLeitura, formatar } from '@/nucleo/referencia'
import { Botao } from '../Botao'
import { Icone } from '../Icone'
import { esquecerTerminada } from '../quiz/aba'
import { Tecido } from '../Tecido'
import { useSecao } from '../useSecao'
import css from './ParaHoje.module.css'
import { useFeitas, useLinhas, type Linha } from './useLinhas'

const retalho = (k: string, x: string) => ({ '--k': `var(--${k})`, '--x': `var(--${x})` }) as CSSProperties
/** Cada um diferente do vizinho: os três feitos são um pano listrado. */
const RETALHOS: Record<Linha['id'], CSSProperties> = { ler: retalho('anil', 'acafrao'), licao: retalho('acafrao', 'pau'), jogar: retalho('urucum', 'mate'), rever: retalho('mate', 'algodao') }

/** O bloco do dia: ler, uma lição, um jogo. A primeira por fazer fica aberta, e as três juntas fazem um pano. Nenhuma cobra: amanhã há outras. */
export function ParaHoje({ hoje }: { hoje: Date | null }) {
  const feitas = useFeitas(hoje && diaCorrido(hoje))
  const linhas = useLinhas(hoje, feitas)
  const secao = useRef<HTMLElement>(null)
  const pronto = Boolean(feitas && linhas)
  // Quem vem de "Como ganhar pontos" chega direto aqui.
  useSecao('missoes', secao, pronto)
  // Quem chegou aqui já viu o resultado da última partida do quiz.
  useEffect(esquecerTerminada, [])
  if (!feitas || !linhas) return <div className={css.espera} />
  const todas = feitas.length === MISSOES.length
  const vez = todas ? undefined : linhas.find((l) => !l.feita)
  return (
    <section ref={secao} id="missoes" className={css.hoje} data-pronto={pronto} aria-labelledby="para-hoje">
      <h2 id="para-hoje">Para hoje</h2>
      <p className="sub">{todas ? `As três missões do dia valeram mais ${PONTOS_DAS_TRES} pontos.` : `As missões do dia. Cada uma vale ${PONTOS_DA_MISSAO} pontos.`}</p>
      <ul>
        {linhas.map((l, i) => (
          <li key={l.id} data-feita={Boolean(l.feita)} data-vez={l === vez} style={{ ...RETALHOS[l.id], '--i': i } as CSSProperties}>
            {l === vez ? <Aberta l={l} /> : <Fechada l={l} />}
          </li>
        ))}
      </ul>
      {todas && <Fim />}
    </section>
  )
}

const Fechada = ({ l }: { l: Linha }) => (
  <>
    <i aria-hidden="true" />
    <Link href={l.href} onClick={l.aoIr}>
      <span>
        <b>{l.nome}</b> <span className="sub">{l.onde}</span>
      </span>
      {l.feita ? (
        <span className={css.feita}>
          <Icone nome="certo" tamanho={18} traco={3.2} />
          {l.feita}
        </span>
      ) : (
        <Icone nome="avanca" tamanho={20} />
      )}
    </Link>
  </>
)

function Aberta({ l }: { l: Linha }) {
  const { titulo, frase, botao, cores, faixa, tambem } = l.aberta!
  return (
    <div className={css.aberta} style={cores}>
      <p>{l.nome}</p>
      <h3>{titulo}</h3>
      <p>{frase}</p>
      {faixa && <div className={css.faixa}>{faixa}</div>}
      <Botao variante="claro" cheio href={l.href} onClick={l.aoIr}>
        {botao}
      </Botao>
      {Boolean(tambem?.length) && (
        <div className={css.tambem}>
          <span aria-hidden="true">Também:</span>
          <ul aria-label="Outros livros em andamento">
            {tambem!.map((r) => (
              <li key={r.l}>
                <Link href={enderecoLeitura(r)}>{formatar({ l: r.l, c: r.c })}</Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

/** Os três retalhos em um pano só. */
const Fim = () => (
  <div className={css.fim}>
    <div className={css.costurado}>
      {MISSOES.map((m) => (
        <div key={m} style={RETALHOS[m]}>
          <Tecido pesos={[5, 2, 7, 2, 4]} cores={['var(--k)', 'var(--x)']} altura={64} tecer />
        </div>
      ))}
    </div>
    <h3>Por hoje está costurado.</h3>
    <p>
      Até amanhã. <Link href="/jogar">Quero mais</Link>
    </p>
  </div>
)
