import { canCredito, getSupabaseAuthMeta } from '../lib/supabaseAuth.js'
import { supabase } from '../lib/supabaseClient.js'

export const notificacionesApi = {
  list: async () => {
    const meta = await getSupabaseAuthMeta()
    const items = []
    let rutaIdsVendedor = null
    if (!meta.isSuperuser && meta.rol === 'VENDEDOR') {
      if (meta.usuarioId == null) throw new Error('Falta user_metadata.usuarioId')
      const { data: ur, error: urErr } = await supabase
        .from('usuario_rutas')
        .select('ruta_id')
        .eq('usuario_id', meta.usuarioId)
      if (urErr) throw new Error(urErr.message || 'No se pudieron cargar rutas')
      const rutaIds = (ur || []).map((r) => r.ruta_id).filter((v) => v != null)
      if (rutaIds.length === 0) {
        return { ok: true, items: [] }
      }
      rutaIdsVendedor = rutaIds
    }
    let aclQuery = supabase
      .from('aclaraciones')
      .select(
        rutaIdsVendedor
          ? 'id, created_at, comentario, nota_id, notas_credito:nota_id!inner(serie_folio, ruta_id)'
          : 'id, created_at, comentario, nota_id, notas_credito:nota_id(serie_folio)',
      )
      .eq('leida', false)
    if (rutaIdsVendedor) aclQuery = aclQuery.in('notas_credito.ruta_id', rutaIdsVendedor)
    const { data: aclaraciones, error: aErr } = await aclQuery
      .order('created_at', { ascending: false })
      .limit(100)
    if (aErr) throw new Error(aErr.message || 'No se pudieron cargar aclaraciones')
    for (const a of aclaraciones || []) {
      items.push({
        tipo: 'ACLARACION',
        id: a.id,
        created_at: a.created_at,
        titulo: a.comentario,
        nota_id: a.nota_id,
        serie_folio: a.notas_credito?.serie_folio || null,
      })
    }
    if (canCredito(meta)) {
      const { data: alertas, error: alErr } = await supabase
        .from('alertas')
        .select('id, created_at, descripcion, tipo, nota_id, notas_credito:nota_id(serie_folio)')
        .eq('leida', false)
        .order('created_at', { ascending: false })
        .limit(100)
      if (alErr) throw new Error(alErr.message || 'No se pudieron cargar alertas')
      for (const a of alertas || []) {
        items.push({
          tipo: 'ALERTA',
          id: a.id,
          created_at: a.created_at,
          titulo: a.descripcion || a.tipo,
          nota_id: a.nota_id,
          serie_folio: a.notas_credito?.serie_folio || null,
        })
      }
    }
    items.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    return { ok: true, items: items.slice(0, 150) }
  },
  resumen: async () => {
    const meta = await getSupabaseAuthMeta()
    let aclCount = supabase
      .from('aclaraciones')
      .select(
        !meta.isSuperuser && meta.rol === 'VENDEDOR' ? 'id, notas_credito:nota_id!inner(ruta_id)' : 'id',
        { count: 'exact', head: true },
      )
      .eq('leida', false)
    if (!meta.isSuperuser && meta.rol === 'VENDEDOR') {
      if (meta.usuarioId == null) throw new Error('Falta user_metadata.usuarioId')
      const { data: ur, error: urErr } = await supabase
        .from('usuario_rutas')
        .select('ruta_id')
        .eq('usuario_id', meta.usuarioId)
      if (urErr) throw new Error(urErr.message || 'No se pudieron cargar rutas')
      const rutaIds = (ur || []).map((r) => r.ruta_id).filter((v) => v != null)
      if (rutaIds.length === 0) return { ok: true, counts: { aclaraciones: 0, alertas: 0, total: 0 } }
      aclCount = aclCount.in('notas_credito.ruta_id', rutaIds)
    }
    const { count: aclaraciones, error: aErr } = await aclCount
    if (aErr) throw new Error(aErr.message || 'No se pudo contar aclaraciones')
    let alertas = 0
    if (canCredito(meta)) {
      const { count, error } = await supabase
        .from('alertas')
        .select('id', { count: 'exact', head: true })
        .eq('leida', false)
      if (error) throw new Error(error.message || 'No se pudo contar alertas')
      alertas = count ?? 0
    }
    return { ok: true, counts: { aclaraciones: aclaraciones ?? 0, alertas, total: (aclaraciones ?? 0) + alertas } }
  },
  marcarTodas: async () => {
    const data = await notificacionesApi.list()
    let updated = 0
    const aclarIds = data.items.filter((x) => x.tipo === 'ACLARACION').map((x) => x.id)
    if (aclarIds.length > 0) {
      const { error } = await supabase.from('aclaraciones').update({ leida: true }).in('id', aclarIds)
      if (error) throw new Error(error.message || 'No se pudieron marcar aclaraciones')
      updated += aclarIds.length
    }
    const alertIds = data.items.filter((x) => x.tipo === 'ALERTA').map((x) => x.id)
    if (alertIds.length > 0) {
      const { error } = await supabase.from('alertas').update({ leida: true }).in('id', alertIds)
      if (error) throw new Error(error.message || 'No se pudieron marcar alertas')
      updated += alertIds.length
    }
    return { ok: true, updated }
  },
  marcarLeida: async (kind, id) => {
    const k = String(kind || '').toUpperCase()
    const targetId = Number.parseInt(String(id), 10)
    if (!Number.isFinite(targetId) || targetId <= 0) throw new Error('ID inválido')
    if (k === 'ALERTA') {
      const meta = await getSupabaseAuthMeta()
      if (!canCredito(meta)) throw new Error('Sin permiso')
      const { data, error } = await supabase.from('alertas').update({ leida: true }).eq('id', targetId).select('id').limit(1)
      if (error) throw new Error(error.message || 'No se pudo marcar alerta')
      if (!data?.[0]) throw new Error('Alerta no encontrada')
      return { ok: true }
    }
    if (k === 'ACLARACION') {
      const list = await notificacionesApi.list()
      const exists = list.items.some((x) => x.tipo === 'ACLARACION' && Number(x.id) === targetId)
      if (!exists) throw new Error('Aclaración no encontrada')
      const { error } = await supabase.from('aclaraciones').update({ leida: true }).eq('id', targetId)
      if (error) throw new Error(error.message || 'No se pudo marcar aclaración')
      return { ok: true }
    }
    throw new Error('Tipo inválido')
  },
}
