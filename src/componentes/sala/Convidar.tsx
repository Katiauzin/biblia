'use client'
import { useState } from 'react'
import { convidar } from '@/dados/sala'
import { Botao } from '../Botao'
import css from './Convidar.module.css'

const DEPOIS = { copiado: 'Convite copiado. Agora é só colar em uma conversa.', falhou: 'Não deu para copiar. Dite o código da sala.', enviado: '', cancelado: '' }

export function Convidar({ codigo, variante = 'claro' }: { codigo: string; variante?: 'claro' | 'contorno' }) {
  const [aviso, setAviso] = useState('')
  return (
    <div className={css.convidar}>
      <Botao variante={variante} cheio icone="envia" onClick={async () => setAviso(DEPOIS[await convidar(codigo)])}>
        Convidar
      </Botao>
      <p role="status">{aviso}</p>
    </div>
  )
}
