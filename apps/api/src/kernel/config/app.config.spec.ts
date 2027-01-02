import { appConfig } from '#kernel/config/app.config.js';

describe('appConfig factory', () => {
  const originalEnv = process.env;
  const validSessionSecret = 'a'.repeat(32);

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      SESSION_SECRET: validSessionSecret,
      HIERARCHY_GITHUB_SYNC_MODE: 'stub',
    };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('returns defaults when only the required session secret is set', () => {
    delete process.env['FRONTEND_URL'];
    delete process.env['GITHUB_CLIENT_ID'];
    delete process.env['SUBSCRIPTION_MOCK_ENABLED'];
    delete process.env['PROJECT_SYNC_SNAPSHOTS_ENABLED'];
    delete process.env['PROJECT_SYNC_LIVE_GITHUB_ENABLED'];
    delete process.env['PROJECT_SYNC_LIVE_PROVIDERS_ENABLED'];
    delete process.env['WORKFLOW_SETTINGS_PREVIEW_ENABLED'];
    delete process.env['WORKFLOW_UPDATE_PR_ENABLED'];
    delete process.env['MOBILE_BUILDS_ENABLED'];
    delete process.env['MULTIPLE_GITHUB_ORGANIZATIONS_ENABLED'];
    delete process.env['INSTANCE_OVERVIEW_ENABLED'];
    delete process.env['PROJECT_TARGET_MANAGEMENT_ENABLED'];
    delete process.env['CI_RUN_TRACKING_ENABLED'];
    delete process.env['CI_RUN_LIVE_GITHUB_ENABLED'];
    delete process.env['DEPLOYMENT_HISTORY_ENABLED'];
    delete process.env['DEPLOYMENT_HISTORY_LIVE_PROVIDERS_ENABLED'];
    delete process.env['DRIFT_DETECTION_ENABLED'];
    delete process.env['DRIFT_REPAIR_ENABLED'];
    delete process.env['DRIFT_LIVE_PROVIDER_CHECKS_ENABLED'];
    delete process.env['DRIFT_LIVE_REPAIR_ENABLED'];
    delete process.env['USAGE_QUOTAS_ENABLED'];
    delete process.env['WORKSPACES_ENABLED'];
    delete process.env['AUDIT_EVENTS_ENABLED'];
    delete process.env['NOTIFICATIONS_ENABLED'];
    delete process.env['SESSION_STORE_DRIVER'];
    delete process.env['ALPHACI_EDITION'];
    delete process.env['ALPHACI_BUILD_PROFILE'];

    const config = appConfig();

    expect(config.frontendUrl).toBe('http://localhost:3000');
    expect(config.auth.devQuickLoginEnabled).toBe(false);
    expect(config.github.clientId).toBe('');
    expect(config.session.secret).toBe(validSessionSecret);
    expect(config.subscription.mockEnabled).toBe(false);
    expect(config.projectSyncSnapshots.enabled).toBe(false);
    expect(config.projectSyncSnapshots.liveGithubEnabled).toBe(false);
    expect(config.projectSyncSnapshots.liveProvidersEnabled).toBe(false);
    expect(config.workflowSettingsPreview.enabled).toBe(false);
    expect(config.workflowUpdatePr.enabled).toBe(false);
    expect(config.mobileBuilds.enabled).toBe(false);
    expect(config.githubOrganizations.enabled).toBe(false);
    expect(config.instanceOverview.enabled).toBe(false);
    expect(config.projectTargetManagement.enabled).toBe(false);
    expect(config.ciRunTracking.enabled).toBe(false);
    expect(config.ciRunTracking.liveGithubEnabled).toBe(true);
    expect(config.deploymentHistory.enabled).toBe(true);
    expect(config.deploymentHistory.liveProvidersEnabled).toBe(true);
    expect(config.previewDeployments.enabled).toBe(true);
    expect(config.driftDetection.enabled).toBe(false);
    expect(config.driftRepair.enabled).toBe(false);
    expect(config.driftRepair.liveRepairEnabled).toBe(false);
    expect(config.driftLiveChecks.enabled).toBe(false);
    expect(config.usageQuotas.enabled).toBe(false);
    expect(config.workspaces.enabled).toBe(false);
    expect(config.auditEvents.enabled).toBe(false);
    expect(config.notifications.enabled).toBe(false);
    expect(config.session.storeDriver).toBe('memory');
    expect(config.composition.edition).toBe('enterprise');
    expect(config.composition.profile).toBe('enterprise');
  });

  it('enables Quick login only for development with an explicit flag', () => {
    process.env['NODE_ENV'] = 'development';
    process.env['DEV_QUICK_LOGIN'] = 'true';

    expect(appConfig().auth.devQuickLoginEnabled).toBe(true);
  });

  it('forces Quick login off outside development', () => {
    process.env['NODE_ENV'] = 'production';
    process.env['DEV_QUICK_LOGIN'] = 'true';

    expect(appConfig().auth.devQuickLoginEnabled).toBe(false);
  });

  it.each([
    ['saas', 'saas'],
    ['edu', 'edu'],
    ['enterprise', 'enterprise'],
  ] as const)('selects the %s composition edition', (raw, expected) => {
    process.env['ALPHACI_EDITION'] = raw;
    process.env['ALPHACI_BUILD_PROFILE'] =
      raw === 'enterprise' ? 'enterprise' : 'hosted';

    expect(appConfig().composition.edition).toBe(expected);
  });

  it('rejects an unknown composition edition instead of hiding misconfiguration', () => {
    process.env['ALPHACI_EDITION'] = 'unknown';

    expect(() => appConfig()).toThrow(/ALPHACI_EDITION/);
  });

  it.each([
    ['hosted', 'hosted'],
    ['enterprise', 'enterprise'],
  ] as const)('selects the %s build profile', (raw, expected) => {
    process.env['ALPHACI_BUILD_PROFILE'] = raw;
    process.env['ALPHACI_EDITION'] = raw === 'hosted' ? 'saas' : 'enterprise';

    expect(appConfig().composition.profile).toBe(expected);
  });

  it('defaults the build profile to enterprise', () => {
    delete process.env['ALPHACI_BUILD_PROFILE'];
    expect(appConfig().composition.profile).toBe('enterprise');
  });

  it('rejects an invalid build profile', () => {
    process.env['ALPHACI_BUILD_PROFILE'] = 'unknown';

    expect(() => appConfig()).toThrow(/ALPHACI_BUILD_PROFILE/);
  });

  it('rejects an Enterprise edition in the hosted build profile', () => {
    process.env['ALPHACI_BUILD_PROFILE'] = 'hosted';
    process.env['ALPHACI_EDITION'] = 'enterprise';

    expect(() => appConfig()).toThrow(/not allowed by build profile 'hosted'/);
  });

  it('reads environment variables when set', () => {
    process.env['FRONTEND_URL'] = 'https://app.example.com';
    process.env['GITHUB_CLIENT_ID'] = 'gh-id';
    process.env['DATABASE_CA_CERT'] =
      '-----BEGIN CERTIFICATE-----\\nabc\\n-----END CERTIFICATE-----';
    process.env['SUBSCRIPTION_MOCK_ENABLED'] = 'true';
    process.env['SESSION_STORE_DRIVER'] = 'postgres';
    process.env['SESSION_SECURE'] = 'true';

    const config = appConfig();

    expect(config.frontendUrl).toBe('https://app.example.com');
    expect(config.github.clientId).toBe('gh-id');
    expect(config.database.caCert).toBe(
      '-----BEGIN CERTIFICATE-----\\nabc\\n-----END CERTIFICATE-----',
    );
    expect(config.subscription.mockEnabled).toBe(true);
    expect(config.session.storeDriver).toBe('postgres');
    expect(config.session.secure).toBe(true);
  });

  it.each([
    ['unset', undefined, ''],
    ['empty', '', ''],
    ['whitespace only', '   ', ''],
    ['a custom org', 'My-Org', 'My-Org'],
    ['a padded custom org', '  My-Org  ', 'My-Org'],
    ['a variable reference', 'GITHUB_INTERNAL_ORG', 'Alpha-Explora'],
  ])(
    'resolves the enforced org from GITHUB_ENFORCED_ORG when it is %s',
    (_label, value, expected) => {
      process.env['GITHUB_INTERNAL_ORG'] = 'Alpha-Explora';
      if (value === undefined) {
        delete process.env['GITHUB_ENFORCED_ORG'];
      } else {
        process.env['GITHUB_ENFORCED_ORG'] = value;
      }

      const config = appConfig();

      expect(config.github.enforcedOrg).toBe(expected);
      delete process.env['GITHUB_ENFORCED_ORG'];
      delete process.env['GITHUB_INTERNAL_ORG'];
    },
  );

  it('parses SUBSCRIPTION_MOCK_MAP_JSON correctly', () => {
    process.env['SUBSCRIPTION_MOCK_MAP_JSON'] = JSON.stringify({
      testuser: 'pro',
    });

    const config = appConfig();
    expect(config.subscription.seededPlans).toEqual({ testuser: 'pro' });
  });

  it('falls back to empty seededPlans on malformed JSON', () => {
    process.env['SUBSCRIPTION_MOCK_MAP_JSON'] = 'not-valid-json';

    const config = appConfig();
    expect(config.subscription.seededPlans).toEqual({});
  });

  it('normalizes GITHUB_APP_PRIVATE_KEY newline escapes', () => {
    process.env['GITHUB_APP_PRIVATE_KEY'] = 'line1\\nline2';

    const config = appConfig();
    expect(config.github.appPrivateKey).toBe('line1\nline2');
  });

  it('ignores the retired GITHUB_APP and GITHUB_PRIVATE_KEY names', () => {
    delete process.env['GITHUB_APP_ID'];
    delete process.env['GITHUB_APP_PRIVATE_KEY'];
    process.env['GITHUB_APP'] = 'retired-app-id';
    process.env['GITHUB_PRIVATE_KEY'] = 'retired\\nkey';

    const config = appConfig();
    expect(config.github.appId).toBe('');
    expect(config.github.appPrivateKey).toBe('');
  });

  it('does not use the placeholder GitHub App slug in production', () => {
    process.env['NODE_ENV'] = 'production';
    delete process.env['GITHUB_APP_SLUG'];

    expect(appConfig().github.appSlug).toBe('');
  });

  describe('session cookie SameSite (SESSION_COOKIE_SAMESITE)', () => {
    beforeEach(() => {
      delete process.env['SESSION_COOKIE_SAMESITE'];
      delete process.env['SESSION_SECURE'];
    });

    it.each([
      ['true', 'none'],
      ['false', 'lax'],
    ])(
      'defaults by SESSION_SECURE=%s to %s (split-domain behaviour)',
      (secure, expected) => {
        process.env['SESSION_SECURE'] = secure;
        expect(appConfig().session.sameSite).toBe(expected);
      },
    );

    it('honours an explicit value, case-insensitively', () => {
      process.env['SESSION_SECURE'] = 'true';
      process.env['SESSION_COOKIE_SAMESITE'] = ' Lax ';
      expect(appConfig().session.sameSite).toBe('lax');
    });

    it('rejects an unknown value', () => {
      process.env['SESSION_COOKIE_SAMESITE'] = 'loose';
      expect(() => appConfig()).toThrow(
        /SESSION_COOKIE_SAMESITE must be one of/,
      );
    });

    it('rejects none without a secure cookie, which browsers drop', () => {
      process.env['SESSION_COOKIE_SAMESITE'] = 'none';
      expect(() => appConfig()).toThrow(/requires SESSION_SECURE=true/);
    });
  });

  describe('hierarchy GitHub sync mode', () => {
    it('has no default', () => {
      delete process.env['HIERARCHY_GITHUB_SYNC_MODE'];
      expect(() => appConfig()).toThrow(/HIERARCHY_GITHUB_SYNC_MODE/);
    });

    it('reads live and stub as set', () => {
      process.env['HIERARCHY_GITHUB_SYNC_MODE'] = 'live';
      expect(appConfig().hierarchy.githubSyncMode).toBe('live');
      process.env['HIERARCHY_GITHUB_SYNC_MODE'] = 'stub';
      expect(appConfig().hierarchy.githubSyncMode).toBe('stub');
    });
  });

  describe('member directory (MEMBER_DIRECTORY_*)', () => {
    beforeEach(() => {
      delete process.env['MEMBER_DIRECTORY_SOURCE'];
      delete process.env['MEMBER_DIRECTORY_ORG'];
      delete process.env['GITHUB_ENFORCED_ORG'];
    });

    it('defaults to the GitHub org this deployment already provisions into', () => {
      process.env['GITHUB_ENFORCED_ORG'] = 'Alpha-Explora';

      expect(appConfig().directory).toEqual({
        source: 'github_org',
        organization: 'Alpha-Explora',
      });
    });

    it('lets a deployment point its directory at another org', () => {
      process.env['GITHUB_ENFORCED_ORG'] = 'Alpha-Explora';
      process.env['MEMBER_DIRECTORY_ORG'] = ' st-peter-org ';

      expect(appConfig().directory.organization).toBe('st-peter-org');
    });

    it('selects the accounts source, case-insensitively', () => {
      process.env['MEMBER_DIRECTORY_SOURCE'] = 'Accounts';

      expect(appConfig().directory.source).toBe('accounts');
    });

    it('rejects an unknown source instead of widening the directory', () => {
      process.env['MEMBER_DIRECTORY_SOURCE'] = 'everyone';

      expect(() => appConfig()).toThrow(
        /MEMBER_DIRECTORY_SOURCE must be one of/,
      );
    });
  });

  describe('TRUST_PROXY_HOPS', () => {
    beforeEach(() => {
      delete process.env['TRUST_PROXY_HOPS'];
    });

    it("defaults to 1 (Render's edge only)", () => {
      expect(appConfig().trustProxyHops).toBe(1);
    });

    it('reads 2 for the Vercel rewrite bridge', () => {
      process.env['TRUST_PROXY_HOPS'] = '2';
      expect(appConfig().trustProxyHops).toBe(2);
    });

    it.each(['0', '-1', '1.5', 'two'])('rejects %s', (value) => {
      process.env['TRUST_PROXY_HOPS'] = value;
      expect(() => appConfig()).toThrow(
        /TRUST_PROXY_HOPS must be a positive integer/,
      );
    });
  });

  it('uses storeDriver memory when SESSION_STORE_DRIVER is not postgres', () => {
    process.env['SESSION_STORE_DRIVER'] = 'redis';

    const config = appConfig();
    expect(config.session.storeDriver).toBe('memory');
  });

  it('reads ALPHACI-managed Render owner id when set', () => {
    process.env['FLOWCI_RENDER_OWNER_ID'] = 'tea-configured';

    const config = appConfig();
    expect(config.envProvisioning.flowciManaged.renderOwnerId).toBe(
      'tea-configured',
    );
  });

  it('enables project sync snapshots when explicitly flagged', () => {
    process.env['PROJECT_SYNC_SNAPSHOTS_ENABLED'] = 'true';
    process.env['PROJECT_SYNC_LIVE_GITHUB_ENABLED'] = 'true';
    process.env['PROJECT_SYNC_LIVE_PROVIDERS_ENABLED'] = 'true';

    const config = appConfig();

    expect(config.projectSyncSnapshots.enabled).toBe(true);
    expect(config.projectSyncSnapshots.liveGithubEnabled).toBe(true);
    expect(config.projectSyncSnapshots.liveProvidersEnabled).toBe(true);
  });

  it('enables workflow settings preview when explicitly flagged', () => {
    process.env['WORKFLOW_SETTINGS_PREVIEW_ENABLED'] = 'true';

    const config = appConfig();

    expect(config.workflowSettingsPreview.enabled).toBe(true);
  });

  it('enables workflow update PR creation when explicitly flagged', () => {
    process.env['WORKFLOW_UPDATE_PR_ENABLED'] = 'true';

    const config = appConfig();

    expect(config.workflowUpdatePr.enabled).toBe(true);
  });

  it('enables mobile builds when explicitly flagged', () => {
    process.env['MOBILE_BUILDS_ENABLED'] = 'true';

    expect(appConfig().mobileBuilds.enabled).toBe(true);
  });

  it('enables more GitHub organizations when explicitly flagged', () => {
    process.env['MULTIPLE_GITHUB_ORGANIZATIONS_ENABLED'] = 'true';

    expect(appConfig().githubOrganizations.enabled).toBe(true);
  });

  it('enables the instance overview when explicitly flagged', () => {
    process.env['INSTANCE_OVERVIEW_ENABLED'] = 'true';

    expect(appConfig().instanceOverview.enabled).toBe(true);
  });

  it('enables project target management when explicitly flagged', () => {
    process.env['PROJECT_TARGET_MANAGEMENT_ENABLED'] = 'true';

    const config = appConfig();

    expect(config.projectTargetManagement.enabled).toBe(true);
  });

  it('enables CI run tracking flags when explicitly flagged', () => {
    process.env['CI_RUN_TRACKING_ENABLED'] = 'true';
    process.env['CI_RUN_LIVE_GITHUB_ENABLED'] = 'true';

    const config = appConfig();

    expect(config.ciRunTracking.enabled).toBe(true);
    expect(config.ciRunTracking.liveGithubEnabled).toBe(true);
  });

  it('enables deployment history flags when explicitly flagged', () => {
    process.env['DEPLOYMENT_HISTORY_ENABLED'] = 'true';
    process.env['DEPLOYMENT_HISTORY_LIVE_PROVIDERS_ENABLED'] = 'true';

    const config = appConfig();

    expect(config.deploymentHistory.enabled).toBe(true);
    expect(config.deploymentHistory.liveProvidersEnabled).toBe(true);
  });

  it('disables live-sync flags only when explicitly set to false', () => {
    process.env['CI_RUN_LIVE_GITHUB_ENABLED'] = 'false';
    process.env['DEPLOYMENT_HISTORY_LIVE_PROVIDERS_ENABLED'] = 'false';

    const config = appConfig();

    expect(config.ciRunTracking.liveGithubEnabled).toBe(false);
    expect(config.deploymentHistory.liveProvidersEnabled).toBe(false);
  });

  it('enables drift detection when explicitly flagged', () => {
    process.env['DRIFT_DETECTION_ENABLED'] = 'true';

    const config = appConfig();

    expect(config.driftDetection.enabled).toBe(true);
  });

  it('enables drift repair when explicitly flagged', () => {
    process.env['DRIFT_REPAIR_ENABLED'] = 'true';
    process.env['DRIFT_LIVE_REPAIR_ENABLED'] = 'true';
    process.env['DRIFT_LIVE_PROVIDER_CHECKS_ENABLED'] = 'true';

    const config = appConfig();

    expect(config.driftRepair.enabled).toBe(true);
    expect(config.driftRepair.liveRepairEnabled).toBe(true);
    expect(config.driftLiveChecks.enabled).toBe(true);
  });

  it('enables usage quotas when explicitly flagged', () => {
    process.env['USAGE_QUOTAS_ENABLED'] = 'true';

    const config = appConfig();

    expect(config.usageQuotas.enabled).toBe(true);
  });

  it('enables workspace audit and notification flags when explicitly flagged', () => {
    process.env['WORKSPACES_ENABLED'] = 'true';
    process.env['AUDIT_EVENTS_ENABLED'] = 'true';
    process.env['NOTIFICATIONS_ENABLED'] = 'true';

    const config = appConfig();

    expect(config.workspaces.enabled).toBe(true);
    expect(config.auditEvents.enabled).toBe(true);
    expect(config.notifications.enabled).toBe(true);
  });

  it('defaults archivedAccountRetentionDays to 30', () => {
    delete process.env['ARCHIVED_ACCOUNT_RETENTION_DAYS'];
    const config = appConfig();
    expect(config.archivedAccountRetentionDays).toBe(30);
  });

  it('reads ARCHIVED_ACCOUNT_RETENTION_DAYS from env', () => {
    process.env['ARCHIVED_ACCOUNT_RETENTION_DAYS'] = '60';
    const config = appConfig();
    expect(config.archivedAccountRetentionDays).toBe(60);
  });

  describe('database URL, deployment mode and storage driver', () => {
    beforeEach(() => {
      delete process.env['DATABASE_URL'];
      delete process.env['SUPABASE_DB_URL'];
      delete process.env['DATABASE_CA_CERT'];
      delete process.env['ALPHACI_DEPLOYMENT_MODE'];
      delete process.env['STORAGE_DRIVER'];
      delete process.env['SUPABASE_URL'];
      delete process.env['SUPABASE_SERVICE_ROLE_KEY'];
    });

    it('reads the database URL from DATABASE_URL', () => {
      process.env['DATABASE_URL'] = ' postgres://app@db:5432/alphaci ';

      expect(appConfig().database.url).toBe('postgres://app@db:5432/alphaci');
    });

    it('ignores the retired SUPABASE_DB_URL and SUPABASE_DB_CA_CERT names', () => {
      process.env['SUPABASE_DB_URL'] = 'postgres://legacy@db:5432/old';
      process.env['SUPABASE_DB_CA_CERT'] = 'retired-ca';

      const config = appConfig();
      expect(config.database.url).toBeUndefined();
      expect(config.database.caCert).toBeUndefined();
      delete process.env['SUPABASE_DB_CA_CERT'];
    });

    it('leaves the database URL undefined when DATABASE_URL is blank', () => {
      process.env['DATABASE_URL'] = '   ';
      expect(appConfig().database.url).toBeUndefined();
    });

    it('defaults to saas deployment mode and the postgres driver without Supabase', () => {
      const config = appConfig();

      expect(config.deploymentMode).toBe('saas');
      expect(config.storage.driver).toBe('postgres');
    });

    it('selects the supabase storage driver for SaaS with SUPABASE_URL set', () => {
      process.env['SUPABASE_URL'] = 'https://abc.supabase.co';
      process.env['SUPABASE_SERVICE_ROLE_KEY'] = 'service-role-key';

      expect(appConfig().storage.driver).toBe('supabase');
    });

    it('reports selfhosted deployment and postgres storage when self-hosted', () => {
      process.env['ALPHACI_DEPLOYMENT_MODE'] = 'selfhosted';
      process.env['SUPABASE_URL'] = 'https://abc.supabase.co';

      const config = appConfig();

      expect(config.deploymentMode).toBe('selfhosted');
      expect(config.storage.driver).toBe('postgres');
    });
  });
});
