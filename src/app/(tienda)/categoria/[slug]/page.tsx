import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import CatalogView from '@/components/tienda/CatalogView'
import { prisma } from '@/lib/db'

export const dynamic = 'force-dynamic'

type Props = {
  params: Promise<{ slug: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const params = await props.params
  const c = await prisma.categoria.findUnique({ where: { slug: params.slug }, select: { nombre: true } })
  return { title: c?.nombre ?? 'Categoría' }
}

export default async function CategoriaPage(props: Props) {
  const [params, searchParams] = await Promise.all([props.params, props.searchParams])
  const categoria = await prisma.categoria.findUnique({ where: { slug: params.slug } })
  if (!categoria || !categoria.activo) notFound()

  return (
    <CatalogView
      title={categoria.nombre}
      description={categoria.descripcion}
      eyebrow="Colección"
      searchParams={searchParams}
      categoriaSlug={categoria.slug}
    />
  )
}
