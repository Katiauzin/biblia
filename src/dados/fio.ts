import { diaCorrido } from '@/nucleo/calendario'
import type { Fio } from '@/nucleo/fio'
import { banco, contarDia, cumprir, gravar, insistir } from './banco'
import { useConsulta } from './consulta'

/** O fio de um dia. Nulo quando a pessoa ainda não começou, e sem valor enquanto lê o aparelho. */
export const useFio = (dia: number | null) =>
  useConsulta(async () => (dia === null ? undefined : ((await insistir(() => banco.fios.get(dia)).catch(() => undefined)) ?? null)), [dia], dia === null ? undefined : null)

/** Guarda onde a pessoa está. No fim, conta o dia e a missão de ler. Refazer não volta o passo atrás. */
export const guardarFio = (f: Omit<Fio, 'em'>) =>
  gravar(() =>
    banco.transaction('rw', [banco.fios, banco.dias, banco.partidas], async () => {
      const agora = new Date()
      const ja = await banco.fios.get(f.dia)
      const feito = ja?.passo === 'pronto'
      await banco.fios.put({ ...f, passo: feito ? 'pronto' : f.passo, em: agora.getTime() })
      if (f.passo !== 'pronto' || feito) return
      // Quem começou antes da meia-noite e terminou depois fez o fio daquele dia.
      const d = new Date(f.dia * 86_400_000)
      const quando = f.dia === diaCorrido(agora) ? agora : new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59)
      await cumprir('ler', quando)
      await contarDia(quando)
    }),
  )
