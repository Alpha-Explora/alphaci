import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Patch,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';

import type {
  AuthMeResponse,
  PendingAccountResponse,
  UpdateProfileResponse,
} from '@alphaci/api-contracts';

import type { AppConfig } from '#kernel/config/app.config';
import { DevOnlyGuard } from '#kernel/auth/dev-only.guard';
import { DevQuickLoginGuard } from '#kernel/auth/dev-quick-login.guard';
import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import {
  SUBSCRIPTION_ACCESS,
  type SubscriptionAccessPort,
} from '#kernel/auth/subscription-access.port';
import { PlatformAdminAccessService } from '#modules/identity-access/admin/index.js';
import { AuthService } from '../application/auth.service';
import { unauthorized } from '#kernel/http/coded-errors';
import { QueryString } from '#kernel/http/query-string.decorator';
import { UpdateProfileDto } from './dto/update-profile.dto';

@Throttle({ default: { ttl: 60_000, limit: 10 } })
@Controller('auth')
export class AuthController {
  private readonly sessionCookieName: string;

  constructor(
    private readonly authService: AuthService,
    @Inject(SUBSCRIPTION_ACCESS)
    private readonly subscriptionService: SubscriptionAccessPort,
    private readonly platformAdminAccessService: PlatformAdminAccessService,
    private readonly configService: ConfigService,
  ) {
    this.sessionCookieName =
      this.configService.getOrThrow<AppConfig>('app').session.name;
  }

  @Get('github/start')
  async githubStart(
    @Req() req: Request,
    @Res() res: Response,
    @QueryString('returnTo') returnTo?: string,
  ) {
    const redirectUrl = await this.authService.startGitHubAuth(req, returnTo);
    return res.redirect(redirectUrl);
  }

  @SkipThrottle()
  @Get('github/callback')
  async githubCallback(
    @Req() req: Request,
    @Res() res: Response,
    @QueryString('code') code?: string,
    @QueryString('state') state?: string,
  ) {
    const redirectUrl = await this.authService.handleGitHubCallback(
      req,
      code,
      state,
    );
    return res.redirect(redirectUrl);
  }

  @UseGuards(DevQuickLoginGuard)
  @Post('dev/quick-login')
  async devQuickLogin(@Req() req: Request) {
    await this.authService.devQuickLogin(req);
    return { ok: true };
  }

  @SkipThrottle()
  @UseGuards(DevOnlyGuard)
  @Get('config-check')
  configCheck() {
    const cfg = this.configService.getOrThrow<AppConfig>('app');
    return {
      diagnosticBuildTag: 'enforced-org-diag-1',
      githubScope: cfg.github.scope || '(empty)',
      githubAppSlug: cfg.github.appSlug || '(empty)',
      githubClientId: cfg.github.clientId
        ? `${cfg.github.clientId.slice(0, 6)}…`
        : '(not set)',
      githubAppIdSet: Boolean(cfg.github.appId),
      githubAppPrivateKeySet: Boolean(cfg.github.appPrivateKey),
      githubEnforcedOrg: cfg.github.enforcedOrg || '(empty)',
      callbackUrl: cfg.github.callbackUrl || '(empty)',
      frontendUrl: cfg.frontendUrl || '(empty)',
      sessionDriver: cfg.session.storeDriver,
      sessionSecure: cfg.session.secure,
      databaseUrl: cfg.database.url ? 'set' : '(not set)',
      mockEnabled: cfg.subscription.mockEnabled,
      defaultPlan: cfg.subscription.defaultPlan,
    };
  }

  @SkipThrottle()
  @UseGuards(SessionAuthGuard)
  @Get('me')
  async me(@Req() req: Request): Promise<AuthMeResponse> {
    const user = await this.authService.getSessionUser(req);
    if (!user) {
      throw unauthorized('AUTHENTICATION_REQUIRED', 'Authentication required');
    }

    const { role: storedAppRole, source: appRoleSource } =
      await this.platformAdminAccessService.findAppRoleWithSource(user.id);
    const platformRole = await this.platformAdminAccessService.findRole(
      user.id,
    );
    const appRole = platformRole !== null ? 'admin' : storedAppRole;
    const specialAccess =
      await this.platformAdminAccessService.findSpecialAccess(user.id);

    return {
      authenticated: true,
      user,
      platformRole,
      appRole,
      appRoleSource,
      specialAccess,
      subscription: await Promise.resolve(
        this.subscriptionService.getForUser(user),
      ),
    };
  }

  @UseGuards(SessionAuthGuard)
  @Patch('profile')
  async updateProfile(
    @Req() req: Request,
    @Body() body: UpdateProfileDto,
  ): Promise<UpdateProfileResponse> {
    return { user: await this.authService.updateName(req, body.name) };
  }

  @UseGuards(SessionAuthGuard)
  @Post('onboarding/complete')
  async completeOnboarding(@Req() req: Request) {
    await this.authService.completeOnboarding(req);
    return { ok: true, onboardingCompleted: true };
  }

  @UseGuards(SessionAuthGuard)
  @Post('logout')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.authService.logout(req);
    res.clearCookie(this.sessionCookieName);

    return {
      ok: true,
    };
  }

  @UseGuards(SessionAuthGuard)
  @Delete('account')
  async deleteAccount(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const userId = req.session.user?.id ?? req.session.userId;
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }

    await this.authService.deleteAccount(req);
    res.clearCookie(this.sessionCookieName);

    return { ok: true, archived: true };
  }

  @SkipThrottle()
  @Get('account/pending')
  async getPendingArchivedAccount(
    @Req() req: Request,
  ): Promise<PendingAccountResponse> {
    return this.authService.getPendingArchivedAccount(req);
  }

  @Post('account/restore')
  async restoreArchivedAccount(@Req() req: Request) {
    if (!req.session.pendingArchived) {
      throw new UnauthorizedException(
        'No pending archived account in this session',
      );
    }

    await this.authService.restoreArchivedAccount(req);
    return { ok: true, restored: true };
  }

  @Post('account/start-fresh')
  async startFreshAccount(@Req() req: Request) {
    if (!req.session.pendingArchived) {
      throw new UnauthorizedException(
        'No pending archived account in this session',
      );
    }

    await this.authService.startFreshAccount(req);
    return { ok: true, created: true };
  }
}
