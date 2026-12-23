'use client'
import { Fragment, useEffect, useState } from 'react'
import { useAjustes } from '@/dados/ajustes'
import { carregarCapitulo } from '@/dados/biblia'
import { copiar } from '@/dados/compartilhar'
import { trocarVersao } from '@/dados/semInternet'
import { citar } from '@/nucleo/citacao'
import { numeroDe, textoDe } from '@/nucleo/texto'
import type { Versiculo } from '@/nucleo/tipos'
import { nomeTrecho, versosDoTrecho, type Trecho } from '@/nucleo/trecho'
import { infoVersao, VERSOES, type IdVersao } from '@/nucleo/versoes'
import { avisar } from '../Avisos'
import { Botao } from '../Botao'
import { Folha } from '../Folha'
import { Etiqueta } from './Etiqueta'
import css from './Versoes.module.css'

/** O mesmo trecho em todas as versões. A que a pessoa lê vem primeiro. */
export function Comparar({ trecho, aoFechar, aoTrocar, className }: { trecho: Trecho; aoFechar: () => void; aoTrocar: () => void; className?: string }) {
  const { versao: atual } = useAjustes()
  // A ordem fica a da abertura: trocar não embaralha o que a pessoa está comparando.
  const [ordem] = useState(() => [...VERSOES].sort((a, b) => Number(b.id === atual) - Number(a.id === atual)).map((v) => v.id))
  return (
    <Folha titulo={nomeTrecho(trecho)} aoFechar={aoFechar} className={className}>
      <ul className={css.comparadas}>
        {ordem.map((id) => (
          <Uma key={id} versao={id} trecho={trecho} emUso={id === atual} aoTrocar={aoTrocar} />
        ))}
      </ul>
    </Folha>
  )
}

function Uma({ versao, trecho, emUso, aoTrocar }: { versao: IdVersao; trecho: Trecho; emUso: boolean; aoTrocar: () => void }) {
  const { nome, curto } = infoVersao(versao)
  const [versos, setVersos] = useState<Versiculo[] | 'erro'>()
  const [vez, setVez] = useState(0)
  // O aviso da base da tela ficaria atrás da folha: quem responde é o próprio botão.
  const [copiou, setCopiou] = useState<boolean>()
  useEffect(() => {
    if (copiou === undefined) return
    const t = setTimeout(() => setCopiou(undefined), 2500)
    return () => clearTimeout(t)
  }, [copiou])
  useEffect(() => {
    let vivo = true
    carregarCapitulo(trecho.l, trecho.c, versao).then(
      (cap) => vivo && setVersos(versosDoTrecho(cap, trecho)),
      () => vivo && setVersos('erro'),
    )
    const voltou = () => setVez((n) => n + 1)
    addEventListener('online', voltou)
    return () => {
      vivo = false
      removeEventListener('online', voltou)
    }
  }, [trecho, versao, vez])

  return (
    <li aria-busy={!versos}>
      <h3>
        <Etiqueta versao={versao} />
        {nome}
      </h3>
      {!versos ? (
        <p className="sub">Abrindo</p>
      ) : versos === 'erro' ? (
        <>
          <p>Este livro ainda não está no aparelho nesta versão, e a internet não respondeu.</p>
          <Botao variante="contorno" onClick={() => setVez((n) => n + 1)}>
            Tentar de novo
          </Botao>
        </>
      ) : (
        <>
          <Trechinho versos={versos} />
          <div className={css.acoes}>
            {versos.some(textoDe) && (
              <Botao
                variante="suave"
                icone={copiou ? 'certo' : 'copia'}
                onClick={async () => setCopiou(await copiar(citar(trecho.l, trecho.c, versos, nome)))}
              >
                {copiou ? 'Copiado' : 'Copiar'} <span className="so">da {curto}</span>
              </Botao>
            )}
            {emUso ? (
              <p className="sub">Você lê nesta versão</p>
            ) : (
              <Botao
                variante="contorno"
                onClick={() => {
                  trocarVersao(versao)
                  aoTrocar()
                  avisar(`Agora você lê a ${curto}.`)
                }}
              >
                Ler nesta <span className="so">versão, {curto}</span>
              </Botao>
            )}
            <p role="status" className="so">
              {copiou && `Copiado da ${curto}.`}
            </p>
            {copiou === false && <p role="alert">Não deu para copiar. Tente de novo.</p>}
          </div>
        </>
      )}
    </li>
  )
}

function Trechinho({ versos }: { versos: Versiculo[] }) {
  return (
    <>
      <p className={css.trecho}>
        {versos.map((x, i) => (
          <Fragment key={x.v}>
            {i > 0 && ' '}
            {versos.length > 1 && <sup>{numeroDe(x)}</sup>}
            {textoDe(x) || <i>{x.p.flatMap((p) => (typeof p === 'object' && 'o' in p ? [p.o] : [])).join(' ')}</i>}
          </Fragment>
        ))}
      </p>
      {versos.some((x) => x.aviso === 'cortado') && <p className="sub">{versos.length > 1 ? 'Nesta versão, o texto de um destes versículos veio cortado.' : 'Nesta versão, este texto veio cortado.'}</p>}
    </>
  )
}
