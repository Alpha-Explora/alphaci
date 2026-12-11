import type { ScaffoldFile } from './scaffold-file';
import { SCAFFOLD_RUNTIME_CONTRACTS } from './service-runtime-contract';

const { containerPort: PORT, healthPath: HEALTH_PATH } =
  SCAFFOLD_RUNTIME_CONTRACTS.dotnet;

export function toDotnetProjectName(serviceName: string): string {
  const cleaned = serviceName
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');

  if (cleaned === '') return 'Service';
  return /^[0-9]/.test(cleaned) ? `Svc${cleaned}` : cleaned;
}

export function toOpenApiPackageVersion(runtimeVersion: string): string {
  const major = runtimeVersion.trim().split('.')[0];
  const pinned: Record<string, string> = {
    '8': '8.0.11',
    '9': '9.0.20',
    '10': '10.0.12',
  };

  if (major !== undefined && pinned[major] !== undefined) {
    return pinned[major];
  }

  return /^\d+$/.test(major ?? '') ? `${major}.0.*` : '10.0.*';
}

export function toTargetFramework(runtimeVersion: string): string {
  const major = runtimeVersion.trim().split('.')[0];
  return /^\d+$/.test(major ?? '') ? `net${major}.0` : 'net10.0';
}

function globalJson(runtimeVersion: string): string {
  const version = runtimeVersion.trim().replace(/\.x$/i, '.0');
  return `${JSON.stringify(
    {
      sdk: {
        version,
        rollForward: 'latestFeature',
      },
    },
    null,
    2,
  )}\n`;
}

function editorConfig(): string {
  return [
    'root = true',
    '',
    '[*]',
    'indent_style = space',
    'end_of_line = lf',
    'insert_final_newline = true',
    'charset = utf-8',
    '',
    '[*.cs]',
    'indent_size = 4',
    '',
    '# The pipeline runs `dotnet format --verify-no-changes` at warning severity',
    '# on uat and main, so anything raised here blocks a promotion. Keep this',
    '# file and the code it describes in agreement.',
    'dotnet_sort_system_directives_first = true',
    'csharp_new_line_before_open_brace = all',
    'dotnet_style_qualification_for_field = false:warning',
    'dotnet_style_predefined_type_for_locals_parameters_members = true:warning',
    'csharp_style_var_for_built_in_types = false:suggestion',
    '',
    '[*.{json,yml,yaml,csproj,sln,props}]',
    'indent_size = 2',
    '',
  ].join('\n');
}

function gitignore(): string {
  return [
    'bin/',
    'obj/',
    '',
    '# The OpenAPI document is written by the build, not by hand. Ignored so a',
    '# local build does not dirty the tree; CI builds and reads it from there,',
    '# which also means it can never drift from the code it describes.',
    '*.json.openapi',
    'src/*/[A-Z]*.json',
    '!src/*/appsettings*.json',
    'publish/',
    'TestResults/',
    'coverage/',
    '*.user',
    '.vs/',
    '.idea/',
    '.env',
    '.env.*',
    '!.env.example',
    '',
  ].join('\n');
}

