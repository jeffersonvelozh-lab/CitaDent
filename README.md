# CitaDent

Aplicación web para la gestión de un consultorio odontológico: pacientes, agenda de citas sin cruces de odontólogo ni sillón, odontograma y, en una fase posterior, planes de tratamiento y cobros.

Proyecto de portafolio. Los datos de pacientes que se usen en la demo son ficticios.

## Stack

| Capa | Tecnología |
| --- | --- |
| Backend | .NET 10, C#, arquitectura hexagonal (Domain, Application, Infrastructure, WebApiRest) |
| Base de datos | PostgreSQL 17 con EF Core (Npgsql) |
| Frontend | Angular, TypeScript |
| Pruebas | xUnit |
| Infraestructura local | Docker Compose |

## Estructura

```
CitaDent/
├─ Backend/
│  ├─ Domain/          reglas de negocio, sin dependencias
│  ├─ Application/     casos de uso y puertos
│  ├─ Infrastructure/  EF Core, PostgreSQL y otros adaptadores
│  ├─ Shared/          utilidades transversales
│  ├─ WebApiRest/      API HTTP
│  ├─ Tests/           pruebas por capa
│  └─ tools/perf/      scripts para medir las consultas de agenda
├─ Frontend/           aplicación Angular
├─ docs/               reglas de negocio, plan de trabajo, decisiones y traspaso
└─ docker-compose.yml  PostgreSQL para desarrollo
```

## Requisitos

- SDK de .NET 10
- Docker Desktop
- Herramienta `dotnet-ef`: `dotnet tool install --global dotnet-ef --version "10.0.*"`

## Cómo correr el backend

Desde la carpeta raíz, levanta la base de datos:

```powershell
docker compose up -d
```

El contenedor expone PostgreSQL en el puerto **5433** para no chocar con una instalación local en el 5432.

Configura una sola vez los secretos de desarrollo desde `Backend/` (quedan en user-secrets, fuera del repositorio):

```powershell
cd Backend
# Obligatoria: clave para firmar los tokens JWT, de al menos 32 bytes.
dotnet user-secrets set "Jwt:SigningKey" "<clave-larga-aleatoria>" --project WebApiRest

# Opcional: el primer Admin, que la API crea al arrancar si no existe ninguno (contraseña de al menos 12 caracteres).
dotnet user-secrets set "Seed:Admin:Email" "admin@citadent.local" --project WebApiRest
dotnet user-secrets set "Seed:Admin:FullName" "<nombre>" --project WebApiRest
dotnet user-secrets set "Seed:Admin:Password" "<contraseña>" --project WebApiRest

# Opcional, solo en Development: datos ficticios de demostración (3 odontólogos, 2 sillones,
# 8 procedimientos, 12 pacientes y una cuenta de Recepción), si la base está vacía.
dotnet user-secrets set "Seed:Demo:Password" "<contraseña>" --project WebApiRest
```

Las cuentas de demostración usan esa contraseña: `recepcion.demo@citadent.test`, `valeria.demo@citadent.test`, `andres.demo@citadent.test` y `lucia.demo@citadent.test`.

Luego aplica las migraciones y arranca la API:

```powershell
$env:ASPNETCORE_ENVIRONMENT = "Development"
dotnet ef database update --project Infrastructure --startup-project WebApiRest
dotnet run --project WebApiRest
```

La API queda en `http://localhost:5080` y `http://localhost:5080/health` responde `Healthy` cuando llega a la base.

En Development, Swagger UI queda en `http://localhost:5080/swagger`. Para probar los endpoints protegidos, llama a `POST /api/auth/login`, copia el `accessToken` y pégalo en **Authorize**.

La cadena de conexión de desarrollo está en `Backend/WebApiRest/appsettings.Development.json` (clave `ConnectionStrings:Default`). En otros entornos se sobreescribe con la variable `ConnectionStrings__Default`.

## API

Todos los endpoints piden un token JWT salvo el login y `/health`. Hay tres roles:

| Rol | Puede |
| --- | --- |
| Admin | todo: usuarios, odontólogos y su horario, sillones, procedimientos, pacientes, bloqueos de agenda y citas |
| Recepción | pacientes, bloqueos de agenda, agendar, cancelar y marcar inasistencia |
| Odontólogo | consultar, y completar sus propias citas |

Recursos: `/api/auth/login`, `/api/users`, `/api/dentists`, `/api/chairs`, `/api/procedures`, `/api/patients`, `/api/schedule-blocks` y `/api/appointments` (agenda, disponibilidad, agendar, cancelar, completar e inasistencia). El detalle de cada uno está en Swagger y en [docs/traspaso.md](docs/traspaso.md). Los errores de negocio llegan como `ProblemDetails` con un `code` (`RN-xx`, `VALIDATION`, …).

## Pruebas

```powershell
docker compose up -d   # las pruebas de Infrastructure y de la API usan este PostgreSQL
cd Backend
dotnet test
```

Cada clase de pruebas de integración crea su propia base temporal y la borra al terminar. La CI (GitHub Actions) compila en Release y corre todas las pruebas en cada PR.

## Estado

- [x] Fase 0: estructura, PostgreSQL con Docker, base del dominio, conexión de punta a punta
- [x] Fase 1a: dominio de agenda, pacientes y catálogo, con PostgreSQL y restricciones contra cruces
- [x] Fase 1b: API REST con JWT y roles, agenda, disponibilidad, Swagger y datos de demostración
- [ ] Fase 1c: pantallas Angular
- [ ] Fase 1d: historia clínica y odontograma
- [ ] Fase 2: planes de tratamiento, abonos, adjuntos y recordatorios

Las reglas de negocio están en [docs/reglas-de-negocio.md](docs/reglas-de-negocio.md), las tareas en [docs/plan-de-trabajo.md](docs/plan-de-trabajo.md) y las decisiones de diseño en [docs/decisiones.md](docs/decisiones.md).