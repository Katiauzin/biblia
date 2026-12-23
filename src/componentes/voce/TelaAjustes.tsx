'use client'
import { useEffect } from 'react'
import type { Versiculo } from '@/nucleo/tipos'
import { BotaoIcone } from '../Botao'
import { ConviteInstalar } from '../ConviteInstalar'
import { Ajustes } from './Ajustes'
import { ApagarTudo, Backup } from './Backup'
import { Linha } from './Linha'
import { PARTES, partePedida } from './partes'
import { SemInternet } from './SemInternet'
import css from './TelaAjustes.module.css'
import { NaoDeuParaLer, useGuardado } from './useGuardado'
import { Versoes } from './Versoes'

/** Tudo o que se escolhe uma vez e se esquece. A engrenagem de Você traz aqui. */
export function TelaAjustes({ amostra }: { amostra: Versiculo[] }) {
  const { dados, tentar } = useGuardado()
  useEffect(() => {
    const parte = partePedida()
    if (parte) document.getElementById(parte)?.scrollIntoView()
  }, [])
  return (
    <div className={css.tela}>
      <header className={css.topo}>
        <BotaoIcone rotulo="Voltar para Você" nome="volta" href="/voce" />
        <h1 id="ajustes">Ajustes</h1>
      </header>
      <nav className={css.partes} aria-label="Partes desta tela">
        {PARTES.map((p) => (
          <a key={p.id} href={`#${p.id}`}>
            {p.nome}
          </a>
        ))}
      </nav>
      <div className={css.colunas} data-espera={dados === undefined}>
        <Ajustes amostra={amostra} />
        <div>
          <SemInternet />
          <Versoes />
          {dados === null && <NaoDeuParaLer aoTentar={tentar} />}
          <Backup dados={dados} />
          {/* Só aparece depois de a tela se montar: aqui embaixo, não empurra a parte que o endereço pediu. */}
          <ConviteInstalar sempre />
          <Linha id="sobre" href="/sobre" titulo="Sobre" apoio="Texto bíblico, correções, licenças e privacidade" />
          <ApagarTudo dados={dados} />
        </div>
      </div>
    </div>
  )
}
