import { Inject, Injectable } from '@nestjs/common';
import type {
  MobileBuildDownloadResponse,
  MobileBuildsResponse,
  MobileFramework,
  SetupMobileBuildsResponse,
} from '@alphaci/api-contracts';

import { QA_BRANCH, WORKING_BRANCH } from '#kernel/config/pipeline-branches';
import {
  conflict,
  forbidden,
  notFound,
  unprocessable,
} from '#kernel/http/coded-errors';
import {
  CI_PROJECT_PORT,
  type CiProjectPort,
} from '#kernel/ports/ci-project.port';
import {
  GITHUB_PROJECT_PORT,
  type GithubProjectPort,
} from '#kernel/ports/github.port';
import { canManageHosting } from '#kernel/rules/persona-access.rules';
import {
  detectMobileFramework,
  latestMobileRun,
  MOBILE_RELEASE_WORKFLOW,
  MOBILE_SETUP_BRANCH,
  MOBILE_TEMPLATES,
  MOBILE_WORKFLOW_PATH,
  newestBuilds,
  setupPullRequestBody,
} from '../../domain/mobile-builds.rules';
import {
  ProjectsRepository,
  type ProvisionedProjectRow,
} from '../../infrastructure/projects.repository';
import { ProjectGithubTokenResolver } from '../github-activity/project-github-token.resolver';
import { ProjectProvisioningApplicationService } from '../lifecycle/project-provisioning-application.service';
import {
  ALPHACI_API_URL,
  ALPHACI_REPORT_URL,
  ALPHACI_VALIDATE_URL,
} from '../workflows/staged-workflow/constants';

const CACHE_MS = 60_000;
const CACHE_ENTRIES = 200;

type MobileBuildsState = Omit<MobileBuildsResponse, 'canSetUp'>;

interface MobileCaller {
  userId: string;
  oauthToken: string | null;
}

interface MobileProject {
  row: ProvisionedProjectRow;
  owner: string;
  repo: string;
  token: string;
}

const NOT_MOBILE: MobileBuildsState = {
  framework: null,
  setup: 'missing',
  setupPullRequestNumber: null,
  builds: [],
  latestRun: null,
};

@Injectable()
export class MobileBuildsService {
  private readonly cache = new Map<
    string,
    { expiresAt: number; state: MobileBuildsState }
  >();

  constructor(
    private readonly projectsRepository: ProjectsRepository,
    private readonly tokens: ProjectGithubTokenResolver,
    private readonly provisioning: ProjectProvisioningApplicationService,
    @Inject(GITHUB_PROJECT_PORT)
    private readonly github: GithubProjectPort,
    @Inject(CI_PROJECT_PORT)
    private readonly ci: CiProjectPort,
  ) {}

  async list(
    projectId: string,
    caller: MobileCaller,
  ): Promise<MobileBuildsResponse> {
    const project = await this.load(projectId, caller);
    const [state, role] = await Promise.all([
      this.read(project),
      this.projectsRepository.findAppRole(caller.userId),
    ]);
    return { ...state, canSetUp: canManageHosting(role) };
  }

  async downloadLink(
    projectId: string,
    assetId: number,
    caller: MobileCaller,
  ): Promise<MobileBuildDownloadResponse> {
    const project = await this.load(projectId, caller);
    const { builds } = await this.read(project);
    const url = builds.some((build) => build.assetId === assetId)
      ? await this.github.releaseAssetUrl(
          project.token,
          project.row.repo_full_name,
          assetId,
        )
      : null;
    if (!url) {
      throw notFound(
        'MOBILE_BUILD_NOT_FOUND',
        'This build is no longer available. Reload the page for the newest one.',
      );
    }
    return { url };
  }

  async setUp(
    projectId: string,
    caller: MobileCaller,
  ): Promise<SetupMobileBuildsResponse> {
    const project = await this.load(projectId, caller);
    if (
      !canManageHosting(
        await this.projectsRepository.findAppRole(caller.userId),
      )
    ) {
      throw forbidden(
        'MOBILE_SETUP_ROLE_FORBIDDEN',
        'Only Developers and admins can set up mobile builds.',
      );
    }
    this.cache.delete(project.row.repo_full_name.toLowerCase());
    const state = await this.read(project);
    if (!state.framework) {
      throw conflict(
        'NOT_A_MOBILE_APP',
        'No Expo or React Native app was found in package.json at the root of this repository.',
      );
    }
    if (state.setupPullRequestNumber) {
      return { pullRequestNumber: state.setupPullRequestNumber };
    }
    if (state.setup === 'ready') {
      throw conflict(
        'MOBILE_BUILDS_ALREADY_SET_UP',
        'This repository already builds its mobile app.',
      );
    }
    if (project.row.status !== 'connected') {
      throw conflict(
        'PIPELINE_ALREADY_SET_UP',
        'This repository already has another AlphaCI pipeline. Import a repository without one to build a mobile app.',
      );
    }
    const pullRequestNumber = await this.openSetupPullRequest(
      project,
      state.framework,
    );
    this.cache.delete(project.row.repo_full_name.toLowerCase());
    return { pullRequestNumber };
  }

  private async load(
    projectId: string,
    caller: MobileCaller,
  ): Promise<MobileProject> {
    const row = await this.projectsRepository.findByIdAndUser(
      projectId,
      caller.userId,
    );
    const [owner, repo] = row?.repo_full_name.split('/') ?? [];
    if (!row || !owner || !repo) {
      throw notFound('PROJECT_NOT_FOUND', 'Project not found');
    }
    const token = await this.tokens.installationFirst(
      row.repo_full_name,
      caller.userId,
      caller.oauthToken,
    );
    if (!token) {
      throw conflict(
        'GITHUB_ACCESS_REQUIRED',
        'AlphaCI cannot read this repository on GitHub. Install the GitHub App on it first.',
      );
    }
    return { row, owner, repo, token };
  }

