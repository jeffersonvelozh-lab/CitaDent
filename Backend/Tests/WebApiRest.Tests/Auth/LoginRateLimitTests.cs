using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Options;
using WebApiRest.Security;

namespace WebApiRest.Tests.Auth;

/// <summary>
/// The limit of login attempts per client address. Each test starts its own API, so the counters start at zero,
/// configured as in Render: behind a proxy that writes the client's address in CF-Connecting-IP.
/// </summary>
public class LoginRateLimitTests(CitaDentApiFactory factory) : IClassFixture<CitaDentApiFactory>
{
    private const string LoginUrl = "/api/auth/login";
    private const string ClientIpHeader = "CF-Connecting-IP";
    private const string ClientIp = "203.0.113.10";
    private const int Limit = 2;

    private WebApplicationFactory<Program> StartApi(bool behindProxy = true, int permitLimit = Limit) =>
        factory.WithWebHostBuilder(builder =>
        {
            builder.UseSetting("LoginRateLimit:PermitLimit", permitLimit.ToString());
            // Long enough that no test sees the window end.
            builder.UseSetting("LoginRateLimit:WindowSeconds", "3600");

            if (behindProxy)
            {
                // What ASPNETCORE_FORWARDEDHEADERS_ENABLED=true sets.
                builder.UseSetting("ForwardedHeaders_Enabled", "true");
                builder.UseSetting(LoginRateLimiting.ClientIpHeaderKey, ClientIpHeader);
            }
        });

    private static async Task<HttpResponseMessage> LoginAsync(
        HttpClient client, string clientIp, string? forwardedFor = null, string password = "clave-incorrecta")
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, LoginUrl)
        {
            Content = JsonContent.Create(new { email = CitaDentApiFactory.ActiveEmail, password })
        };
        request.Headers.Add(ClientIpHeader, clientIp);

        if (forwardedFor is not null)
        {
            request.Headers.Add("X-Forwarded-For", forwardedFor);
        }

        return await client.SendAsync(request);
    }

    private static async Task UseUpTheLimitAsync(HttpClient client, string clientIp)
    {
        for (var attempt = 0; attempt < Limit; attempt++)
        {
            Assert.Equal(HttpStatusCode.Unauthorized, (await LoginAsync(client, clientIp)).StatusCode);
        }
    }

    [Fact]
    public async Task Login_OverTheLimit_Returns429EvenWithTheRightPassword()
    {
        await using var api = StartApi();
        var client = api.CreateClient();
        await UseUpTheLimitAsync(client, ClientIp);

        var response = await LoginAsync(client, ClientIp, password: CitaDentApiFactory.Password);

        Assert.Equal(HttpStatusCode.TooManyRequests, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        Assert.InRange(response.Headers.RetryAfter?.Delta ?? TimeSpan.Zero,
            TimeSpan.FromSeconds(1), TimeSpan.FromHours(1));

        using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal("TOO-MANY-ATTEMPTS", body.RootElement.GetProperty("code").GetString());
        Assert.Equal(429, body.RootElement.GetProperty("status").GetInt32());
    }

    [Fact]
    public async Task Login_CorrectAttemptsCountToo()
    {
        await using var api = StartApi();
        var client = api.CreateClient();

        for (var attempt = 0; attempt < Limit; attempt++)
        {
            var login = await LoginAsync(client, ClientIp, password: CitaDentApiFactory.Password);
            Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        }

        Assert.Equal(HttpStatusCode.TooManyRequests, (await LoginAsync(client, ClientIp)).StatusCode);
    }

    [Fact]
    public async Task Login_FromAnotherAddress_HasItsOwnLimit()
    {
        await using var api = StartApi();
        var client = api.CreateClient();
        await UseUpTheLimitAsync(client, ClientIp);
        Assert.Equal(HttpStatusCode.TooManyRequests, (await LoginAsync(client, ClientIp)).StatusCode);

        var response = await LoginAsync(client, "203.0.113.11", password: CitaDentApiFactory.Password);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task Login_FromTheSameIpv6Network_SharesTheLimit()
    {
        await using var api = StartApi();
        var client = api.CreateClient();
        await UseUpTheLimitAsync(client, "2001:db8:1:1::1");

        Assert.Equal(HttpStatusCode.TooManyRequests, (await LoginAsync(client, "2001:db8:1:1:ffff::2")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await LoginAsync(client, "2001:db8:1:2::1")).StatusCode);
    }

    [Fact]
    public async Task Login_WithAForgedXForwardedFor_DoesNotAvoidTheLimit()
    {
        await using var api = StartApi();
        var client = api.CreateClient();
        await UseUpTheLimitAsync(client, ClientIp);

        var response = await LoginAsync(client, ClientIp, forwardedFor: "198.51.100.7");

        Assert.Equal(HttpStatusCode.TooManyRequests, response.StatusCode);
    }

    [Fact]
    public async Task Login_WithoutAConfiguredProxy_IgnoresTheAddressHeaders()
    {
        await using var api = StartApi(behindProxy: false);
        var client = api.CreateClient();
        await UseUpTheLimitAsync(client, ClientIp);

        var response = await LoginAsync(client, "203.0.113.11", forwardedFor: "198.51.100.7");

        Assert.Equal(HttpStatusCode.TooManyRequests, response.StatusCode);
    }

    [Fact]
    public async Task OtherEndpoints_AreNotLimited()
    {
        await using var api = StartApi();
        var client = api.CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new("Bearer", CitaDentApiFactory.IssueToken(factory.ActiveUser));
        client.DefaultRequestHeaders.Add(ClientIpHeader, ClientIp);
        await client.PostAsJsonAsync(LoginUrl, new { });
        await client.PostAsJsonAsync(LoginUrl, new { });
        Assert.Equal(HttpStatusCode.TooManyRequests,
            (await client.PostAsJsonAsync(LoginUrl, new { })).StatusCode);

        for (var call = 0; call < Limit + 2; call++)
        {
            Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/chairs")).StatusCode);
        }
    }

    [Fact]
    public async Task AnInvalidLimit_StopsTheApiFromStarting()
    {
        await using var api = StartApi(permitLimit: 0);

        Assert.Throws<OptionsValidationException>(() => api.CreateClient());
    }

    [Theory]
    [InlineData(null, "unknown")]
    [InlineData("203.0.113.10", "203.0.113.10")]
    [InlineData("::ffff:203.0.113.10", "203.0.113.10")]
    [InlineData("2001:db8:1:1::1", "20010DB800010001/64")]
    public void PartitionKeyFor_GroupsTheAddress(string? address, string expected)
    {
        var parsed = address is null ? null : IPAddress.Parse(address);

        Assert.Equal(expected, LoginRateLimiting.PartitionKeyFor(parsed));
    }
}
