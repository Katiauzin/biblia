import { type ChildProcess, spawn } from 'node:child_process'

const ligados = new Set<ChildProcess>()

/** Servidor só de um teste, para poder desligar de verdade. `selo` imita uma versão nova do app; `outra`, telas de outra publicação; `livros`, a internet que cai depois de tantos livros da Bíblia. */
export async function ligar(porta: number, selo = '', outra = '', livros = ''): Promise<ChildProcess> {
  const p = spawn('node', ['scripts/servir.mjs', String(porta)], { stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, SELO: selo, OUTRA: outra, LIVROS: livros } })
  ligados.add(p)
  await new Promise<void>((ok, erro) => {
    p.stdout!.once('data', () => ok())
    p.once('exit', () => erro(new Error(`O servidor da porta ${porta} não ligou`)))
  })
  return p
}

export const desligar = (p: ChildProcess) =>
  new Promise<void>((ok) => {
    ligados.delete(p)
    if (p.exitCode !== null) return ok()
    p.once('exit', () => ok())
    p.kill()
  })

/** Para o teste que falhou no meio não deixar servidor ligado. */
export const desligarTodos = () => Promise.all([...ligados].map(desligar))
