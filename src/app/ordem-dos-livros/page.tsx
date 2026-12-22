import type { Metadata } from 'next'
import { OrdemDosLivros } from '@/componentes/ordem/Livros'

export const metadata: Metadata = { title: 'Ordem dos livros' }

export default function Tela() {
  return <OrdemDosLivros />
}
