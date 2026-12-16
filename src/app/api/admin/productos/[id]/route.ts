import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/db'
import { requireAdminApi } from '@/lib/auth'
import { guardarProducto, productoSchema } from '@/lib/productos'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

export async function PUT(req: NextRequest, ctx: Ctx) {
  const params = await ctx.params
  const { error } = await requireAdminApi()
  if (error) return error

  const existe = await prisma.producto.findUnique({ where: { id: params.id }, select: { id: true } })
  if (!existe) return NextResponse.json({ error: 'Producto no encontrado' }, { status: 404 })

  const parsed = productoSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Datos inválidos' }, { status: 400 })
  }
  try {
    const producto = await guardarProducto(parsed.data, params.id)
    return NextResponse.json(producto)
  } catch (err) {
    console.error('Error actualizando producto:', err)
    return NextResponse.json({ error: 'No se pudo actualizar el producto' }, { status: 500 })
  }
}

const patchSchema = z.object({
  activo: z.boolean().optional(),
  destacado: z.boolean().optional(),
  // Marca la prenda como agotada: todas sus unidades (y las de cada talla/color) pasan a 0
  agotar: z.literal(true).optional(),
})

export async function PATCH(req: NextRequest, ctx: Ctx) {
  const params = await ctx.params
  const { error } = await requireAdminApi()
  if (error) return error

  const parsed = patchSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 })

  const { agotar, ...cambios } = parsed.data
  try {
    const producto = await prisma.$transaction(async (tx) => {
      if (agotar) await tx.variante.updateMany({ where: { productoId: params.id }, data: { stock: 0 } })
      return tx.producto.update({ where: { id: params.id }, data: { ...cambios, ...(agotar ? { stock: 0 } : {}) } })
    })
    return NextResponse.json(producto)
  } catch {
    return NextResponse.json({ error: 'Producto no encontrado' }, { status: 404 })
  }
}

export async function DELETE(_req: NextRequest, ctx: Ctx) {
  const params = await ctx.params
  const { error } = await requireAdminApi()
  if (error) return error

  try {
    await prisma.producto.delete({ where: { id: params.id } })
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: 'Producto no encontrado' }, { status: 404 })
  }
}
