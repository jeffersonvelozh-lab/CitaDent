using System.Text.Json.Serialization;
using Application;
using Infrastructure;
using Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using WebApiRest.Errors;
using WebApiRest.Json;
using WebApiRest.OpenApi;
using WebApiRest.Security;
using WebApiRest.Startup;

var builder = WebApplication.CreateBuilder(args);

// Add services to the container.

// Enums travel as text ("Cedula", "Passport"), not numbers; a number or an unknown name is a 400.
// Instants must carry an offset ("-05:00" or "Z"); one without it is a 400 too.
builder.Services.AddControllers().AddJsonOptions(options =>
{
    options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter(allowIntegerValues: false));
    options.JsonSerializerOptions.Converters.Add(new OffsetRequiredDateTimeOffsetConverter());
});
// The OpenAPI document (/openapi/v1.json), with the JWT authentication; see BearerSecurityTransformer.
builder.Services.AddOpenApi(options =>
{
    options.AddDocumentTransformer<BearerSecurityTransformer>();
    options.AddOperationTransformer<BearerSecurityTransformer>();
});
builder.Services.AddInfrastructure(builder.Configuration);
builder.Services.AddCitaDentAuthorization();
builder.Services.AddLoginRateLimiting(builder.Configuration);
builder.Services.AddCitaDentErrorHandling();
builder.Services.AddApplication();

builder.Services.AddHealthChecks().AddDbContextCheck<CitaDentDbContext>("postgres");

var app = builder.Build();

// In this order: the seedings need the tables, and the demo data expects the admin to be there first.
var startupOptions = StartupOptions.ReadFrom(app.Configuration);
await app.MigrateDatabaseAsync(startupOptions);
await app.SeedInitialAdminAsync();
await app.SeedDemoDataAsync(startupOptions);

// First in the pipeline, so it catches exceptions from everything after it.
app.UseExceptionHandler();

app.MapHealthChecks("/health").AllowAnonymous();

// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi().AllowAnonymous();

    // Swagger UI at /swagger, reading the document above; "Authorize" takes the token from the login.
    app.UseSwaggerUI(options =>
    {
        options.SwaggerEndpoint("/openapi/v1.json", "CitaDent API v1");
        options.DocumentTitle = "CitaDent API";
    });
}

app.UseHttpsRedirection();

app.UseFrontendFiles();

// Before the authentication, so a rejected attempt costs nothing more. Only the login has a limit.
app.UseRateLimiter();

app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();
app.MapFrontendRoutes();

app.Run();

// Lets WebApplicationFactory<Program> find this entry point in the API tests.
public partial class Program;
