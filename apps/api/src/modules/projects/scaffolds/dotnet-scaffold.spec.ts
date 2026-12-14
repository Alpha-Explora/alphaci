import {
  buildProjectScaffold,
  defaultIncludeDocker,
} from '../scaffold.builder';
import {
  toDotnetProjectName,
  toOpenApiPackageVersion,
  toTargetFramework,
} from './dotnet-scaffold';

const files = () =>
  buildProjectScaffold({
    serviceName: 'st-peter-api',
    stack: 'dotnet',
    includeDocker: true,
    runtimeVersion: '10.0.x',
  });

const contentOf = (path: string): string => {
  const file = files().find((candidate) => candidate.path === path);
  if (!file) throw new Error(`scaffold has no ${path}`);
  return file.content;
};

describe('dotnet scaffold', () => {
  it('names the project as a valid namespace', () => {
    expect(toDotnetProjectName('st-peter-api')).toBe('StPeterApi');
    expect(toDotnetProjectName('orders')).toBe('Orders');
    expect(toDotnetProjectName('2fa-service')).toBe('Svc2faService');
    expect(toDotnetProjectName('!!!')).toBe('Service');
  });

  it('derives the target framework from the declared SDK version', () => {
    expect(toTargetFramework('10.0.x')).toBe('net10.0');
    expect(toTargetFramework('9.0.x')).toBe('net9.0');
    expect(toTargetFramework('nonsense')).toBe('net10.0');
  });

  it('emits no package.json, so nothing mistakes it for a Node repo', () => {
    const paths = files().map((file) => file.path);

    expect(paths).not.toContain('package.json');
    expect(paths).not.toContain('tsconfig.json');
    expect(paths).toContain('StPeterApi.sln');
    expect(paths).toContain('global.json');
  });

  it('ships coverlet.collector, without which the pipeline reports no coverage', () => {
    expect(
      contentOf('tests/StPeterApi.Tests/StPeterApi.Tests.csproj'),
    ).toContain('coverlet.collector');
  });

  it('ships an .editorconfig, without which dotnet format checks almost nothing', () => {
    const editorconfig = contentOf('.editorconfig');

    expect(editorconfig).toContain('root = true');
    expect(editorconfig).toContain('[*.cs]');
  });

  it('exposes /health, which the production gate probes', () => {
    expect(contentOf('src/StPeterApi/Program.cs')).toContain('"/health"');
  });

  it('enables analyzers so a local build agrees with the strict CI build', () => {
    const csproj = contentOf('src/StPeterApi/StPeterApi.csproj');

    expect(csproj).toContain('<EnableNETAnalyzers>true</EnableNETAnalyzers>');
    expect(csproj).toContain('<TargetFramework>net10.0</TargetFramework>');
  });

  it('pins the SDK to the declared version', () => {
    expect(contentOf('global.json')).toContain('"version": "10.0.0"');
  });

  it('builds a runtime image, since render deploys a pushed image', () => {
    const dockerfile = contentOf('Dockerfile');

    expect(dockerfile).toContain('mcr.microsoft.com/dotnet/sdk:10.0');
    expect(dockerfile).toContain('mcr.microsoft.com/dotnet/aspnet:10.0');
    expect(dockerfile).toContain('ENTRYPOINT ["dotnet", "StPeterApi.dll"]');
  });

  it('includes Docker by default, like the other backend stacks', () => {
    expect(defaultIncludeDocker('dotnet')).toBe(true);
  });

  it('does not write a sonar-project.properties, which .NET cannot scan with', () => {
    const paths = files().map((file) => file.path);

    expect(paths).not.toContain('sonar-project.properties');
  });
});

describe('dotnet scaffold — the tools a test project needs to be a test project', () => {
  it('ships a substitute library, so a unit test can isolate a collaborator', () => {
    expect(
      contentOf('tests/StPeterApi.Tests/StPeterApi.Tests.csproj'),
    ).toContain('NSubstitute');
  });

  it('ships the architecture rules library', () => {
    expect(
      contentOf('tests/StPeterApi.Tests/StPeterApi.Tests.csproj'),
    ).toContain('NetArchTest.Rules');
  });

  it('writes an architecture test that asserts something real', () => {
    const test = contentOf('tests/StPeterApi.Tests/ArchitectureTests.cs');

    expect(test).toContain('NetArchTest.Rules');
    expect(test).toContain('ShouldNot()');
    expect(test).toContain('HaveDependencyOn("Microsoft.AspNetCore")');
    expect(test).toContain('Assert.True(');
  });

  it('names the architecture test after the project, not a fixed namespace', () => {
    const test = contentOf('tests/StPeterApi.Tests/ArchitectureTests.cs');

    expect(test).toContain('namespace StPeterApi.Tests;');
    expect(test).toContain(
      'const string DomainNamespace = "StPeterApi.Domain"',
    );
  });

  it('anchors the assembly on a domain type, not on Program', () => {
    const test = contentOf('tests/StPeterApi.Tests/ArchitectureTests.cs');

    expect(test).toContain('typeof(IServiceStatus).Assembly');
    expect(test).not.toContain('typeof(StPeterApi.Program)');
  });

  it('fails when the domain namespace is empty, rather than passing vacuously', () => {
    const test = contentOf('tests/StPeterApi.Tests/ArchitectureTests.cs');

    expect(test).toContain('Domain_Namespace_Is_Not_Empty');
    expect(test).toContain('Assert.NotEmpty(domainTypes)');
  });

  it('keeps the architecture test in the test project the pipeline runs', () => {
    const paths = files().map((file) => file.path);

    expect(paths).toContain('tests/StPeterApi.Tests/ArchitectureTests.cs');
  });
});

