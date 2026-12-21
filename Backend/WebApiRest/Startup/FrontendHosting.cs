using System.Text.RegularExpressions;

namespace WebApiRest.Startup;

/// <summary>
/// Serves the compiled Angular application from the web root (wwwroot), where the Dockerfile puts it, so the page
/// and the API share one address and need no CORS. Without it, as in development with "ng serve", nothing changes.
/// </summary>
public static partial class FrontendHosting
{
    private const string PageFile = "index.html";

    // Any path that is not a file and not under /api, so an unknown API route is never answered with the page.
    private const string AngularRoutes = "{*path:regex(^(?!api(/|$)).*$):nonfile}";

    /// <summary>Serves the files. It goes before the authentication, because the login page needs them.</summary>
    public static void UseFrontendFiles(this WebApplication app)
    {
        if (HasFrontend(app))
        {
            app.UseStaticFiles(CreateFileOptions());
        }
    }

    /// <summary>Answers with the page on every Angular route, so reloading or sharing one works.</summary>
    public static void MapFrontendRoutes(this WebApplication app)
    {
        if (!HasFrontend(app))
        {
            return;
        }

        // The root needs its own route: the regex constraint rejects an empty path.
        app.MapFallbackToFile("/", PageFile, CreateFileOptions()).AllowAnonymous();
        app.MapFallbackToFile(AngularRoutes, PageFile, CreateFileOptions()).AllowAnonymous();
    }

    private static bool HasFrontend(WebApplication app) =>
        app.Environment.WebRootFileProvider.GetFileInfo(PageFile).Exists;

    // A versioned file never changes, so the browser may keep it. The rest, such as the page that names the current
    // version of each file, is checked every time, so a new release is seen at once.
    private static StaticFileOptions CreateFileOptions() => new()
    {
        OnPrepareResponse = context => context.Context.Response.Headers.CacheControl =
            VersionedFile().IsMatch(context.File.Name) ? "public, max-age=31536000, immutable" : "no-cache"
    };

    // The names "ng build" writes with outputHashing: main-AB12CD34.js, styles-AB12CD34.css.
    [GeneratedRegex(@"-[A-Z0-9]{8}\.\w+$")]
    private static partial Regex VersionedFile();
}
