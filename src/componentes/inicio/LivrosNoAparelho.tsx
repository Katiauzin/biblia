'use client'
import { useEffect } from 'react'
import { TRADUCAO } from '@/dados/biblia'
import { iniciarDownload, recadoDaTroca, tudoPronto, useSemInternet, type SemInternet } from '@/dados/semInternet'
import { avisar } from '../Avisos'
import { Botao } from '../Botao'
import { Tecido } from '../Tecido'
import css from './LivrosNoAparelho.module.css'

const MEGAS = Math.ceil(TRADUCAO.livros.reduce((s, l) => s + l.bytes, 0) / 1e6)
const CHAVE = 'graoagrao.pronto'
let avisou = false

function avisarUmaVez() {
  try {
    avisou ||= localStorage.getItem(CHAVE) === '1'
    localStorage.setItem(CHAVE, '1')
  } catch {}
  if (avisou) return
  avisou = true
  avisar('A Bíblia inteira está no aparelho. Já dá para ler sem internet.')
}

/** O que dizer em cada situação. Sem botão, é só aviso. */
function situacao({ estado, livros, total }: SemInternet): { texto: string; botao?: string } | null {
  const quantos = `${livros} de ${total} livros`
  switch (estado) {
    case 'baixando':
      return { texto: `Guardando a Bíblia no aparelho: ${quantos}` }
    case 'esperando':
      return { texto: `Seu aparelho está economizando dados. Quer guardar a Bíblia inteira para ler sem internet? São até ${MEGAS} MB.`, botao: 'Guardar agora' }
    case 'sem-internet':
      return { texto: `A internet parou enquanto a Bíblia era guardada. Já estão no aparelho ${quantos}. Se aparecer o aviso de nova versão, toque em Atualizar.`, botao: 'Tentar de novo' }
    case 'sem-espaco':
      return { texto: `Faltou espaço no aparelho para guardar a Bíblia inteira. Já estão nele ${quantos}. Libere espaço e tente de novo.`, botao: 'Tentar de novo' }
    case 'parado':
      return { texto: `A Bíblia ainda não está inteira no aparelho: ${quantos}.`, botao: 'Continuar' }
    default:
      return null
  }
}

export function LivrosNoAparelho() {
  const s = useSemInternet()
  const pronto = tudoPronto(s)
  useEffect(() => {
    if (pronto) avisarUmaVez()
  }, [pronto])

  const o = situacao(s)
  if (!o) return null
  const troca = recadoDaTroca(s)
  return (
    <section className={css.livros} aria-label="Uso sem internet">
      <p className="sub">{troca ?? o.texto}</p>
      <Tecido pesos={[s.livros, s.total - s.livros]} cores={['var(--texto2)', 'var(--apagado)']} altura={6} />
      {o.botao && (
        <Botao variante="contorno" onClick={() => void iniciarDownload(true)}>
          {o.botao}
        </Botao>
      )}
    </section>
  )
}
