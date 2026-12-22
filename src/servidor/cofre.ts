import type { Sala } from '../nucleo/sala.js'

/** Onde as salas ficam. A `marca` muda a cada gravação: quem grava com uma marca velha é recusado e lê de novo. */
export interface Cofre {
  ler(codigo: string): Promise<{ sala: Sala; marca: string } | null>
  /** Sem `marca`, só grava se ainda não existir. Nulo quando outra gravação chegou antes. */
  gravar(sala: Sala, marca?: string): Promise<string | null>
}

/** Para os testes e para rodar no computador. */
export function naMemoria(): Cofre {
  const m = new Map<string, { texto: string; marca: string }>()
  let n = 0
  return {
    async ler(codigo) {
      const x = m.get(codigo)
      return x ? { sala: JSON.parse(x.texto) as Sala, marca: x.marca } : null
    },
    async gravar(sala, marca) {
      if (m.get(sala.codigo)?.marca !== marca) return null
      const nova = String(++n)
      m.set(sala.codigo, { texto: JSON.stringify(sala), marca: nova })
      return nova
    },
  }
}

/** Quem entrega o arquivo comprimido põe W/ na frente da marca, e a gravação só aceita a marca sem isso. */
export const forte = (marca: string) => marca.replace(/^W\//, '')

const caminho = (codigo: string) => `salas/${codigo}.json`

/** Na Vercel, em um arquivo privado que some sozinho em um ou dois dias. */
export async function naVercel(): Promise<Cofre> {
  const { get, put, BlobPreconditionFailedError } = await import('@vercel/blob')
  return {
    async ler(codigo) {
      const r = await get(caminho(codigo), { access: 'private', useCache: false })
      if (r?.statusCode !== 200) return null
      return { sala: (await new Response(r.stream).json()) as Sala, marca: forte(r.blob.etag) }
    },
    async gravar(sala, marca) {
      try {
        const r = await put(caminho(sala.codigo), JSON.stringify(sala), {
          access: 'private',
          contentType: 'application/json',
          ttlDays: 1,
          ...(marca ? { allowOverwrite: true, ifMatch: marca } : { allowOverwrite: false }),
        })
        return forte(r.etag)
      } catch (e) {
        if (e instanceof BlobPreconditionFailedError || (!marca && /already exists/i.test(String(e)))) return null
        throw e
      }
    },
  }
}