function solution(projectName: string): string {
  return [
    'Microsoft Visual Studio Solution File, Format Version 12.00',
    '# Visual Studio Version 17',
    `Project("{9A19103F-16F7-4668-BE54-9A1E7A4F7556}") = "${projectName}", "src\\${projectName}\\${projectName}.csproj", "{11111111-1111-1111-1111-111111111111}"`,
    'EndProject',
    `Project("{9A19103F-16F7-4668-BE54-9A1E7A4F7556}") = "${projectName}.Tests", "tests\\${projectName}.Tests\\${projectName}.Tests.csproj", "{22222222-2222-2222-2222-222222222222}"`,
    'EndProject',
    'Global',
    '\tGlobalSection(SolutionConfigurationPlatforms) = preSolution',
    '\t\tDebug|Any CPU = Debug|Any CPU',
    '\t\tRelease|Any CPU = Release|Any CPU',
    '\tEndGlobalSection',
    '\tGlobalSection(ProjectConfigurationPlatforms) = postSolution',
    '\t\t{11111111-1111-1111-1111-111111111111}.Debug|Any CPU.ActiveCfg = Debug|Any CPU',
    '\t\t{11111111-1111-1111-1111-111111111111}.Debug|Any CPU.Build.0 = Debug|Any CPU',
    '\t\t{11111111-1111-1111-1111-111111111111}.Release|Any CPU.ActiveCfg = Release|Any CPU',
    '\t\t{11111111-1111-1111-1111-111111111111}.Release|Any CPU.Build.0 = Release|Any CPU',
    '\t\t{22222222-2222-2222-2222-222222222222}.Debug|Any CPU.ActiveCfg = Debug|Any CPU',
    '\t\t{22222222-2222-2222-2222-222222222222}.Debug|Any CPU.Build.0 = Debug|Any CPU',
    '\t\t{22222222-2222-2222-2222-222222222222}.Release|Any CPU.ActiveCfg = Release|Any CPU',
    '\t\t{22222222-2222-2222-2222-222222222222}.Release|Any CPU.Build.0 = Release|Any CPU',
    '\tEndGlobalSection',
    'EndGlobal',
    '',
  ].join('\n');
}

function appCsproj(targetFramework: string, openApiVersion: string): string {
  return [
    '<Project Sdk="Microsoft.NET.Sdk.Web">',
    '',
    '  <PropertyGroup>',
    `    <TargetFramework>${targetFramework}</TargetFramework>`,
    '    <Nullable>enable</Nullable>',
    '    <ImplicitUsings>enable</ImplicitUsings>',
    '    <!-- dotnet-analyze.yml builds with -warnaserror on uat and main, so',
    '         analyzers are enabled here to make local builds agree with CI. -->',
    '    <EnableNETAnalyzers>true</EnableNETAnalyzers>',
    '    <AnalysisLevel>latest</AnalysisLevel>',
    '    <!-- Write the OpenAPI document during build, into the project root.',
    '         A file rather than a served endpoint: the contract tests read it',
    '         from the build output, so a deployed service exposes nothing',
    '         extra to describe its own attack surface. -->',
    '    <OpenApiDocumentsDirectory>$(MSBuildProjectDirectory)</OpenApiDocumentsDirectory>',
    '  </PropertyGroup>',
    '',
    '  <ItemGroup>',
    '    <!-- Document generation only. Swagger UI is a separate package and is',
    '         deliberately absent: the schema is here to be TESTED against, not',
    '         published. -->',
    `    <PackageReference Include="Microsoft.AspNetCore.OpenApi" Version="${openApiVersion}" />`,
    '    <!-- Emits the document at build time so it exists as an artifact',
    '         without the app having to serve it. -->',
    `    <PackageReference Include="Microsoft.Extensions.ApiDescription.Server" Version="${openApiVersion}">`,
    '      <PrivateAssets>all</PrivateAssets>',
    '      <IncludeAssets>runtime; build; native; contentfiles; analyzers; buildtransitive</IncludeAssets>',
    '    </PackageReference>',
    '  </ItemGroup>',
    '',
    '</Project>',
    '',
  ].join('\n');
}

function testCsproj(projectName: string, targetFramework: string): string {
  return [
    '<Project Sdk="Microsoft.NET.Sdk">',
    '',
    '  <PropertyGroup>',
    `    <TargetFramework>${targetFramework}</TargetFramework>`,
    '    <Nullable>enable</Nullable>',
    '    <ImplicitUsings>enable</ImplicitUsings>',
    '    <IsPackable>false</IsPackable>',
    '  </PropertyGroup>',
    '',
    '  <ItemGroup>',
    '    <PackageReference Include="Microsoft.NET.Test.Sdk" Version="17.14.1" />',
    '    <PackageReference Include="xunit" Version="2.9.3" />',
    '    <PackageReference Include="xunit.runner.visualstudio" Version="3.1.0" />',
    '    <PackageReference Include="Microsoft.AspNetCore.Mvc.Testing" Version="9.0.0" />',
    '    <!-- Supplies the XPlat Code Coverage collector the pipeline runs with.',
    '         Without it the tests pass and report no coverage at all. -->',
    '    <PackageReference Include="coverlet.collector" Version="6.0.4" />',
    '    <!-- Without a substitute library there is no way to isolate a',
    '         collaborator, so every test reaches the real one and "unit test"',
    '         means integration test with extra steps. -->',
    '    <PackageReference Include="NSubstitute" Version="5.3.0" />',
    '    <!-- Layering assertions run as ordinary tests, so the architecture is',
    '         enforced by the same command as everything else rather than by a',
    '         separate tool nobody remembers to run. -->',
    '    <PackageReference Include="NetArchTest.Rules" Version="1.3.2" />',
    '  </ItemGroup>',
    '',
    '  <ItemGroup>',
    `    <ProjectReference Include="..\\..\\src\\${projectName}\\${projectName}.csproj" />`,
    '  </ItemGroup>',
    '',
    '</Project>',
    '',
  ].join('\n');
}

