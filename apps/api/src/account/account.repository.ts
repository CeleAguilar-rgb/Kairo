import { Inject, Injectable } from '@nestjs/common'
import type { ColorTheme, ModuleId, ThemeIntensity, ThemePreference } from '@kairo/shared'
import { asc, eq, lt } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { DB } from '../common/db/db.module.js'
import { profiles } from '../db/schema/_shared.js'
import { loginCodes, userSections } from '../db/schema/account.js'

export type SectionRow = {
  section: ModuleId
  enabled: boolean
  position: number
}

@Injectable()
export class AccountRepository {
  constructor(@Inject(DB) private readonly db: PostgresJsDatabase) {}

  async findProfile(userId: string) {
    const [profile] = await this.db
      .select()
      .from(profiles)
      .where(eq(profiles.id, userId))
    return profile
  }

  async findSections(userId: string) {
    return this.db
      .select()
      .from(userSections)
      .where(eq(userSections.userId, userId))
      .orderBy(asc(userSections.position))
  }

  // profiles.id no tiene default: lo pone la API al completar la bienvenida
  // (_shared.ts). Primera vez => insert; si ya existe (p. ej. reabre
  // Bienvenida) => update.
  async upsertProfile(
    userId: string,
    data: { name: string; avatarPath: string; onboardedAt: Date },
  ) {
    await this.db
      .insert(profiles)
      .values({ id: userId, ...data })
      .onConflictDoUpdate({ target: profiles.id, set: data })
  }

  async updateProfile(
    userId: string,
    data: { name?: string; avatarPath?: string },
  ) {
    await this.db.update(profiles).set(data).where(eq(profiles.id, userId))
  }

  async updateTheme(userId: string, theme: ThemePreference) {
    await this.db.update(profiles).set({ theme, updatedAt: new Date() }).where(eq(profiles.id, userId))
  }

  async updateAppearance(userId: string, colorTheme: ColorTheme, themeIntensity: ThemeIntensity) {
    await this.db
      .update(profiles)
      .set({ colorTheme, themeIntensity, updatedAt: new Date() })
      .where(eq(profiles.id, userId))
  }

  // Reemplazo completo: la tabla es chica (una fila por módulo como máximo) y
  // tanto Bienvenida como "Mis secciones" siempre mandan la lista entera, no
  // cambios parciales. Transacción para no dejar al usuario sin filas a medias.
  async replaceSections(userId: string, rows: SectionRow[]) {
    await this.db.transaction(async (tx) => {
      await tx.delete(userSections).where(eq(userSections.userId, userId))
      if (rows.length > 0) {
        await tx
          .insert(userSections)
          .values(rows.map((row) => ({ userId, ...row })))
      }
    })
  }

  // Tarea programada (una vez al día): los códigos de login vencidos, de todas las personas. No llevan deleted_at.
  async deleteExpiredLoginCodes(before: Date): Promise<number> {
    const rows = await this.db.delete(loginCodes).where(lt(loginCodes.expiresAt, before)).returning({ id: loginCodes.id })
    return rows.length
  }
}
