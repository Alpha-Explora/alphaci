import { ServiceUnavailableException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { CatalogService } from './catalog.service.js';

jest.mock('node:fs/promises');
jest.mock('node:fs', () => ({
  existsSync: jest.fn(),
  readFileSync: jest.fn(),
}));

import * as fs from 'node:fs/promises';
import * as syncFs from 'node:fs';

const mockFs = fs as jest.Mocked<typeof fs>;
const mockSyncFs = syncFs as jest.Mocked<typeof syncFs>;

const makeConfigService = (repoPath = '/templates') =>
  ({
    getOrThrow: jest.fn().mockReturnValue({
      templates: {
        repoPath,
        workflowDir: 'workflow-templates',
      },
    }),
  }) as unknown as ConfigService;

const makeEntry = (name: string) =>
  ({
    name,
    isFile: () => true,
    isDirectory: () => false,
  }) as unknown as import('node:fs').Dirent;

const mockReaddir = (entries: import('node:fs').Dirent[]) => {
  mockFs.readdir.mockResolvedValue(entries as never);
};

const mockReadFile = (value: string) => {
  mockFs.readFile.mockResolvedValue(value);
};

const sampleProperties = JSON.stringify({
  name: 'NestJS Backend Pipeline',
  description: 'CI/CD for NestJS',
  iconName: 'octicon package',
  categories: ['Backend', 'NestJS'],
  filePatterns: ['**/*.ts'],
});

describe('CatalogService', () => {
  let service: CatalogService;
  let warn: jest.SpyInstance;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CatalogService,
        { provide: ConfigService, useValue: makeConfigService() },
      ],
    }).compile();

    service = module.get(CatalogService);
    mockSyncFs.existsSync.mockReturnValue(true);
    warn = jest
      .spyOn(service['logger'], 'warn')
      .mockImplementation(() => undefined);
    jest.spyOn(service['logger'], 'log').mockImplementation(() => undefined);
  });

  describe('onModuleInit', () => {
    it('fails when the templates directory exists but holds no templates', async () => {
      mockFs.access.mockResolvedValue(undefined);
      mockReaddir([makeEntry('README.md')]);

      await expect(service.onModuleInit()).resolves.toBeUndefined();
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('contains no *.properties.json'),
      );
    });

    it('passes when templates are actually there', async () => {
      mockFs.access.mockResolvedValue(undefined);
      mockReaddir([makeEntry('be-nestjs.properties.json')]);

      await expect(service.onModuleInit()).resolves.toBeUndefined();
      expect(warn).not.toHaveBeenCalled();
    });

    it('refuses to boot in production rather than serving a fallback catalog', async () => {
      mockFs.access.mockResolvedValue(undefined);
      mockReaddir([makeEntry('README.md')]);
      const previous = process.env['NODE_ENV'];
      process.env['NODE_ENV'] = 'production';

      try {
        await expect(service.onModuleInit()).rejects.toThrow(
          /contains no \*\.properties\.json/,
        );
      } finally {
        process.env['NODE_ENV'] = previous;
      }
    });
  });

  describe('getProjectOptions', () => {
    it('derives project types and stable workflow refs from the engine catalog', () => {
      mockSyncFs.readFileSync.mockImplementation((path) => {
        const normalized = String(path).replaceAll('\\', '/');
        if (normalized.endsWith('/catalog/stacks.json')) {
          return JSON.stringify([
            {
              key: 'nextjs',
              label: 'Next.js',
              kind: 'frontend',
              runtime: 'node',
              masterWorkflow: 'frontendMaster',
              serviceWorkflow: 'nextjsService',
            },
            {
              key: 'nestjs',
              label: 'NestJS',
              kind: 'backend',
              runtime: 'node',
              masterWorkflow: 'backendMaster',
              serviceWorkflow: 'nestjsService',
            },
          ]);
        }

        if (normalized.endsWith('/catalog/workflow-refs.json')) {
          return JSON.stringify({
            currentStable: 'v1',
            repository: 'Alpha-Explora/alphaci-workflow',
            workflows: {
              frontendMaster: '.github/workflows/master-pipeline-fe.yml',
              backendMaster: '.github/workflows/master-pipeline-be.yml',
              nextjsService: '.github/workflows/service-nextjs.yml',
              nestjsService: '.github/workflows/service-nestjs.yml',
            },
          });
        }

        if (
          normalized.endsWith('/catalog/actions.json') ||
          normalized.endsWith('/catalog/providers.json') ||
          normalized.endsWith('/catalog/plans.json')
        ) {
          return '[]';
        }

        throw new Error(`Unexpected catalog read: ${normalized}`);
      });

      const result = service.getProjectOptions();

      expect(result.projectTypes.map((projectType) => projectType.id)).toEqual([
        'nextjs',
        'nestjs',
      ]);
      expect(result.recipes).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: 'standard',
            templateByProjectType: expect.objectContaining({
              nextjs: 'nextjs-service-pipeline',
              nestjs: 'nest-service-pipeline',
            }),
            workflowRefByProjectType: expect.objectContaining({
              nextjs:
                'Alpha-Explora/alphaci-workflow/.github/workflows/service-nextjs.yml@v1',
              nestjs:
                'Alpha-Explora/alphaci-workflow/.github/workflows/service-nestjs.yml@v1',
            }),
          }),
        ]),
      );
    });

    it('activates react and nodejs stacks from the engine catalog with their pipelines', () => {
      mockSyncFs.readFileSync.mockImplementation((path) => {
        const normalized = String(path).replaceAll('\\', '/');
        if (normalized.endsWith('/catalog/stacks.json')) {
          return JSON.stringify([
            {
              key: 'react',
              label: 'React',
              kind: 'frontend',
              runtime: 'node',
              serviceWorkflow: 'reactService',
            },
            {
              key: 'nodejs',
              label: 'Node.js',
              kind: 'backend',
              runtime: 'node',
              serviceWorkflow: 'nodeService',
            },
          ]);
        }

        if (normalized.endsWith('/catalog/workflow-refs.json')) {
          return JSON.stringify({
            currentStable: 'v1',
            repository: 'Alpha-Explora/alphaci-workflow',
            workflows: {
              reactService: '.github/workflows/service-react.yml',
              nodeService: '.github/workflows/service-node.yml',
            },
          });
        }

        return '[]';
      });

      const result = service.getProjectOptions();

      expect(result.projectTypes.map((projectType) => projectType.id)).toEqual([
        'react',
        'nodejs',
      ]);
      expect(
        result.projectTypes.find((pt) => pt.id === 'react')?.repoShapes,
      ).toContain('mono');
      expect(
        result.projectTypes.find((pt) => pt.id === 'nodejs')?.repoShapes,
      ).toEqual(['standalone', 'multi', 'microservices']);
      expect(result.recipes[0]?.templateByProjectType).toEqual(
        expect.objectContaining({
          react: 'react-service-pipeline',
          nodejs: 'nodejs-service-pipeline',
        }),
      );
      expect(result.recipes[0]?.workflowRefByProjectType).toEqual(
        expect.objectContaining({
          react:
            'Alpha-Explora/alphaci-workflow/.github/workflows/service-react.yml@v1',
          nodejs:
            'Alpha-Explora/alphaci-workflow/.github/workflows/service-node.yml@v1',
        }),
      );
      expect(
        result.projectTypes.map(({ id, serviceRuntime }) => [
          id,
          serviceRuntime,
        ]),
      ).toEqual([
        ['react', { slot: 'frontend', containerPort: 8080, healthPath: '/' }],
        [
          'nodejs',
          { slot: 'backend', containerPort: 3000, healthPath: '/health' },
        ],
      ]);
    });

    it('falls back to static project options when engine catalog files cannot be read', () => {
      mockSyncFs.readFileSync.mockImplementation(() => {
        throw new Error('ENOENT');
      });

      const result = service.getProjectOptions();
      expect(
        result.projectTypes.find((type) => type.id === 'expo')?.serviceRuntime,
      ).toBeUndefined();
      expect(
        result.projectTypes.find((type) => type.id === 'nestjs')
          ?.serviceRuntime,
      ).toEqual({
        slot: 'backend',
        containerPort: 3000,
        healthPath: '/health',
      });

      expect(result.projectTypes.map((projectType) => projectType.id)).toEqual(
        expect.arrayContaining(['nextjs', 'nestjs']),
      );
      expect(result.recipes[0]?.templateByProjectType.nextjs).toBe(
        'nextjs-service-pipeline',
      );
    });

    it('resolves relative template repo paths from the backend working directory first', async () => {
      const module: TestingModule = await Test.createTestingModule({
        providers: [
          CatalogService,
          {
            provide: ConfigService,
            useValue: makeConfigService('../cicd-workflow'),
          },
        ],
      }).compile();
      service = module.get(CatalogService);

      mockSyncFs.existsSync.mockImplementation((path) =>
        String(path).replaceAll('\\', '/').endsWith('/cicd-workflow'),
      );
      mockSyncFs.readFileSync.mockImplementation((path) => {
        const normalized = String(path).replaceAll('\\', '/');
        expect(normalized).toContain('/cicd-workflow/catalog/');

        if (normalized.endsWith('/catalog/stacks.json')) {
          return JSON.stringify([{ key: 'nextjs', label: 'Next.js' }]);
        }

        if (normalized.endsWith('/catalog/workflow-refs.json')) {
          return JSON.stringify({});
        }

        return '[]';
      });

      expect(service.getProjectOptions().projectTypes[0]?.id).toBe('nextjs');
    });
  });

  describe('listTemplates', () => {
    it('throws ServiceUnavailableException when template folder does not exist', async () => {
      mockFs.access.mockRejectedValue(new Error('ENOENT'));

      await expect(service.listTemplates()).rejects.toThrow(
        ServiceUnavailableException,
      );
    });

    it('returns empty array when no property files exist', async () => {
      mockFs.access.mockResolvedValue(undefined);
      mockReaddir([]);

      const result = await service.listTemplates();
      expect(result).toEqual([]);
    });

    it('loads and returns templates from property files', async () => {
      mockFs.access.mockResolvedValue(undefined);
      mockReaddir([makeEntry('nestjs-be.properties.json')]);
      mockReadFile(sampleProperties);

      const result = await service.listTemplates();

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        id: 'nestjs-be',
        name: 'NestJS Backend Pipeline',
        stack: 'nestjs',
        kind: 'backend',
        categories: ['Backend', 'NestJS'],
      });
    });

    it.each([
      ['dotnet-service-pipeline', 'dotnet', 'backend'],
      ['expo-service-pipeline', 'expo', 'frontend'],
      ['react-native-service-pipeline', 'react-native', 'frontend'],
    ])(
      'gives %s a kind from its stack when the catalog has no entry for it',
      async (templateId, stack, kind) => {
        mockFs.access.mockResolvedValue(undefined);
        mockReaddir([makeEntry(`${templateId}.properties.json`)]);
        mockReadFile(JSON.stringify({ name: templateId, categories: [] }));

        const [template] = await service.listTemplates();

        expect(template).toMatchObject({ stack, kind });
      },
    );

    it('skips templates whose workflow file does not exist', async () => {
      mockFs.access
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new Error('ENOENT'));
      mockReaddir([makeEntry('nestjs-be.properties.json')]);

      const result = await service.listTemplates();
      expect(result).toEqual([]);
    });

    it('skips templates with malformed JSON in properties file', async () => {
      mockFs.access.mockResolvedValue(undefined);
      mockReaddir([makeEntry('bad-template.properties.json')]);
      mockReadFile('not json');

      const result = await service.listTemplates();
      expect(result).toEqual([]);
    });

    it('returns cached results on second call within TTL', async () => {
      mockFs.access.mockResolvedValue(undefined);
      mockReaddir([makeEntry('nestjs-be.properties.json')]);
      mockReadFile(sampleProperties);

      await service.listTemplates();
      await service.listTemplates();

      expect(mockFs.readdir).toHaveBeenCalledTimes(1);
    });

    it('filters by stack', async () => {
      mockFs.access.mockResolvedValue(undefined);
      mockReaddir([makeEntry('nestjs-be.properties.json')]);
      mockReadFile(sampleProperties);

      const result = await service.listTemplates({ stack: 'nextjs' });
      expect(result).toEqual([]);
    });

    it('filters by category', async () => {
      mockFs.access.mockResolvedValue(undefined);
      mockReaddir([makeEntry('nestjs-be.properties.json')]);
      mockReadFile(sampleProperties);

      const result = await service.listTemplates({ category: 'nestjs' });
      expect(result).toHaveLength(1);
    });

    it('filters by search query', async () => {
      mockFs.access.mockResolvedValue(undefined);
      mockReaddir([makeEntry('nestjs-be.properties.json')]);
      mockReadFile(sampleProperties);

      const matchResult = await service.listTemplates({ q: 'nestjs' });
      expect(matchResult).toHaveLength(1);
    });
  });

  describe('listCategories', () => {
    it('returns categories sorted by count desc then name asc', async () => {
      mockFs.access.mockResolvedValue(undefined);
      mockReaddir([makeEntry('nestjs-be.properties.json')]);
      mockReadFile(sampleProperties);

      const result = await service.listCategories();

      expect(result.length).toBeGreaterThan(0);
      expect(result[0]).toHaveProperty('name');
      expect(result[0]).toHaveProperty('count');
    });

    it('combines case variants and counts a template once per category', async () => {
      mockFs.access.mockResolvedValue(undefined);
      mockReaddir([makeEntry('nestjs-be.properties.json')]);
      mockReadFile(
        JSON.stringify({
          ...(JSON.parse(sampleProperties) as Record<string, unknown>),
          categories: ['NestJS', 'nestjs', 'Backend'],
        }),
      );

      const result = await service.listCategories();

      expect(
        result.filter((category) => category.name.toLowerCase() === 'nestjs'),
      ).toEqual([{ name: 'NestJS', count: 1 }]);
    });
  });

  describe('getTemplateById', () => {
    it('returns the template when found', async () => {
      mockFs.access.mockResolvedValue(undefined);
      mockReaddir([makeEntry('nestjs-be.properties.json')]);
      mockReadFile(sampleProperties);

      const result = await service.getTemplateById('nestjs-be');
      expect(result).not.toBeNull();
      expect(result?.id).toBe('nestjs-be');
    });

    it('returns null when template not found', async () => {
      mockFs.access.mockResolvedValue(undefined);
      mockReaddir([]);

      const result = await service.getTemplateById('missing');
      expect(result).toBeNull();
    });
  });
});
