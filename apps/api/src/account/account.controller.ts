import { Body, Controller, Get, Inject, Patch, Post } from '@nestjs/common'
import {
  type CompleteOnboardingInput,
  completeOnboardingSchema,
  type ConfirmAvatarUploadInput,
  confirmAvatarUploadSchema,
  type SignAvatarUploadInput,
  signAvatarUploadSchema,
  type UpdateAppearanceInput,
  updateAppearanceSchema,
  type UpdateProfileInput,
  updateProfileSchema,
  type UpdateSectionsInput,
  updateSectionsSchema,
  type UpdateThemeInput,
  updateThemeSchema,
} from '@kairo/shared'
import { CurrentUser } from '../auth/current-user.decorator.js'
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js'
import { AccountService } from './account.service.js'
import { AvatarService } from './avatar.service.js'

@Controller('me')
export class AccountController {
  // @Inject() explícito: tsx/esbuild no siempre emite la metadata de tipos
  // que Nest usa para inyectar por tipo solo (docs/history/current.md,
  // Bloqueos; mismo caso que Reflector en auth/jwt.guard.ts).
  constructor(
    @Inject(AccountService) private readonly accountService: AccountService,
    @Inject(AvatarService) private readonly avatarService: AvatarService,
  ) {}

  @Get()
  getMe(@CurrentUser() userId: string) {
    return this.avatarService.getMe(userId)
  }

  @Patch()
  updateProfile(
    @CurrentUser() userId: string,
    @Body(new ZodValidationPipe(updateProfileSchema)) body: UpdateProfileInput,
  ) {
    return this.avatarService.updateProfile(userId, body)
  }

  // Subir la foto de perfil: se pide una URL firmada, se sube y se confirma.
  @Post('avatar/upload')
  signAvatar(@CurrentUser() userId: string, @Body(new ZodValidationPipe(signAvatarUploadSchema)) body: SignAvatarUploadInput) {
    return this.avatarService.signUpload(userId, body)
  }

  @Post('avatar')
  confirmAvatar(@CurrentUser() userId: string, @Body(new ZodValidationPipe(confirmAvatarUploadSchema)) body: ConfirmAvatarUploadInput) {
    return this.avatarService.confirmUpload(userId, body.path)
  }

  @Patch('theme')
  updateTheme(
    @CurrentUser() userId: string,
    @Body(new ZodValidationPipe(updateThemeSchema)) body: UpdateThemeInput,
  ) {
    return this.accountService.updateTheme(userId, body)
  }

  // Aparte de /me/theme: el modo (claro u oscuro) y el tema de color se eligen por separado.
  @Patch('appearance')
  updateAppearance(
    @CurrentUser() userId: string,
    @Body(new ZodValidationPipe(updateAppearanceSchema)) body: UpdateAppearanceInput,
  ) {
    return this.accountService.updateAppearance(userId, body)
  }

  @Post('onboarding')
  completeOnboarding(
    @CurrentUser() userId: string,
    @Body(new ZodValidationPipe(completeOnboardingSchema))
    body: CompleteOnboardingInput,
  ) {
    return this.accountService.completeOnboarding(userId, body)
  }

  @Patch('sections')
  updateSections(
    @CurrentUser() userId: string,
    @Body(new ZodValidationPipe(updateSectionsSchema))
    body: UpdateSectionsInput,
  ) {
    return this.accountService.updateSections(userId, body)
  }
}
