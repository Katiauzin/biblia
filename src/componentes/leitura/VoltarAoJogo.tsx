'use client'
import { useRouter, useSearchParams } from 'next/navigation'
import { telaDeAntes } from '@/dados/caminho'
import { lerOrigem, volta } from '@/nucleo/origens'
import css from './VoltarAoJogo.module.css'

/** De que jogo ou plano a pessoa veio ler. */
export const useDeOnde = () => lerOrigem(useSearchParams().get('de'))

/** Volta para a tela de onde a pessoa veio, mesmo depois de passar por vários capítulos. */
export function useVoltar(l?: string) {
  const router = useRouter()
  return () => {
    // Lido só no toque: o cabeçalho também aparece enquanto a página carrega, quando ainda não há endereço.
    const de = lerOrigem(new URLSearchParams(location.search).get('de'))
    const antes = telaDeAntes()
    if (antes && (!de || antes.rota === volta(de).rota)) history.go(-antes.passos)
    else router.push(de ? volta(de).href : l ? `/biblia?l=${l}` : '/biblia')
  }
}

/** Preso na base enquanto a pessoa lê o trecho de um jogo. No app instalado não há o voltar do navegador. */
export function VoltarAoJogo() {
  const de = useDeOnde()
  const voltar = useVoltar()
  if (!de) return null
  return (
    <div className={css.base} data-cobre>
      <button type="button" className={css.botao} onClick={voltar}>
        {volta(de).nome}
      </button>
    </div>
  )
}
