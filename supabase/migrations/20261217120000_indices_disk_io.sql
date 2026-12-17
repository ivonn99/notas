-- Índices para consultas frecuentes (polling de notificaciones, detalle de nota, permisos por ruta).

CREATE INDEX IF NOT EXISTS idx_aclaraciones_no_leidas
  ON public.aclaraciones (created_at DESC)
  WHERE leida = false;

CREATE INDEX IF NOT EXISTS idx_alertas_no_leidas
  ON public.alertas (created_at DESC)
  WHERE leida = false;

CREATE INDEX IF NOT EXISTS idx_alertas_nota_id
  ON public.alertas (nota_id);

CREATE INDEX IF NOT EXISTS idx_usuario_rutas_usuario_id
  ON public.usuario_rutas (usuario_id);

CREATE INDEX IF NOT EXISTS idx_usuario_rutas_ruta_id
  ON public.usuario_rutas (ruta_id);

CREATE INDEX IF NOT EXISTS idx_historial_notas_nota_id
  ON public.historial_notas (nota_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_documentos_nota_id
  ON public.documentos (nota_id);

CREATE INDEX IF NOT EXISTS idx_auditoria_eventos_created_at
  ON public.auditoria_eventos (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_importaciones_created_at
  ON public.importaciones (created_at DESC);