describe('dotnet scaffold — the seam both tools need to mean anything', () => {
  it('ships a domain type, so the architecture rule has something to check', () => {
    const paths = files().map((file) => file.path);

    expect(paths).toContain('src/StPeterApi/Domain/ServiceStatus.cs');
    expect(contentOf('src/StPeterApi/Domain/ServiceStatus.cs')).toContain(
      'namespace StPeterApi.Domain;',
    );
  });

  it('keeps the domain free of the framework the rule forbids', () => {
    const domain = contentOf('src/StPeterApi/Domain/ServiceStatus.cs');

    expect(domain).not.toContain('Microsoft.AspNetCore');
    expect(domain).not.toContain('using Microsoft');
  });

  it('registers the domain behind an interface, so it can be substituted', () => {
    const program = contentOf('src/StPeterApi/Program.cs');

    expect(program).toContain(
      'builder.Services.AddSingleton<IServiceStatus, ServiceStatus>();',
    );
    expect(program).toContain('using StPeterApi.Domain;');
  });

  it('makes the endpoint consult the domain rather than a literal', () => {
    const program = contentOf('src/StPeterApi/Program.cs');

    expect(program).toContain('status.CurrentStatus()');
    expect(program).not.toContain('new HealthResponse("ok"');
  });

  it('lets the deployed frontend call the API', () => {
    const program = contentOf('src/StPeterApi/Program.cs');

    expect(program).toContain('builder.Configuration["CORS_ORIGINS"]');
    expect(program).toContain('policy.WithOrigins(corsOrigins)');
    expect(program.indexOf('app.UseCors();')).toBeGreaterThan(
      program.indexOf('var app = builder.Build();'),
    );
    expect(program.indexOf('app.UseCors();')).toBeLessThan(
      program.indexOf('app.MapGet('),
    );
    expect(contentOf('.env.example')).toContain(
      'CORS_ORIGINS=http://localhost:3000',
    );
  });

  it('demonstrates substitution through the real DI container', () => {
    const test = contentOf('tests/StPeterApi.Tests/ServiceStatusTests.cs');

    expect(test).toContain('Substitute.For<IServiceStatus>()');
    expect(test).toContain('WithWebHostBuilder');
    expect(test).toContain('ConfigureTestServices');
    expect(test).toContain('status.Received(1).CurrentStatus()');
  });

  it('asserts the substitute actually changed the response', () => {
    const test = contentOf('tests/StPeterApi.Tests/ServiceStatusTests.cs');

    expect(test).toContain('Returns("degraded")');
    expect(test).toContain('Assert.Equal("degraded", body!.Status)');
  });
});

describe('dotnet scaffold — usings survive the strict format gate', () => {
  const usingsOf = (content: string): string[] =>
    content
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.startsWith('using ') && line.endsWith(';'))
      .map((line) => line.slice('using '.length, -1));

  const sortedTheWayFormatWants = (usings: string[]): string[] => {
    const isSystem = (name: string) =>
      name === 'System' || name.startsWith('System.');
    const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

    return [
      ...usings.filter(isSystem).sort(compare),
      ...usings.filter((name) => !isSystem(name)).sort(compare),
    ];
  };

  const csharpFiles = () => files().filter((file) => file.path.endsWith('.cs'));

  it('generates C# files to check, so this is not a vacuous pass', () => {
    expect(csharpFiles().length).toBeGreaterThanOrEqual(4);
  });

  it('orders every using directive the way dotnet format demands', () => {
    for (const file of csharpFiles()) {
      const usings = usingsOf(file.content);

      expect({ path: file.path, usings }).toEqual({
        path: file.path,
        usings: sortedTheWayFormatWants(usings),
      });
    }
  });

  it('puts the project namespace before Xunit, which is where it broke', () => {
    const architecture = contentOf(
      'tests/StPeterApi.Tests/ArchitectureTests.cs',
    );
    const usings = usingsOf(architecture);

    expect(usings.indexOf('StPeterApi.Domain')).toBeLessThan(
      usings.indexOf('Xunit'),
    );
  });

  it.each([
    ['alphatest', 'Alphatest'],
    ['zebra-api', 'ZebraApi'],
    ['st-peter-api', 'StPeterApi'],
  ])(
    'orders usings correctly for a project named %s',
    (serviceName, projectName) => {
      const generated = buildProjectScaffold({
        serviceName,
        stack: 'dotnet',
        includeDocker: false,
        runtimeVersion: '10.0.x',
      }).filter((file) => file.path.endsWith('.cs'));

      expect(generated.length).toBeGreaterThanOrEqual(4);

      for (const file of generated) {
        const usings = usingsOf(file.content);
        expect({ path: file.path, usings }).toEqual({
          path: file.path,
          usings: sortedTheWayFormatWants(usings),
        });
      }

      const architecture = generated.find((file) =>
        file.path.endsWith('ArchitectureTests.cs'),
      )!;
      expect(usingsOf(architecture.content)).toContain(`${projectName}.Domain`);
    },
  );
});

