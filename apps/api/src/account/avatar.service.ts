import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import { AVATAR_IMAGE_MAX_BYTES, classifyProjectFile, type SignAvatarUploadInput, type UpdateProfileInput } from '@kairo/shared'
import { StorageService } from '../common/storage/storage.service.js'
import { AccountService } from './account.service.js'

// La foto de perfil se guarda en `avatarPath` como "storage:<ruta>" (un doodle es solo su id). El bucket es privado:
// al responder se firma una URL de corta duración. Va aparte de AccountService porque getMe() lo usan muchos módulos
// (la zona horaria) y no hace falta firmar nada para eso.
const STORAGE_PREFIX = 'storage:'

const storagePathOf = (avatarPath: string | null) => (avatarPath?.startsWith(STORAGE_PREFIX) ? avatarPath.slice(STORAGE_PREFIX.length) : null)

@Injectable()
export class AvatarService {
  constructor(
    @Inject(AccountService) private readonly accountService: AccountService,
    @Inject(StorageService) private readonly storage: StorageService,
  ) {}

  async getMe(userId: string) {
    return this.withAvatar(await this.accountService.getMe(userId))
  }

  // Elegir un doodle reemplaza la foto: su archivo se borra.
  async updateProfile(userId: string, input: UpdateProfileInput) {
    const { profile } = await this.accountService.getMe(userId)
    const me = await this.accountService.updateProfile(userId, input)
    const previous = storagePathOf(profile.avatarPath)
    if (previous && input.avatarPath) await this.storage.remove([previous])
    return this.withAvatar(me)
  }

  signUpload(userId: string, input: SignAvatarUploadInput) {
    if (classifyProjectFile(input.name) !== 'image') {
      throw new BadRequestException({ code: 'FILE_TYPE_NOT_ALLOWED', message: 'Elige una imagen (PNG, JPG, WEBP o GIF).' })
    }
    return this.storage.createSignedUploadUrl(this.storage.buildPath(userId, 'avatar', input.name))
  }

  // Ya se subió: solo vale una ruta de la propia persona, y se le pregunta a Storage qué hay de verdad ahí.
  async confirmUpload(userId: string, path: string) {
    const [owner, folder, file, ...rest] = path.split('/')
    if (owner !== userId || folder !== 'avatar' || !file || !/^[\w-]+(\.\w+)?$/.test(file) || rest.length > 0) {
      throw new NotFoundException({ code: 'UPLOAD_NOT_FOUND', message: 'No encontramos ese archivo.' })
    }
    const { profile } = await this.accountService.getMe(userId)
    const stored = await this.storage.confirmUpload(path)
    if (!stored.mime.startsWith('image/') || stored.sizeBytes > AVATAR_IMAGE_MAX_BYTES) {
      await this.storage.remove([path])
      throw new BadRequestException({ code: 'FILE_TYPE_NOT_ALLOWED', message: 'Elige una imagen de hasta 5 MB.' })
    }
    const previous = storagePathOf(profile.avatarPath)
    const me = await this.accountService.setAvatarPath(userId, `${STORAGE_PREFIX}${path}`)
    if (previous && previous !== path) await this.storage.remove([previous])
    return this.withAvatar(me)
  }

  // Si Storage falla, se pinta un doodle en vez de tumbar la página.
  private async withAvatar(me: Awaited<ReturnType<AccountService['getMe']>>) {
    const path = storagePathOf(me.profile.avatarPath)
    const avatarUrl = path ? ((await this.storage.createSignedDownloadUrls([path], 3600)).get(path) ?? null) : null
    return { ...me, profile: { ...me.profile, avatarUrl } }
  }
}
