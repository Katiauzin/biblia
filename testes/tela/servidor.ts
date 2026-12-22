import { type ChildProcess, spawn } from 'node:child_process'

/** Servidor só de um teste, para poder desligar de verdade. `selo` imita uma versão nova do app. */
export async function ligar(porta: number, selo = ''): Promise<ChildProcess> {
  const p = spawn('node', ['scripts/servir.mjs', String(porta)], { stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, SELO: selo } })
  await new Promise<void>((ok) => p.stdout!.once('data', () => ok()))
  return p
}

export const desligar = (p: ChildProcess) =>
  new Promise<void>((ok) => {
    p.once('exit', () => ok())
    p.kill()
  })
