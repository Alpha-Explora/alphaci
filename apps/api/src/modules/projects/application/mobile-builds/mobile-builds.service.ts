import { Inject, Injectable } from '@nestjs/common';
import type {
  MobileApp,
  MobileBuildDownloadResponse,
  MobileBuildsResponse,
  SetupMobileBuildsRequest,
  SetupMobileBuildsResponse,
} from '@alphaci/api-contracts';

import { QA_BRANCH, WORKING_BRANCH } from '#kernel/config/pipeline-branches';
import {
  conflict,
  forbidden,
  notFound,
  unavailable,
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
  appFilesToRead,
  appPathOf,
  checkMobileApp,
  exampleFileOf,
  npmLockfileOf,
  otherMobileWorkflows,
  packageFileOf,
  packageFiles,
  workflowFilesToRead,
} from '../../domain/mobile-app-check.rules';
import {
  detectMobileFramework,
  frameworkOfTemplate,
  hasMobileRun,
  isMobileTemplate,
  latestMobileRun,
  MOBILE_APP_PATH_VARIABLE,
  MOBILE_RELEASE_WORKFLOW,
  MOBILE_SETUP_BRANCH,
  MOBILE_TEMPLATES,
  MOBILE_WORKFLOW_PATH,
  newestBuilds,
  savedBuilds,
  setupPullRequestBody,
} from '../../domain/mobile-builds.rules';
import {
  lockfileProblem,
  named,
  parseNpmLockfile,
  publicPackages,
} from '../../domain/npm-lockfile.rules';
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
import {
  NPM_ADVISORIES_PORT,
  type NpmAdvisoriesPort,
} from './npm-advisories.port';

const CACHE_MS = 60_000;
const CACHE_ENTRIES = 200;
const MORE_BRANCHES_TO_SEARCH = 5;
const LIKELY_BRANCHES = [
  'develop',
  'development',
  'test',
  'staging',
  QA_BRANCH,
];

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

interface MobileScan {
  ref: string;
  branches: string[];
  paths: string[];
  complete: boolean;
  apps: Array<Pick<MobileApp, 'path' | 'framework'>>;
}