  private async read(project: MobileProject): Promise<MobileBuildsState> {
    const key = project.row.repo_full_name.toLowerCase();
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.state;
    const state = await this.fetchState(project);
    if (this.cache.size >= CACHE_ENTRIES) this.cache.clear();
    this.cache.set(key, { expiresAt: Date.now() + CACHE_MS, state });
    return state;
  }

  private async fetchState(project: MobileProject): Promise<MobileBuildsState> {
    const { owner, repo, token } = project;
    const { defaultBranch } = await this.github.getRepo(token, owner, repo);
    const framework = detectMobileFramework(
      await this.github.getFileContent(
        token,
        owner,
        repo,
        'package.json',
        defaultBranch || 'main',
      ),
    );
    if (!framework) return NOT_MOBILE;

    const fullName = project.row.repo_full_name;
    const [releases, latest, runs] = await Promise.all([
      this.github.listReleases(token, fullName),
      this.github.getLatestRelease(token, fullName),
      this.github.listWorkflowRuns(token, fullName, null, 50),
    ]);
    const builds = newestBuilds(latest ? [...releases, latest] : releases);
    const latestRun = latestMobileRun(runs);
    if (
      builds.length > 0 ||
      runs.some((run) => run.workflowPath === MOBILE_WORKFLOW_PATH)
    ) {
      return {
        framework,
        setup: 'ready',
        setupPullRequestNumber: null,
        builds,
        latestRun,
      };
    }
    return {
      framework,
      builds,
      latestRun: null,
      ...(await this.setupState(project)),
    };
  }

  private async setupState({
    row,
    owner,
    repo,
    token,
  }: MobileProject): Promise<
    Pick<MobileBuildsState, 'setup' | 'setupPullRequestNumber'>
  > {
    const [workflow, pullRequest] = await Promise.all([
      this.github.getFileContent(
        token,
        owner,
        repo,
        MOBILE_WORKFLOW_PATH,
        WORKING_BRANCH,
      ),
      this.github.findOpenPullRequest(
        token,
        row.repo_full_name,
        MOBILE_SETUP_BRANCH,
        WORKING_BRANCH,
      ),
    ]);
    if (workflow) return { setup: 'ready', setupPullRequestNumber: null };
    return pullRequest
      ? {
          setup: 'pull_request_open',
          setupPullRequestNumber: pullRequest.number,
        }
      : { setup: 'missing', setupPullRequestNumber: null };
  }

  private async openSetupPullRequest(
    { row, owner, repo, token }: MobileProject,
    framework: MobileFramework,
  ): Promise<number> {
    const templateId = MOBILE_TEMPLATES[framework];
    const { generatedYaml } = await this.provisioning.buildWorkflowYaml(
      templateId,
      row.service_name,
    );
    if (!generatedYaml.includes(MOBILE_RELEASE_WORKFLOW)) {
      throw conflict(
        'MOBILE_TEMPLATES_MISSING',
        'This AlphaCI was built without the mobile release templates. Build its API image with TEMPLATE_REPO_REF=internal-v1.',
      );
    }

    await this.ensureBranches(token, owner, repo);
    const { token: ciToken } = await this.ci.issueProjectToken(row.id);
    for (const [name, value] of [
      ['CI_TOKEN', ciToken],
      ['ALPHACI_TOKEN', ciToken],
      ['ALPHACI_REPORT_URL', ALPHACI_REPORT_URL],
      ['ALPHACI_API_URL', ALPHACI_API_URL],
    ] as const) {
      await this.github.setActionsSecretStrict(token, owner, repo, name, value);
    }
    await this.github.setActionsVariableStrict(
      token,
      owner,
      repo,
      'ALPHACI_VALIDATE_URL',
      ALPHACI_VALIDATE_URL,
    );

    const commit = await this.github.commitFilesToNewBranch(
      token,
      row.repo_full_name,
      {
        fromBranch: WORKING_BRANCH,
        newBranch: MOBILE_SETUP_BRANCH,
        replaceExisting: true,
        message: 'ci: build the Android app with AlphaCI',
        files: [{ path: MOBILE_WORKFLOW_PATH, content: generatedYaml }],
      },
    );
    if (!commit.committed) {
      throw unprocessable(
        'WORKFLOW_COMMIT_REFUSED',
        `GitHub refused the workflow commit: ${commit.message}`,
      );
    }
    await this.projectsRepository.markMobilePipeline(row.id, {
      templateId,
      projectTypeId: framework,
      workflowPath: MOBILE_WORKFLOW_PATH,
      commitSha: commit.commitSha,
    });
    const pullRequest = await this.github.createPullRequest(
      token,
      owner,
      repo,
      {
        title: 'Build the Android app with AlphaCI',
        head: MOBILE_SETUP_BRANCH,
        base: WORKING_BRANCH,
        body: setupPullRequestBody(framework),
      },
    );
    return pullRequest.number;
  }

  private async ensureBranches(
    token: string,
    owner: string,
    repo: string,
  ): Promise<void> {
    const { defaultBranch } = await this.github.getRepo(token, owner, repo);
    for (const branch of [WORKING_BRANCH, QA_BRANCH]) {
      if (!(await this.github.branchExists(token, owner, repo, branch))) {
        await this.github.createBranch(
          token,
          owner,
          repo,
          branch,
          defaultBranch || 'main',
        );
      }
    }
  }
}
