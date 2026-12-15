using Microsoft.AspNetCore.OpenApi;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.OpenApi;
using WebApiRest.OpenApi;

namespace WebApiRest.Tests.OpenApi;

/// <summary>
/// Checks that the OpenAPI document describes the JWT authentication. The document is read from the OpenAPI
/// service, because the tests run outside Development and /openapi/v1.json is only published there.
/// </summary>
public class OpenApiDocumentTests(CitaDentApiFactory factory) : IClassFixture<CitaDentApiFactory>
{
    private const string LoginPath = "/api/auth/login";

    [Fact]
    public async Task TheDocument_DeclaresTheBearerJwtScheme()
    {
        var document = await GetDocumentAsync();

        Assert.NotNull(document.Components?.SecuritySchemes);
        var scheme = Assert.Contains(BearerSecurityTransformer.SchemeName, document.Components.SecuritySchemes);
        Assert.Equal(SecuritySchemeType.Http, scheme.Type);
        Assert.Equal("bearer", scheme.Scheme);
        Assert.Equal("JWT", scheme.BearerFormat);
    }

    [Fact]
    public async Task SchedulingAnAppointment_RequiresTheBearerScheme()
    {
        var document = await GetDocumentAsync();

        var operation = GetOperation(document, "/api/appointments", HttpMethod.Post);

        Assert.True(RequiresBearer(operation));
    }

    [Fact]
    public async Task TheLogin_DoesNotRequireAToken()
    {
        var document = await GetDocumentAsync();

        var operation = GetOperation(document, LoginPath, HttpMethod.Post);

        Assert.False(RequiresBearer(operation));
    }

    [Fact]
    public async Task EveryApiOperationExceptTheLogin_RequiresTheBearerScheme()
    {
        var document = await GetDocumentAsync();

        var withoutToken = Operations(document)
            .Where(o => o.Path.StartsWith("/api/", StringComparison.Ordinal) && o.Path != LoginPath)
            .Where(o => !RequiresBearer(o.Operation))
            .Select(o => $"{o.Method} {o.Path}")
            .ToList();

        Assert.Empty(withoutToken);
    }

    [Theory]
    [InlineData("/api/appointments")]
    [InlineData("/api/appointments/availability")]
    [InlineData("/api/patients")]
    [InlineData("/api/dentists")]
    [InlineData("/api/chairs")]
    [InlineData("/api/procedures")]
    [InlineData("/api/schedule-blocks")]
    [InlineData("/api/users")]
    [InlineData(LoginPath)]
    public async Task TheDocument_ListsTheMainEndpoints(string path)
    {
        var document = await GetDocumentAsync();

        Assert.NotNull(document.Paths);
        Assert.Contains(path, document.Paths.Keys);
    }

    private async Task<OpenApiDocument> GetDocumentAsync()
    {
        var provider = factory.Services.GetRequiredKeyedService<IOpenApiDocumentProvider>("v1");
        return await provider.GetOpenApiDocumentAsync();
    }

    private static OpenApiOperation GetOperation(OpenApiDocument document, string path, HttpMethod method)
    {
        Assert.NotNull(document.Paths);
        var pathItem = Assert.Contains(path, document.Paths);
        Assert.NotNull(pathItem.Operations);
        return Assert.Contains(method, pathItem.Operations);
    }

    private static IEnumerable<(string Path, HttpMethod Method, OpenApiOperation Operation)> Operations(
        OpenApiDocument document) =>
        from path in document.Paths
        from operation in path.Value.Operations ?? []
        select (path.Key, operation.Key, operation.Value);

    private static bool RequiresBearer(OpenApiOperation operation) =>
        operation.Security is { } requirements
        && requirements.Any(r => r.Keys.Any(k => k.Reference.Id == BearerSecurityTransformer.SchemeName));
}
