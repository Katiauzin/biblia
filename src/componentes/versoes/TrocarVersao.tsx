'use client'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { useAjustes } from '@/dados/ajustes'
import { economia, iniciarDownload, trocarVersao, useSemInternet, verNoAparelho } from '@/dados/semInternet'
import { BASE, type IdVersao, infoVersao, tamanhoDa, VERSOES } from '@/nucleo/versoes'
import { avisar } from '../Avisos'
import { Botao } from '../Botao'
import { Folha } from '../Folha'
import { Icone } from '../Icone'
import { Etiqueta } from './Etiqueta'
import css from './Versoes.module.css'

/**
 * A folha em que a pessoa escolhe a versão da Bíblia.
 * `abrir` traz o que ela vai ver na versão nova: só troca depois que isso chega, e sem internet nada se perde.
 */
export function TrocarVersao({ abrir, aoFechar, className }: { abrir: (v: IdVersao) => Promise<unknown>; aoFechar: () => void; className?: string }) {
  const { versao: atual } = useAjustes()
  const [abrindo, setAbrindo] = useState<IdVersao | null>(null)
  const [falhou, setFalhou] = useState<IdVersao | null>(null)
  const aberta = useRef(true)
  useEffect(() => {
    aberta.current = true
    for (const { id } of VERSOES) void verNoAparelho(id)
    return () => void (aberta.current = false)
  }, [])

  const escolher = async (id: IdVersao) => {
    if (abrindo) return
    if (id === atual) return aoFechar()
    setAbrindo(id)
    setFalhou(null)
    const deu = await abrir(id).then(
      () => true,
      () => false,
    )
    // Quem fechou a folha no meio desistiu da troca.
    if (!aberta.current) return
    setAbrindo(null)
    if (!deu) return setFalhou(id)
    trocarVersao(id)
    aoFechar()
    avisar(`Agora você lê a ${infoVersao(id).curto}.`)
  }

  return (
    <Folha titulo="Versão da Bíblia" aoFechar={aoFechar} className={className}>
      <ul className={css.lista}>
        {VERSOES.map((v) => (
          <li key={v.id}>
            <button type="button" className={css.versao} aria-pressed={v.id === atual} aria-busy={v.id === abrindo} onClick={() => void escolher(v.id)}>
              <Etiqueta versao={v.id} />
              {v.id === atual && <Icone nome="certo" tamanho={22} traco={3} />}
              <b>{v.nome}</b>
              <span>{v.frase}</span>
              <Situacao versao={v.id} abrindo={v.id === abrindo} />
            </button>
          </li>
        ))}
      </ul>
      <p role="alert" className={css.falhou}>
        {falhou &&
          (navigator.onLine === false
            ? `A ${infoVersao(falhou).curto} ainda não está neste aparelho. Conecte-se à internet para abrir pela primeira vez.`
            : `Não deu para abrir a ${infoVersao(falhou).curto} agora. Tente de novo daqui a pouco.`)}
      </p>
      <GuardarEmUso versao={atual} />
      <p className="sub">
        O que você marcou, anotou e já leu vale para todas. <Link href="/sobre?ver=versoes#versoes">Quem fez cada versão</Link>
      </p>
    </Folha>
  )
}

function Situacao({ versao, abrindo }: { versao: IdVersao; abrindo: boolean }) {
  const { estado, livros, total } = useSemInternet(versao)
  const pronta = estado === 'pronto'
  return (
    <small className={pronta ? css.pronta : undefined}>
      {abrindo
        ? 'Abrindo'
        : pronta
          ? 'Está no aparelho, abre sem internet'
          : estado === 'baixando'
            ? `Guardando no aparelho: ${livros} de ${total} livros`
            : livros
              ? `${livros} de ${total} livros no aparelho`
              : `Ainda não está no aparelho. São ${tamanhoDa(versao)}`}
    </small>
  )
}

/** A versão em uso desce sozinha. Se parou no caminho, ou se o aparelho economiza dados, quem decide é a pessoa. */
export function GuardarEmUso({ versao }: { versao: IdVersao }) {
  const { estado } = useSemInternet(versao)
  if (versao === BASE || !(estado === 'esperando' || estado === 'sem-internet' || estado === 'sem-espaco' || (estado === 'parado' && economia()))) return null
  return (
    <div className={css.guardar}>
      <p>{estado === 'sem-espaco' ? 'Faltou espaço no aparelho para guardar esta versão inteira.' : `Para ler a ${infoVersao(versao).curto} sem internet, guarde ela no aparelho.`}</p>
      <Botao variante="contorno" onClick={() => void iniciarDownload(true, versao)}>
        {estado === 'sem-espaco' ? 'Tentar de novo' : `Guardar, ${tamanhoDa(versao)}`}
      </Botao>
    </div>
  )
}