function serviceStatusCs(projectName: string): string {
  return [
    `namespace ${projectName}.Domain;`,
    '',
    '// Whether the service considers itself healthy is a decision, not a',
    '// transport concern, so it lives here and the endpoint asks for it.',
    '// This is also the seam a unit test substitutes.',
    'public interface IServiceStatus',
    '{',
    '    string CurrentStatus();',
    '}',
    '',
    'public sealed class ServiceStatus : IServiceStatus',
    '{',
    '    public string CurrentStatus() => "ok";',
    '}',
    '',
  ].join('\n');
}

function programCs(projectName: string, serviceName: string): string {
  return [
    `using ${projectName}.Domain;`,
    '',
    'var builder = WebApplication.CreateBuilder(args);',
    '',
    '// Registered as an interface so a test can replace it without replacing',
    '// the host. A concrete registration would leave nothing to substitute.',
    'builder.Services.AddSingleton<IServiceStatus, ServiceStatus>();',
    '',
    '// Describes the API so the contract tests have something to generate',
    '// from. Document only — Swagger UI is a separate package and is not',
    '// referenced, so nothing new is published by the running service.',
    'builder.Services.AddOpenApi();',
    '',
    '// A browser only lets a frontend on another origin call this API when that',
    '// origin is listed here. ALPHACI sets CORS_ORIGINS to the deployed',
    "// frontend's address on managed hosting; a local run falls back to the",
    '// frontend dev server.',
    'var corsOrigins = (builder.Configuration["CORS_ORIGINS"] ?? "http://localhost:3000")',
    "    .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);",
    'builder.Services.AddCors(options => options.AddDefaultPolicy(policy =>',
    '    policy.WithOrigins(corsOrigins).AllowAnyHeader().AllowAnyMethod()));',
    '',
    'var app = builder.Build();',
    '',
    'app.UseCors();',
    '',
    '// The production gate probes /health after a deployment, so this endpoint',
    '// is part of the pipeline contract rather than a convenience.',
    '// .Produces<T>() is what puts a response SHAPE in the document. Without',
    '// it the schema says an endpoint exists and nothing about what it',
    '// returns, and a contract test generated from that can only check the',
    '// status code — it would pass against an endpoint returning anything.',
    `app.MapGet("${HEALTH_PATH}", (IServiceStatus status) =>`,
    '    Results.Ok(new HealthResponse(status.CurrentStatus(), ServiceInfo.Name)))',
    '   .Produces<HealthResponse>(StatusCodes.Status200OK);',
    '',
    'app.MapGet("/", () => Results.Ok(new HealthResponse("ready", ServiceInfo.Name)))',
    '   .Produces<HealthResponse>(StatusCodes.Status200OK);',
    '',
    'app.Run();',
    '',
    `public record HealthResponse(string Status, string Service);`,
    '',
    'public static class ServiceInfo',
    '{',
    `    public const string Name = "${serviceName}";`,
    '}',
    '',
    '// Exposed so the test project can host the application in memory.',
    `public partial class Program;`,
    '',
  ].join('\n');
}