describe('dotnet scaffold — the OpenAPI document', () => {
  const program = () => contentOf('src/StPeterApi/Program.cs');
  const csproj = () => contentOf('src/StPeterApi/StPeterApi.csproj');

  it('generates the document at build time rather than serving it', () => {
    expect(csproj()).toContain('Microsoft.Extensions.ApiDescription.Server');
    expect(csproj()).toContain('<OpenApiDocumentsDirectory>');
  });

  it('ships document generation without Swagger UI', () => {
    expect(csproj()).toContain('Microsoft.AspNetCore.OpenApi');
    expect(csproj()).not.toContain('Swashbuckle');
    expect(program()).not.toContain('UseSwaggerUI');
    expect(program()).not.toContain('MapOpenApi');
  });

  it('declares a response shape for every endpoint', () => {
    const source = program();
    const endpoints = source
      .split('\n')
      .filter((line) => line.trim().startsWith('app.MapGet('));

    expect(endpoints.length).toBeGreaterThanOrEqual(2);
    expect(source).toContain(
      '.Produces<HealthResponse>(StatusCodes.Status200OK)',
    );
    const declarations = source
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.startsWith('.Produces<'));

    expect(declarations.length).toBe(endpoints.length);
  });

  it('keeps the generated document out of git but keeps appsettings in', () => {
    const ignore = contentOf('.gitignore');

    expect(ignore).toContain('src/*/[A-Z]*.json');
    expect(ignore.indexOf('!src/*/appsettings*.json')).toBeGreaterThan(
      ignore.indexOf('src/*/[A-Z]*.json'),
    );
  });
});

describe('dotnet scaffold — OpenAPI package versions track the framework', () => {
  const csprojFor = (runtimeVersion: string): string => {
    const files = buildProjectScaffold({
      serviceName: 'st-peter-api',
      stack: 'dotnet',
      includeDocker: true,
      runtimeVersion,
    });
    const file = files.find((candidate) =>
      candidate.path.endsWith('StPeterApi.csproj'),
    );
    return file!.content;
  };

  it.each([
    ['8.0.x', 'net8.0', '8.'],
    ['9.0.x', 'net9.0', '9.'],
    ['10.0.x', 'net10.0', '10.'],
  ])(
    'pins a %s-compatible package for %s',
    (runtimeVersion, framework, versionPrefix) => {
      const csproj = csprojFor(runtimeVersion);

      expect(csproj).toContain(
        `<TargetFramework>${framework}</TargetFramework>`,
      );

      const versions = [...csproj.matchAll(/OpenApi|ApiDescription\.Server/g)];
      expect(versions.length).toBeGreaterThanOrEqual(2);

      for (const match of csproj.matchAll(
        /Include="Microsoft\.(?:AspNetCore\.OpenApi|Extensions\.ApiDescription\.Server)" Version="([^"]+)"/g,
      )) {
        expect(match[1]!.startsWith(versionPrefix)).toBe(true);
      }
    },
  );

  it('floats within the band for a framework it has never heard of', () => {
    expect(toOpenApiPackageVersion('42.0.x')).toBe('42.0.*');
  });

  it('matches every declared package version to the framework major', () => {
    for (const runtimeVersion of ['8.0.x', '9.0.x', '10.0.x']) {
      const csproj = csprojFor(runtimeVersion);
      const framework = /<TargetFramework>net(\d+)\.0<\/TargetFramework>/.exec(
        csproj,
      );
      expect(framework).not.toBeNull();

      for (const match of csproj.matchAll(/Version="(\d+)\.[^"]*"/g)) {
        expect(match[1]).toBe(framework![1]);
      }
    }
  });
});
