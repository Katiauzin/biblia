import { PANOS } from '@/nucleo/niveis'
import { Quadro, vezes } from './Pano'

const CORES = ['--algodao', '--mate', '--acafrao', '--pau', '--anil', '--urucum', '--jenipapo', '--claro'].map((c) => `var(${c})`)

/** O tecido de um nível, pelo id de src/nucleo/niveis.ts. `parte` menor que 1 mostra um que ainda vai ser ganho. */
export function PanoDoNivel({ id, parte = 1, className }: { id: string; parte?: number; className?: string }) {
  const i = Math.max(0, PANOS.indexOf(id))
  const [a, b, c] = [CORES[i % 8], CORES[(i * 3 + 2) % 8], CORES[(i * 5 + 4) % 8]]
  return (
    <Quadro parte={parte} className={className} franja={[a, b]}>
      <rect width={70} height={70} fill={a} />
      {vezes(3 + (i % 4), (k) => (
        <rect key={k} x={k * 20 + 4} width={9} height={70} fill={b} />
      ))}
      {vezes(2 + (i % 3), (k) => (
        <rect key={k} y={k * 22 + 6} width={70} height={7} fill={c} opacity={0.85} />
      ))}
    </Quadro>
  )
}
