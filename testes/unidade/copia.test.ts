import { describe, expect, it } from 'vitest'
import { convemCopiar, type Guardou } from '@/dados/copia'

const DIA = 86_400_000
const AGORA = Date.UTC(2026, 11, 23, 12)
const NADA: Guardou = { notas: 0, dias: 0, mudou: 0 }
const muito: Guardou = { notas: 10, dias: 5, mudou: AGORA - DIA }

describe('lembrar de guardar uma cópia', () => {
  it('só com 10 anotações ou 30 dias', () => {
    expect(convemCopiar(NADA, null, 0, AGORA)).toBe(false)
    expect(convemCopiar({ notas: 9, dias: 29, mudou: AGORA }, null, 0, AGORA)).toBe(false)
    expect(convemCopiar({ notas: 10, dias: 0, mudou: AGORA }, null, 0, AGORA)).toBe(true)
    expect(convemCopiar({ notas: 0, dias: 30, mudou: AGORA }, null, 0, AGORA)).toBe(true)
  })

  it('depois de uma cópia, volta em 60 dias, e só com coisa nova', () => {
    expect(convemCopiar(muito, AGORA - 59 * DIA, 0, AGORA)).toBe(false)
    expect(convemCopiar(muito, AGORA - 60 * DIA, 0, AGORA)).toBe(true)
    expect(convemCopiar({ ...muito, mudou: AGORA - 61 * DIA }, AGORA - 60 * DIA, 0, AGORA)).toBe(false)
  })

  it('"Agora não" vale 30 dias', () => {
    expect(convemCopiar(muito, null, AGORA - 29 * DIA, AGORA)).toBe(false)
    expect(convemCopiar(muito, null, AGORA - 30 * DIA, AGORA)).toBe(true)
  })

  it('uma data que ainda vai chegar, de um relógio errado, não cala o lembrete para sempre', () => {
    expect(convemCopiar(muito, null, AGORA + 400 * DIA, AGORA)).toBe(true)
    expect(convemCopiar({ ...muito, mudou: AGORA }, AGORA + 400 * DIA, 0, AGORA)).toBe(true)
  })
})
