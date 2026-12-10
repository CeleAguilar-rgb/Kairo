'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { confirmAvatarUpload, signAvatarUpload, updateProfile } from '@/lib/account/actions'
import type { Profile } from '@/lib/account/api'
import { AVATARS } from '@/lib/account/avatars'
import { uploadToSignedUrl } from '@/lib/supabase/storage-upload'
import styles from './PerfilTab.module.css'

type PerfilTabProps = { profile: Profile }

export function PerfilTab({ profile }: PerfilTabProps) {
  const router = useRouter()
  const [name, setName] = useState(profile.name ?? '')
  // Vacío = se queda la foto subida; elegir un doodle la reemplaza al guardar.
  const [avatarId, setAvatarId] = useState(profile.avatarUrl ? '' : (profile.avatarPath ?? 'star'))
  const fileRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string>()
  const [saved, setSaved] = useState(false)
  const [revoking, setRevoking] = useState(false)

  // scope 'global' (el default de signOut()) revoca la sesión en todos los
  // dispositivos, incluido este: por eso también mandamos a /entrar aquí
  // mismo en vez de solo refrescar la página.
  async function handleRevokeAllSessions() {
    setRevoking(true)
    // Import dinámico: ver Topnav.tsx (el cliente de Supabase no va en el bundle inicial).
    const { createClient } = await import('@/lib/supabase/client')
    const supabase = createClient()
    await supabase.auth.signOut({ scope: 'global' })
    router.push('/entrar')
  }

  // La foto se guarda en cuanto se sube, sin esperar a "Guardar cambios".
  async function handlePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setUploading(true)
    setError(undefined)
    setSaved(false)
    try {
      const signed = await signAvatarUpload({ name: file.name, mime: file.type || 'image/jpeg', sizeBytes: file.size })
      if ('error' in signed) return setError(signed.error)
      const upload = await uploadToSignedUrl(signed.path, signed.token, file)
      if (upload.error) return setError('No pudimos subir la foto.')
      const result = await confirmAvatarUpload({ path: signed.path })
      if (result?.error) return setError(result.error)
      setAvatarId('')
      setSaved(true)
      router.refresh()
    } finally {
      setUploading(false)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!name.trim()) return

    setSubmitting(true)
    setError(undefined)
    setSaved(false)
    const result = await updateProfile({
      name: name.trim(),
      avatarPath: avatarId || undefined,
    })
    setSubmitting(false)

    if (result?.error) setError(result.error)
    else setSaved(true)
  }

  return (
    <Card aria-labelledby="perfil-tab-title">
      <h2 id="perfil-tab-title" className={styles.title}>
        Tu perfil
      </h2>

      <form className={styles.form} onSubmit={handleSubmit}>
        <div className={styles.photo}>
          {profile.avatarUrl && avatarId === '' ? (
            // eslint-disable-next-line @next/next/no-img-element -- URL firmada de corta duración
            <img src={profile.avatarUrl} alt="Tu foto de perfil" className={styles.photoImage} />
          ) : null}
          <input ref={fileRef} type="file" accept="image/*" className={styles.hiddenInput} aria-label="Elegir tu foto" tabIndex={-1} onChange={handlePhoto} />
          <Button variant="ghost" disabled={uploading} onClick={() => fileRef.current?.click()}>
            {uploading ? 'Subiendo…' : profile.avatarUrl ? 'Cambiar foto' : 'Subir una foto'}
          </Button>
        </div>

        <div className={styles.field}>
          <span className={styles.label} id="perfil-av-label">
            {profile.avatarUrl ? 'O elige un doodle' : 'Elige tu doodle'}
          </span>
          <div
            className={styles.avatars}
            role="radiogroup"
            aria-labelledby="perfil-av-label"
          >
            {AVATARS.map((avatar) => {
              const isSelected = avatarId === avatar.id
              return (
                <button
                  key={avatar.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  aria-label={avatar.name}
                  className={isSelected ? styles.avatarSelected : styles.avatar}
                  onClick={() => setAvatarId(avatar.id)}
                >
                  <svg
                    width="28"
                    height="28"
                    viewBox="0 0 40 40"
                    fill="none"
                    style={{ stroke: 'var(--text)' }}
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d={avatar.path} style={{ fill: avatar.fill }} />
                  </svg>
                </button>
              )
            })}
          </div>
        </div>

        <Input
          id="perfil-nombre"
          label="Nombre"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />

        {error ? (
          <span className={styles.error} role="alert">
            {error}
          </span>
        ) : null}
        {saved ? (
          <span className={styles.saved} role="status">
            Cambios guardados.
          </span>
        ) : null}

        <Button type="submit" disabled={submitting} className={styles.submit}>
          {submitting ? 'Guardando…' : 'Guardar cambios'}
        </Button>
      </form>

      <div className={styles.security}>
        <div className={styles.securityText}>
          <span className={styles.label}>Seguridad</span>
          <span className={styles.securityHint}>
            Cierra tu sesión en todos los dispositivos, incluido este.
          </span>
        </div>
        <Button
          variant="danger"
          disabled={revoking}
          onClick={handleRevokeAllSessions}
        >
          {revoking ? 'Cerrando…' : 'Cerrar todas las sesiones'}
        </Button>
      </div>
    </Card>
  )
}
