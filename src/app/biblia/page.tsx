import type { Metadata } from 'next'
import { Pagina } from '@/componentes/Pagina'

export const metadata: Metadata = { title: 'Bíblia' }

export default function Tela() {
  return (
    <Pagina>
      <h1 style={{ padding: 24 }}>Bíblia</h1>
    </Pagina>
  )
}
