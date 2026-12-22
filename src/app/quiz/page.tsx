import type { Metadata } from 'next'
import { Suspense } from 'react'
import { Abrindo, Quiz } from '@/componentes/quiz/Quiz'

export const metadata: Metadata = { title: 'Quiz' }

export default function Tela() {
  return (
    <Suspense fallback={<Abrindo />}>
      <Quiz />
    </Suspense>
  )
}
