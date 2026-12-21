using System.Net;
using Domain.Users;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace WebApiRest.Tests.Frontend;

/// <summary>
/// In the container, the API also serves the compiled Angular application from its web root. These tests use a
/// temporary web root with a page and a versioned script, like the ones "ng build" writes.
/// </summary>
public sealed class FrontendHostingTests : IClassFixture<CitaDentApiFactory>, IDisposable
{
    private const string Page = "<!doctype html><title>CitaDent test page</title>";
    private const string Script = "/main-AB12CD34.js";

    private readonly CitaDentApiFactory _factory;
    private readonly WebApplicationFactory<Program> _withFrontend;
    private readonly string _webRoot = Directory.CreateTempSubdirectory("citadent-webroot-").FullName;

    public FrontendHostingTests(CitaDentApiFactory factory)
    {
        File.WriteAllText(Path.Combine(_webRoot, "index.html"), Page);
        File.WriteAllText(Path.Combine(_webRoot, Script.TrimStart('/')), "console.log('test');");
        File.WriteAllText(Path.Combine(_webRoot, "favicon.ico"), "icon");

        _factory = factory;
        _withFrontend = factory.WithWebHostBuilder(builder => builder.UseSetting(WebHostDefaults.WebRootKey, _webRoot));
    }

    public void Dispose()
    {
        _withFrontend.Dispose();
        Directory.Delete(_webRoot, recursive: true);
    }

    private HttpClient CreateClientWithToken()
    {
        var client = _withFrontend.CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new("Bearer", CitaDentApiFactory.IssueToken(UserRole.Admin));
        return client;
    }

    [Theory]
    [InlineData("/")]
    [InlineData("/index.html")]
    [InlineData("/agenda")]
    [InlineData("/agenda?day=2026-12-21")]
    [InlineData("/pacientes/0199a5b0-0000-7000-8000-000000000001")]
    [InlineData("/catalogos/odontologos/nuevo")]
    [InlineData("/apiario")]
    public async Task AnAngularRoute_WithoutToken_ReturnsThePage_AlwaysRevalidated(string url)
    {
        var response = await _withFrontend.CreateClient().GetAsync(url);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("text/html", response.Content.Headers.ContentType?.MediaType);
        Assert.Equal(Page, await response.Content.ReadAsStringAsync());
        Assert.Equal("no-cache", response.Headers.CacheControl?.ToString());
    }

    [Fact]
    public async Task AVersionedFile_WithoutToken_IsCachedForAYear()
    {
        var response = await _withFrontend.CreateClient().GetAsync(Script);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("text/javascript", response.Content.Headers.ContentType?.MediaType);
        Assert.Equal("public, max-age=31536000, immutable", response.Headers.GetValues("Cache-Control").Single());
    }

    [Fact]
    public async Task AFileWithoutVersion_IsAlwaysRevalidated()
    {
        var response = await _withFrontend.CreateClient().GetAsync("/favicon.ico");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("no-cache", response.Headers.CacheControl?.ToString());
    }

    [Theory]
    [InlineData("/api")]
    [InlineData("/api/does-not-exist")]
    [InlineData("/API/does-not-exist")]
    [InlineData("/missing-AB12CD34.js")]
    public async Task AnUnknownApiRouteOrFile_IsNeverThePage(string url)
    {
        var anonymous = await _withFrontend.CreateClient().GetAsync(url);
        var signedIn = await CreateClientWithToken().GetAsync(url);

        Assert.Equal(HttpStatusCode.Unauthorized, anonymous.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, signedIn.StatusCode);
        Assert.DoesNotContain("CitaDent test page", await signedIn.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task TheApi_KeepsWorkingAsBefore()
    {
        Assert.Equal(
            HttpStatusCode.Unauthorized, (await _withFrontend.CreateClient().GetAsync("/api/patients")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await CreateClientWithToken().GetAsync("/api/patients")).StatusCode);
        Assert.Equal(
            HttpStatusCode.MethodNotAllowed, (await CreateClientWithToken().DeleteAsync("/api/patients")).StatusCode);
        Assert.Equal("Healthy", await _withFrontend.CreateClient().GetStringAsync("/health"));
    }

    [Theory]
    [InlineData("/")]
    [InlineData("/agenda")]
    public async Task WithoutTheCompiledFrontend_ThereIsNoPage(string url)
    {
        Assert.Equal(HttpStatusCode.Unauthorized, (await _factory.CreateClient().GetAsync(url)).StatusCode);
        Assert.Equal(
            HttpStatusCode.NotFound, (await _factory.CreateClientWithToken(UserRole.Admin).GetAsync(url)).StatusCode);
    }
}
