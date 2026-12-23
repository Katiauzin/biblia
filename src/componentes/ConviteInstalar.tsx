'use client'
import { useState } from 'react'
import { adiarConvite, instalar, useConviteAdiado, useInstalacao } from '@/dados/instalacao'
import { Botao } from './Botao'
import css from './ConviteInstalar.module.css'
import { Folha } from './Folha'
import { Icone } from './Icone'

/** Convite para pôr o app na tela de início. Com `sempre`, usado na tela Ajustes, não some com "Agora não". */
export function ConviteInstalar({ sempre = false }: { sempre?: boolean }) {
  const como = useInstalacao()
  const adiado = useConviteAdiado()
  const [passos, setPassos] = useState(false)
  if (!como || como === 'instalado' || (!sempre && (adiado || como === 'menu'))) return null

  return (
    <section className={css.convite} aria-labelledby="convite">
      <h2 id="convite">Instale o Grão a Grão</h2>
      <p>Ele fica na tela de início, como os outros apps, e abre mesmo sem internet.</p>
      <div className={css.acoes}>
        {como === 'botao' ? (
          <Botao className={css.escuro} onClick={instalar}>
            Instalar
          </Botao>
        ) : (
          <Botao className={css.escuro} onClick={() => setPassos(true)}>
            Ver como instalar
          </Botao>
        )}
        {!sempre && (
          <Botao variante="texto" onClick={adiarConvite}>
            Agora não
          </Botao>
        )}
      </div>
      {passos && (
        <Folha titulo="Como instalar" aoFechar={() => setPassos(false)}>
          {como === 'apple' ? <PassosApple /> : <p className={css.menu}>Abra o menu do navegador e procure “Instalar” ou “Adicionar à tela inicial”. Se não houver essa opção, abra este endereço no Chrome ou no Edge.</p>}
        </Folha>
      )}
    </section>
  )
}

function PassosApple() {
  // Instagram, WhatsApp e outros abrem o endereço dentro deles, onde não dá para instalar.
  const noSafari = /Safari\//.test(navigator.userAgent) && !/CriOS|FxiOS|EdgiOS|OPiOS|FBAN|FBAV|Instagram/.test(navigator.userAgent)
  return (
    <>
      <ol className={css.passos}>
        {!noSafari && <li>Abra este endereço no Safari.</li>}
        <li>
          <span>
            Toque em <b>Compartilhar</b> <Icone nome="envia" tamanho={20} />. Se não aparecer, toque antes nos três pontos.
          </span>
        </li>
        <li>
          <span>
            Escolha <b>Adicionar à Tela de Início</b>. Talvez seja preciso rolar a lista.
          </span>
        </li>
        <li>
          <span>
            Toque em <b>Adicionar</b> e abra o app pela tela de início.
          </span>
        </li>
      </ol>
      <div className={css.separado}>
        <h3>Já marcou versículos aqui?</h3>
        <p>O app instalado guarda os dados em separado. Antes de trocar, faça um backup em Ajustes. Depois, no app instalado, traga o arquivo por essa mesma tela.</p>
        <Botao variante="contorno" cheio href="/ajustes?ver=backup#backup">
          Ir para o backup
        </Botao>
      </div>
    </>
  )
}
