'use client'
import { useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { carregarCapitulo } from '@/dados/biblia'
import { textoDe } from '@/nucleo/texto'
import type { Capitulo } from '@/nucleo/tipos'

export function Leitor() {
  const q = useSearchParams()
  const l = q.get('l') ?? 'JHN'
  const c = Number(q.get('c') ?? 1)
  const [cap, setCap] = useState<Capitulo>()
  useEffect(() => void carregarCapitulo(l, c).then(setCap), [l, c])
  return <div>{cap?.versos.map((v) => <p key={v.v}>{textoDe(v)}</p>)}</div>
}
