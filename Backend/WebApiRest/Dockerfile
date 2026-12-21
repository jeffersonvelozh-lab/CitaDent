# API image. The build context is Backend/: docker build -f WebApiRest/Dockerfile -t citadent-api .
# See https://aka.ms/customizecontainer for how Visual Studio uses the "base" stage to debug in a container.

# Runtime only, as the non-root user of the image. HTTPS ends at the hosting's proxy, so only HTTP is served.
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS base
USER $APP_UID
WORKDIR /app
EXPOSE 8080

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
ARG BUILD_CONFIGURATION=Release
WORKDIR /src

# Only what the restore needs, so a change in the code reuses the cached packages.
COPY ["Directory.Build.props", "./"]
COPY ["Domain/Domain.csproj", "Domain/"]
COPY ["Application/Application.csproj", "Application/"]
COPY ["Infrastructure/Infrastructure.csproj", "Infrastructure/"]
COPY ["WebApiRest/WebApiRest.csproj", "WebApiRest/"]
RUN dotnet restore "WebApiRest/WebApiRest.csproj"

COPY . .
RUN dotnet publish "WebApiRest/WebApiRest.csproj" --no-restore -c $BUILD_CONFIGURATION -o /app/publish /p:UseAppHost=false

# Configuration comes from environment variables (see .env.example); the image holds no secrets.
FROM base AS final
COPY --from=build /app/publish .
ENTRYPOINT ["dotnet", "WebApiRest.dll"]
