import type { Metadata } from 'next'
import { Pagina } from '@/componentes/Pagina'

export const metadata: Metadata = { title: 'Você' }

export default function Tela() {
  return (
    <Pagina>
      <h1 style={{ padding: 24 }}>Você</h1>
    </Pagina>
  )
}
