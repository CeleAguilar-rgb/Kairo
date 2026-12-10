# 2026-12-09 · Foto de perfil, sonidos e invitaciones

**Hecho en:** Claude Code

## Qué se hizo
- Foto de perfil: `POST /v1/me/avatar/upload` y `POST /v1/me/avatar`; se guarda en `avatar_path` como `storage:<ruta>` (sin migración). Botón en Perfil; se ve en el menú de arriba.
- Sonidos (`lib/sound.ts`): toques de interfaz (`components/layout/UiSounds.tsx`), tarea hecha, fin de pomodoro y aviso nuevo; interruptor en Preferencias (por aparato). La alarma de recordatorios suena siempre.
- Invitaciones: la plantilla usa `{{ .SiteURL }}` (antes apuntaba a localhost) y `/confirmar` ya no redirige fuera de Kairo.

## Pendiente (lo hace la usuaria en Supabase)
- Authentication → URL Configuration → Site URL = la dirección de Vercel.
- Authentication → Emails → Invite user: pegar `apps/api/src/auth/email-templates/invite-user.html`.
- Probar una invitación con un segundo correo. No hay pantalla para invitar (se hace con `pnpm invite:initial`).
- Ver foto y sonidos en pantalla; desplegar API y web.