function appSettings(): string {
  return `${JSON.stringify(
    {
      Logging: {
        LogLevel: { Default: 'Information', 'Microsoft.AspNetCore': 'Warning' },
      },
      AllowedHosts: '*',
    },
    null,
    2,
  )}\n`;
}

function sortedUsings(namespaces: readonly string[]): string[] {
  const isSystem = (namespace: string): boolean =>
    namespace === 'System' || namespace.startsWith('System.');

  return [...namespaces]
    .sort((left, right) => {
      if (isSystem(left) !== isSystem(right)) {
        return isSystem(left) ? -1 : 1;
      }
      if (left === right) {
        return 0;
      }
      return left < right ? -1 : 1;
    })
    .map((namespace) => `using ${namespace};`);
}

function architectureTests(projectName: string): string {
  return [
    ...sortedUsings(['NetArchTest.Rules', `${projectName}.Domain`, 'Xunit']),
    '',
    `namespace ${projectName}.Tests;`,
    '',
    '// Asserted against the compiled assembly, so the rule holds for what was',
    '// actually built rather than for what the folder names suggest.',
    'public class ArchitectureTests',
    '{',
    `    private static readonly System.Reflection.Assembly Target =`,
    '        typeof(IServiceStatus).Assembly;',
    '',
    `    private const string DomainNamespace = "${projectName}.Domain";`,
    '',
    '    [Fact]',
    '    public void Domain_Namespace_Is_Not_Empty()',
    '    {',
    '        // NetArchTest reports success for a rule with nothing to check, so',
    '        // a renamed or emptied namespace would silently disable the rule',
    '        // below rather than fail. This is the guard for that.',
    '        var domainTypes = Types.InAssembly(Target)',
    '            .That()',
    '            .ResideInNamespace(DomainNamespace)',
    '            .GetTypes();',
    '',
    '        Assert.NotEmpty(domainTypes);',
    '    }',
    '',
    '    [Fact]',
    '    public void Domain_Should_Not_Depend_On_AspNetCore()',
    '    {',
    '        // A domain type that references the web framework cannot be reused',
    '        // outside a web host, and cannot be tested without one.',
    '        var result = Types.InAssembly(Target)',
    '            .That()',
    '            .ResideInNamespace(DomainNamespace)',
    '            .ShouldNot()',
    '            .HaveDependencyOn("Microsoft.AspNetCore")',
    '            .GetResult();',
    '',
    '        Assert.True(',
    '            result.IsSuccessful,',
    '            "Domain types must not depend on ASP.NET Core: " +',
    '                string.Join(", ", result.FailingTypeNames ?? []));',
    '    }',
    '}',
    '',
  ].join('\n');
}

function serviceStatusTests(projectName: string): string {
  return [
    ...sortedUsings([
      'System.Net.Http.Json',
      'Microsoft.AspNetCore.Mvc.Testing',
      'Microsoft.AspNetCore.TestHost',
      'Microsoft.Extensions.DependencyInjection',
      'NSubstitute',
      `${projectName}.Domain`,
      'Xunit',
    ]),
    '',
    `namespace ${projectName}.Tests;`,
    '',
    'public class ServiceStatusTests : IClassFixture<WebApplicationFactory<Program>>',
    '{',
    '    private readonly WebApplicationFactory<Program> _factory;',
    '',
    '    public ServiceStatusTests(WebApplicationFactory<Program> factory)',
    '    {',
    '        _factory = factory;',
    '    }',
    '',
    '    [Fact]',
    '    public async Task Health_Reports_What_The_Domain_Says()',
    '    {',
    '        // The substitute stands in for the real IServiceStatus, so this',
    '        // asserts the endpoint asks the domain rather than answering "ok"',
    '        // from a literal. A hard-coded endpoint would pass the other test',
    '        // and fail this one.',
    '        var status = Substitute.For<IServiceStatus>();',
    '        status.CurrentStatus().Returns("degraded");',
    '',
    '        // ConfigureTestServices runs AFTER the application registers its',
    '        // own services, and the last registration wins — which is what',
    '        // makes the substitute take effect without touching Program.cs.',
    '        var client = _factory',
    '            .WithWebHostBuilder(builder =>',
    '                builder.ConfigureTestServices(services =>',
    '                    services.AddSingleton(status)))',
    '            .CreateClient();',
    '',
    `        var body = await client.GetFromJsonAsync<HealthResponse>("${HEALTH_PATH}");`,
    '',
    '        Assert.NotNull(body);',
    '        Assert.Equal("degraded", body!.Status);',
    '        status.Received(1).CurrentStatus();',
    '    }',
    '}',
    '',
  ].join('\n');
}

