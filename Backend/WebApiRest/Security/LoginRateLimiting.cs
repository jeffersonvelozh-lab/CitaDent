using System.ComponentModel.DataAnnotations;
using System.Globalization;
using System.Net;
using System.Net.Sockets;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Options;
using WebApiRest.Errors;

namespace WebApiRest.Security;

/// <summary>How many login attempts one address may make in each window of time.</summary>
public sealed class LoginRateLimitOptions
{
    public const string SectionName = "LoginRateLimit";

    [Range(1, int.MaxValue)]
    public int PermitLimit { get; init; }

    [Range(1, 86_400)]
    public int WindowSeconds { get; init; }
}

/// <summary>
/// Limits the login attempts per client address. Every attempt counts, even a correct one, because the limit is
/// checked before the password. The counters live in memory: a restart clears them.
/// </summary>
public static class LoginRateLimiting
{
    public const string PolicyName = "login";

    /// <summary>
    /// The header with the client's address, for a host whose last X-Forwarded-For value is one of its own proxies.
    /// It is only read when ASPNETCORE_FORWARDEDHEADERS_ENABLED is true. Name only a header that the proxy always
    /// overwrites: otherwise a client could write it and choose its own address.
    /// </summary>
    public const string ClientIpHeaderKey = "ForwardedHeaders:ClientIpHeader";

    private const int Ipv6NetworkBytes = 8;

    public static IServiceCollection AddLoginRateLimiting(
        this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<LoginRateLimitOptions>()
            .Bind(configuration.GetSection(LoginRateLimitOptions.SectionName))
            .ValidateDataAnnotations()
            .ValidateOnStart();

        services.Configure<ForwardedHeadersOptions>(options =>
        {
            var header = configuration[ClientIpHeaderKey];

            if (!string.IsNullOrWhiteSpace(header))
            {
                options.ForwardedForHeaderName = header;
            }
        });

        return services.AddRateLimiter(options =>
        {
            options.AddPolicy(PolicyName, CreatePartition);
            options.OnRejected = RejectAsync;
        });
    }

    /// <summary>
    /// The address the attempts are counted under. A home or office gets a whole IPv6 /64 network, so its addresses
    /// count as one; otherwise changing address inside it would avoid the limit.
    /// </summary>
    public static string PartitionKeyFor(IPAddress? address)
    {
        if (address is null)
        {
            return "unknown";
        }

        if (address.IsIPv4MappedToIPv6)
        {
            address = address.MapToIPv4();
        }

        return address.AddressFamily == AddressFamily.InterNetworkV6
            ? $"{Convert.ToHexString(address.GetAddressBytes(), 0, Ipv6NetworkBytes)}/64"
            : address.ToString();
    }

    private static RateLimitPartition<string> CreatePartition(HttpContext context)
    {
        var settings = context.RequestServices.GetRequiredService<IOptions<LoginRateLimitOptions>>().Value;

        return RateLimitPartition.GetFixedWindowLimiter(
            PartitionKeyFor(context.Connection.RemoteIpAddress),
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = settings.PermitLimit,
                Window = TimeSpan.FromSeconds(settings.WindowSeconds),
                QueueLimit = 0
            });
    }

    private static async ValueTask RejectAsync(OnRejectedContext context, CancellationToken cancellationToken)
    {
        var httpContext = context.HttpContext;
        var status = ErrorStatusCodes.For(ErrorStatusCodes.TooManyAttemptsCode);
        httpContext.Response.StatusCode = status;

        if (context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retryAfter))
        {
            httpContext.Response.Headers.RetryAfter =
                Math.Ceiling(retryAfter.TotalSeconds).ToString(CultureInfo.InvariantCulture);
        }

        var problem = new ProblemDetails { Status = status, Detail = "Too many login attempts. Try again later." };
        problem.Extensions["code"] = ErrorStatusCodes.TooManyAttemptsCode;

        await httpContext.RequestServices.GetRequiredService<IProblemDetailsService>().TryWriteAsync(
            new ProblemDetailsContext { HttpContext = httpContext, ProblemDetails = problem });
    }
}
