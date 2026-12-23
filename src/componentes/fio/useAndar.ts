'use client'
import { useEffect, useState } from 'react'
import { guardarFio, useFio } from '@/dados/fio'
import { fioDe } from '@/dados/fioDoDia'
import { useNaAba } from '@/dados/naAba'
import { diaCorrido } from '@/nucleo/calendario'
import { PASSOS, type Fio, type Passo } from '@/nucleo/fio'
import { IDS_VERSOES } from '@/nucleo/versoes'
import { fecharPassageiro } from '../Avisos'
import { useAgora } from '../inicio/useAgora'
import { continua, dataDo, type Parte } from './regras'

/** `/fio?reler=1` é de quem já terminou e quer passar por tudo de novo. */
const pediuReler = () => new URLSearchParams(location.search).has('reler')
const doDia = (dia: number) => fioDe(dataDo(dia))
const aindaVale = (f: Fio) => continua(f, diaCorrido(new Date()), Date.now(), history.state?.fio)

function confere(x: unknown): x is Fio | null {
  const f = x as Fio
  if (!f || pediuReler() || !Number.isInteger(f.dia) || typeof f.em !== 'number' || !PASSOS.includes(f.passo)) return false
  const parte = f.de === undefined && f.ate === undefined ? true : Number.isInteger(f.de) && Number.isInteger(f.ate) && IDS_VERSOES.includes(f.versao!)
  return parte && aindaVale(f) && doDia(f.dia).ref === f.ref
}

/**
 * Onde a pessoa está no fio de hoje. A aba guarda o passo de agora, que pode ser uma volta atrás ou uma releitura.
 * O aparelho guarda até onde ela já foi, para o Início e para quem fecha o app no meio.
 */
export function useAndar() {
  const agora = useAgora()
  const hoje = agora && diaCorrido(agora)
  const guardado = useFio(hoje)
  const [fio, mudar] = useNaAba<Fio | null>('graoagrao.fio', () => null, confere)
  const [guardou, setGuardou] = useState(true)

  // O app pode passar a noite aberto nesta tela.
  useEffect(() => {
    if (agora && fio && !aindaVale(fio)) mudar(null)
  }, [agora, fio, mudar])

  useEffect(() => {
    if (fio !== null || hoje === null || guardado === undefined) return
    const { ref } = doDia(hoje)
    const antes = guardado?.ref === ref ? guardado : undefined
    mudar({ ...antes, dia: hoje, ref, passo: pediuReler() ? 'ler' : (antes?.passo ?? 'ler'), em: Date.now() })
    if (pediuReler()) history.replaceState({ antes: history.state?.antes }, '', '/fio')
  }, [fio, hoje, guardado, mudar])

  const dia = fio?.dia
  useEffect(() => {
    if (dia !== undefined) history.replaceState({ ...history.state, fio: dia }, '')
  }, [dia])

  const guardar = (parte: Partial<Fio>, noAparelho = true) => {
    const novo = { ...fio!, ...parte, em: Date.now() }
    mudar(novo)
    if (noAparelho) void guardarFio(novo).then(setGuardou)
  }
  return {
    fio: fio ?? undefined,
    guardou,
    /** Abrir a tela e voltar a ler não é começar: o aparelho só sabe de quem seguiu adiante. */
    ir: (passo: Passo, parte: Partial<Fio> = {}) => {
      // O "Desfazer" da anotação ficaria por cima dos botões do passo seguinte.
      fecharPassageiro()
      guardar({ ...parte, passo }, passo !== 'ler')
    },
    escolher: (p: (Parte & Pick<Fio, 'versao'>) | undefined) => guardar({ de: p?.de, ate: p?.ate, versao: p?.versao }),
  }
}