function healthTests(projectName: string): string {
  return [
    ...sortedUsings([
      'System.Net',
      'System.Net.Http.Json',
      'Microsoft.AspNetCore.Mvc.Testing',
      'Xunit',
    ]),
    '',
    `namespace ${projectName}.Tests;`,
    '',
    '// Hosts the real application in memory rather than testing a stub, so the',
    '// coverage the pipeline measures reflects code that actually runs.',
    'public class HealthTests : IClassFixture<WebApplicationFactory<Program>>',
    '{',
    '    private readonly WebApplicationFactory<Program> _factory;',
    '',
    '    public HealthTests(WebApplicationFactory<Program> factory)',
    '    {',
    '        _factory = factory;',
    '    }',
    '',
    '    [Fact]',
    '    public async Task Health_ReturnsOk()',
    '    {',
    '        var client = _factory.CreateClient();',
    '',
    `        var response = await client.GetAsync("${HEALTH_PATH}");`,
    '',
    '        Assert.Equal(HttpStatusCode.OK, response.StatusCode);',
    '        var body = await response.Content.ReadFromJsonAsync<HealthResponse>();',
    '        Assert.NotNull(body);',
    '        Assert.Equal("ok", body!.Status);',
    '    }',
    '',
    '    [Fact]',
    '    public async Task Root_ReportsTheServiceName()',
    '    {',
    '        var client = _factory.CreateClient();',
    '',
    '        var body = await client.GetFromJsonAsync<HealthResponse>("/");',
    '',
    '        Assert.NotNull(body);',
    '        Assert.Equal(ServiceInfo.Name, body!.Service);',
    '    }',
    '}',
    '',
  ].join('\n');
}

const DOTNET_SDK_IMAGE = 'mcr.microsoft.com/dotnet/sdk';
const DOTNET_RUNTIME_IMAGE = 'mcr.microsoft.com/dotnet/aspnet';

function dockerfile(projectName: string, runtimeVersion: string): string {
  const tag = runtimeVersion.trim().replace(/\.x$/i, '');
  return [
    `FROM ${DOTNET_SDK_IMAGE}:${tag} AS build`,
    'WORKDIR /src',
    'COPY . .',
    'RUN dotnet restore',
    'RUN dotnet publish ' +
      `src/${projectName}/${projectName}.csproj ` +
      '--configuration Release --no-restore --output /app/publish',
    '',
    `FROM ${DOTNET_RUNTIME_IMAGE}:${tag} AS runtime`,
    'WORKDIR /app',
    `ENV ASPNETCORE_URLS=http://+:${PORT}`,
    `EXPOSE ${PORT}`,
    'USER root',
    'RUN apt-get update && apt-get upgrade -y --no-install-recommends && rm -rf /var/lib/apt/lists/*',
    '# Runs unprivileged; the base image ships this user for exactly this.',
    'USER $APP_UID',
    'COPY --from=build /app/publish .',
    `ENTRYPOINT ["dotnet", "${projectName}.dll"]`,
    '',
  ].join('\n');
}

function dockerignore(): string {
  return [
    'bin/',
    'obj/',
    'publish/',
    'TestResults/',
    'coverage/',
    '.git/',
    '.github/',
    '.vs/',
    '.idea/',
    '**/.env',
    '**/.env.*',
    '',
  ].join('\n');
}

function readmeEnvExample(): string {
  return [
    '# Copy to .env for local runs. Never commit the copy: the pipeline’s env',
    '# guard fails any pull request that adds one.',
    'ASPNETCORE_ENVIRONMENT=Development',
    `ASPNETCORE_URLS=http://localhost:${PORT}`,
    '',
    '# Origins allowed to call this API from a browser, comma-separated. On',
    "# managed hosting ALPHACI sets this to the deployed frontend's address.",
    'CORS_ORIGINS=http://localhost:3000',
    '',
  ].join('\n');
}

