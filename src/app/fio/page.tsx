import type { Metadata } from 'next'
import { FioDoDia } from '@/componentes/fio/FioDoDia'

export const metadata: Metadata = { title: 'Ler, pensar e orar' }

export default function Tela() {
  return <FioDoDia />
}
