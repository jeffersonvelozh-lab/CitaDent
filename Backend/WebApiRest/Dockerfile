# Image with the API and the compiled frontend. The build context is the root of the repository:
# docker build -f Backend/WebApiRest/Dockerfile -t citadent-api .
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
COPY ["Backend/Directory.Build.props", "./"]
COPY ["Backend/Domain/Domain.csproj", "Domain/"]
COPY ["Backend/Application/Application.csproj", "Application/"]
COPY ["Backend/Infrastructure/Infrastructure.csproj", "Infrastructure/"]
COPY ["Backend/WebApiRest/WebApiRest.csproj", "WebApiRest/"]
RUN dotnet restore "WebApiRest/WebApiRest.csproj"

COPY Backend/ .
RUN dotnet publish "WebApiRest/WebApiRest.csproj" --no-restore -c $BUILD_CONFIGURATION -o /app/publish /p:UseAppHost=false

FROM node:24-slim AS frontend
WORKDIR /src
ENV NG_CLI_ANALYTICS=false
COPY ["Frontend/package.json", "Frontend/package-lock.json", "./"]
RUN npm ci
COPY Frontend/ .
RUN npx ng build

# Configuration comes from environment variables (see .env.example); the image holds no secrets.
FROM base AS final
COPY --from=build /app/publish .
# Served by the API; see Startup/FrontendHosting.cs.
COPY --from=frontend /src/dist/Frontend/browser ./wwwroot
ENTRYPOINT ["dotnet", "WebApiRest.dll"]