const NOT_MOBILE: MobileBuildsState = {
  framework: null,
  setup: 'missing',
  setupPullRequestNumber: null,
  sourceBranch: null,
  branches: [],
  apps: [],
  otherWorkflows: [],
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
    @Inject(NPM_ADVISORIES_PORT)
    private readonly advisories: NpmAdvisoriesPort,
  ) {}

  async list(
    projectId: string,
    caller: MobileCaller,
    branch?: string,
  ): Promise<MobileBuildsResponse> {
    const project = await this.load(projectId, caller);
    const [state, role] = await Promise.all([
      this.read(project, branch),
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
    const { builds, framework } = await this.read(project);
    const listed = (candidates: MobileBuildsState['builds']) =>
      candidates.some((build) => build.assetId === assetId);
    const known =
      listed(builds) ||
      (framework !== null &&
        listed(
          savedBuilds(
            await this.github.listReleases(
              project.token,
              project.row.repo_full_name,
            ),
          ),
        ));
    const url = known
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
    { appPath, sourceBranch }: SetupMobileBuildsRequest = {},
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
    if (
      project.row.status !== 'connected' &&
      !isMobileTemplate(project.row.template_id)
    ) {
      throw conflict(
        'PIPELINE_ALREADY_SET_UP',
        'This repository already has another AlphaCI pipeline. Import a repository without one to build a mobile app.',
      );
    }
    this.forget(project);
    const state = await this.read(project, sourceBranch);
    if (!state.framework) {
      throw conflict(
        'NOT_A_MOBILE_APP',
        'No Expo or React Native app was found on this branch.',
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
    const app =
      appPath === undefined && state.apps.length === 1
        ? state.apps[0]
        : state.apps.find((candidate) => candidate.path === appPath);
    if (!app) {
      throw conflict(
        'MOBILE_APP_NOT_FOUND',
        'Choose the folder of the app to build.',
      );
    }
    const pullRequestNumber = await this.openSetupPullRequest(
      project,
      app,
      state,
    );
    this.forget(project);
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

  private cacheKey(project: MobileProject, branch = ''): string {
    return `${project.row.repo_full_name.toLowerCase()} ${branch}`;
  }

  private forget(project: MobileProject): void {
    const prefix = this.cacheKey(project);
    for (const key of this.cache.keys()) {
      if (key.startsWith(prefix)) this.cache.delete(key);
    }
  }

  private async read(
    project: MobileProject,
    branch?: string,
  ): Promise<MobileBuildsState> {
    const key = this.cacheKey(project, branch);
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.state;
    const state = await this.fetchState(project, branch);
    if (this.cache.size >= CACHE_ENTRIES) this.cache.clear();
    this.cache.set(key, { expiresAt: Date.now() + CACHE_MS, state });
    return state;
  }

  private async fetchState(
    project: MobileProject,
    branch?: string,
  ): Promise<MobileBuildsState> {
    const { row, token } = project;
    const known = frameworkOfTemplate(row.template_id);
    if (row.status !== 'connected' && !known) return NOT_MOBILE;
    const scan = known ? null : await this.scan(project, branch);
    const framework = known ?? scan?.apps[0]?.framework ?? null;
    if (!framework) {
      return scan && branch !== undefined
        ? { ...NOT_MOBILE, sourceBranch: scan.ref, branches: scan.branches }
        : NOT_MOBILE;
    }

    const fullName = project.row.repo_full_name;
    const [releases, latest, runs] = await Promise.all([
      this.github.listReleases(token, fullName),
      this.github.getLatestRelease(token, fullName),
      this.github.listWorkflowRuns(token, fullName, null, 50),
    ]);
    const builds = newestBuilds(latest ? [...releases, latest] : releases);
    const latestRun = latestMobileRun(runs);
    if (builds.length > 0 || hasMobileRun(runs)) {
      return {
        ...NOT_MOBILE,
        framework,
        setup: 'ready',
        builds,
        latestRun,
      };
    }
    const setup = await this.setupState(project);
    return {
      ...NOT_MOBILE,
      framework,
      builds,
      ...setup,
      ...(setup.setup === 'missing'
        ? await this.inspect(
            project,
            scan ?? (await this.scan(project, branch)),
          )
        : {}),
    };
  }

  private async scan(
    project: MobileProject,
    requested?: string,
  ): Promise<MobileScan> {
    const { row, owner, repo, token } = project;
    const [{ defaultBranch }, hasWorkingBranch] = await Promise.all([
      this.github.getRepo(token, owner, repo),
      this.github.branchExists(token, owner, repo, WORKING_BRANCH),
    ]);
    if (hasWorkingBranch) {
      return this.scanBranch(project, WORKING_BRANCH, []);
    }
    const first = defaultBranch || 'main';
    const others = (await this.github.listBranches(token, row.repo_full_name))
      .map(({ name }) => name)
      .filter((name) => name !== first && name !== MOBILE_SETUP_BRANCH);
    const branches = [first, ...others];
    if (requested !== undefined) {
      if (!branches.includes(requested)) {
        throw notFound(
          'BRANCH_NOT_FOUND',
          'This branch no longer exists. Choose another one.',
        );
      }
      return this.scanBranch(project, requested, branches);
    }
    const start = await this.scanBranch(project, first, branches);
    if (start.apps.length > 0) return start;
    const likely = [
      ...LIKELY_BRANCHES.filter((name) => others.includes(name)),
      ...others.filter((name) => !LIKELY_BRANCHES.includes(name)),
    ].slice(0, MORE_BRANCHES_TO_SEARCH);
    for (const name of likely) {
      const scan = await this.scanBranch(project, name, branches);
      if (scan.apps.length > 0) return scan;
    }
    return start;
  }

  private async scanBranch(
    project: MobileProject,
    ref: string,
    branches: string[],
  ): Promise<MobileScan> {
    const tree = await this.github.listRepoPaths(
      project.token,
      project.row.repo_full_name,
      ref,
    );
    if (!tree.read) throw unavailable('GITHUB_READ_FAILED', tree.message);
    const packages = packageFiles(tree.paths);
    const contents = await this.readFiles(project, ref, packages);
    const apps = packages.flatMap((file) => {
      const framework = detectMobileFramework(contents[file] ?? null);
      return framework ? [{ path: appPathOf(file), framework }] : [];
    });
    return {
      ref,
      branches,
      paths: tree.paths,
      complete: !tree.truncated,
      apps,
    };
  }

  private async inspect(
    project: MobileProject,
    { ref, branches, paths, complete, apps }: MobileScan,
  ): Promise<
    Pick<
      MobileBuildsState,
      'sourceBranch' | 'branches' | 'apps' | 'otherWorkflows'
    >
  > {
    const files = await this.readFiles(project, ref, [
      ...new Set([
        ...apps.flatMap((app) => [
          ...appFilesToRead(app.path, paths),
          ...exampleFileOf(app.path, paths),
        ]),
        ...workflowFilesToRead(paths),
      ]),
    ]);
    const checked = await Promise.all(
      apps.map(async (app): Promise<MobileApp> => {
        const packages = await this.checkPackages(
          project,
          ref,
          app.path,
          paths,
        );
        const result = complete
          ? checkMobileApp(app, paths, files)
          : { ...app, problems: [], settings: [] };
        return {
          ...result,
          problems: [...result.problems, ...packages.problems],
          securityChecked: packages.securityChecked,
        };
      }),
    );
    return {
      sourceBranch: ref,
      branches,
      apps: checked,
      otherWorkflows: otherMobileWorkflows(files),
    };
  }

  private async checkPackages(
    project: MobileProject,
    ref: string,
    appPath: string,
    paths: readonly string[],
  ): Promise<Pick<MobileApp, 'problems' | 'securityChecked'>> {
    const file = npmLockfileOf(appPath, paths);
    if (!file) return { problems: [], securityChecked: false };
    const manifest = packageFileOf(appPath);
    const files = await this.readFiles(project, ref, [file, manifest]);
    const lockfile = parseNpmLockfile(files[file]);
    if (!lockfile) return { problems: [], securityChecked: false };
    const outdated = lockfileProblem(file, lockfile, files[manifest]);
    const blocking = await this.advisories.blockingPackages(
      publicPackages(lockfile),
    );
    return {
      problems: [
        ...(outdated ? [outdated] : []),
        ...(blocking && blocking.length > 0
          ? [
              `Update packages with high or critical security issues (${named(blocking)}). Run npm audit fix, or move to a newer Expo or React Native version.`,
            ]
          : []),
      ],
      securityChecked: blocking !== null,
    };
  }

  private async readFiles(
    { row, token }: MobileProject,
    ref: string,
    paths: readonly string[],
  ): Promise<Record<string, string | null>> {
    if (paths.length === 0) return {};
    const result = await this.github.readRepoFiles(
      token,
      row.repo_full_name,
      ref,
      paths,
    );
    if (!result.read) throw unavailable('GITHUB_READ_FAILED', result.message);
    return Object.fromEntries(
      Object.entries(result.files).map(([path, file]) => [path, file.content]),
    );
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
    app: MobileApp,
    { sourceBranch, otherWorkflows }: MobileBuildsState,
  ): Promise<number> {
    const templateId = MOBILE_TEMPLATES[app.framework];
    const { generatedYaml } = await this.provisioning.buildWorkflowYaml(
      templateId,
      row.service_name,
    );
    if (
      !generatedYaml.includes(MOBILE_RELEASE_WORKFLOW) ||
      !generatedYaml.includes(MOBILE_APP_PATH_VARIABLE)
    ) {
      throw conflict(
        'MOBILE_TEMPLATES_MISSING',
        'This AlphaCI was built without the mobile release templates. Build its API image with TEMPLATE_REPO_REF=internal-v1.',
      );
    }

    await this.ensureBranches(token, owner, repo, sourceBranch);
    const { token: ciToken } = await this.ci.issueProjectToken(row.id);
    for (const [name, value] of [
      ['CI_TOKEN', ciToken],
      ['ALPHACI_TOKEN', ciToken],
      ['ALPHACI_REPORT_URL', ALPHACI_REPORT_URL],
      ['ALPHACI_API_URL', ALPHACI_API_URL],
    ] as const) {
      await this.github.setActionsSecretStrict(token, owner, repo, name, value);
    }
    for (const [name, value] of [
      ['ALPHACI_VALIDATE_URL', ALPHACI_VALIDATE_URL],
      [MOBILE_APP_PATH_VARIABLE, app.path],
    ] as const) {
      await this.github.setActionsVariableStrict(
        token,
        owner,
        repo,
        name,
        value,
      );
    }

    const branchLeftOver = await this.github.branchExists(
      token,
      owner,
      repo,
      MOBILE_SETUP_BRANCH,
    );
    const commit = await this.github.commitFilesToNewBranch(
      token,
      row.repo_full_name,
      {
        fromBranch: branchLeftOver ? MOBILE_SETUP_BRANCH : WORKING_BRANCH,
        newBranch: MOBILE_SETUP_BRANCH,
        replaceExisting: branchLeftOver,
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
      projectTypeId: app.framework,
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
        body: setupPullRequestBody(app, otherWorkflows),
      },
    );
    return pullRequest.number;
  }

  private async ensureBranches(
    token: string,
    owner: string,
    repo: string,
    sourceBranch: string | null,
  ): Promise<void> {
    const { defaultBranch } = await this.github.getRepo(token, owner, repo);
    const source =
      sourceBranch && sourceBranch !== WORKING_BRANCH
        ? sourceBranch
        : defaultBranch || 'main';
    for (const branch of [WORKING_BRANCH, QA_BRANCH]) {
      if (!(await this.github.branchExists(token, owner, repo, branch))) {
        await this.github.createBranch(token, owner, repo, branch, source);
      }
    }
  }
}