export interface DotnetScaffoldOptions {
  serviceName: string;
  runtimeVersion: string;
  includeDocker: boolean;
}

function brunoCollection(serviceName: string): string {
  return [
    '{',
    '  "version": "1",',
    `  "name": "${serviceName}",`,
    '  "type": "collection"',
    '}',
    '',
  ].join('\n');
}

function brunoHealthRequest(serviceName: string): string {
  return [
    'meta {',
    '  name: Health',
    '  type: http',
    '  seq: 1',
    '}',
    '',
    'get {',
    `  url: {{BASE_URL}}${HEALTH_PATH}`,
    '}',
    '',
    'assert {',
    '  res.status: eq 200',
    '  res.body.status: eq ok',
    '}',
    '',
    'tests {',
    '  test("reports the service it is", function() {',
    `    expect(res.body.service).to.equal("${serviceName}");`,
    '  });',
    '',
    '  // A deployment answering at all is not the same as the right one',
    '  // answering. Without this, a stale service on the same URL passes.',
    '  test("answers as json", function() {',
    '    expect(res.headers["content-type"]).to.contain("application/json");',
    '  });',
    '}',
    '',
  ].join('\n');
}

function brunoRootRequest(): string {
  return [
    'meta {',
    '  name: Root',
    '  type: http',
    '  seq: 2',
    '}',
    '',
    'get {',
    '  url: {{BASE_URL}}/',
    '}',
    '',
    'assert {',
    '  res.status: eq 200',
    '  res.body.status: eq ready',
    '}',
    '',
  ].join('\n');
}

export function buildDotnetStandaloneScaffold(
  options: DotnetScaffoldOptions,
): ScaffoldFile[] {
  const { serviceName, runtimeVersion, includeDocker } = options;
  const projectName = toDotnetProjectName(serviceName);
  const targetFramework = toTargetFramework(runtimeVersion);
  const openApiVersion = toOpenApiPackageVersion(runtimeVersion);

  const files: ScaffoldFile[] = [
    { path: '.gitignore', content: gitignore() },
    { path: '.editorconfig', content: editorConfig() },
    { path: 'global.json', content: globalJson(runtimeVersion) },
    { path: `${projectName}.sln`, content: solution(projectName) },
    {
      path: `src/${projectName}/${projectName}.csproj`,
      content: appCsproj(targetFramework, openApiVersion),
    },
    {
      path: `src/${projectName}/Program.cs`,
      content: programCs(projectName, serviceName),
    },
    {
      path: `src/${projectName}/Domain/ServiceStatus.cs`,
      content: serviceStatusCs(projectName),
    },
    {
      path: `src/${projectName}/appsettings.json`,
      content: appSettings(),
    },
    {
      path: `tests/${projectName}.Tests/${projectName}.Tests.csproj`,
      content: testCsproj(projectName, targetFramework),
    },
    {
      path: `tests/${projectName}.Tests/HealthTests.cs`,
      content: healthTests(projectName),
    },
    {
      path: `tests/${projectName}.Tests/ArchitectureTests.cs`,
      content: architectureTests(projectName),
    },
    {
      path: `tests/${projectName}.Tests/ServiceStatusTests.cs`,
      content: serviceStatusTests(projectName),
    },
    { path: '.env.example', content: readmeEnvExample() },
    { path: 'tests/api/bruno.json', content: brunoCollection(serviceName) },
    {
      path: 'tests/api/smoke/health.bru',
      content: brunoHealthRequest(serviceName),
    },
    { path: 'tests/api/smoke/root.bru', content: brunoRootRequest() },
  ];

  if (includeDocker) {
    files.push(
      {
        path: 'Dockerfile',
        content: dockerfile(projectName, runtimeVersion),
      },
      { path: '.dockerignore', content: dockerignore() },
    );
  }

  return files;
}
