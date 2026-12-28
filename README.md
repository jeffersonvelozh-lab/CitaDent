# CitaDent

Aplicación web para la gestión de un consultorio odontológico: pacientes, agenda de citas sin cruces de odontólogo ni sillón, historia clínica, odontograma, notas y, en una fase posterior, planes de tratamiento y cobros.

Proyecto de portafolio. Los datos de pacientes que se usen en la demo son ficticios.

## Demo en línea

**https://citadent-4zuj.onrender.com**

Todas las cuentas de demostración usan la contraseña `CitaDent-Demo-2026`:

| Cuenta | Rol |
| --- | --- |
| `recepcion.demo@citadent.test` | Recepción: pacientes, agendar, cancelar e inasistencia |
| `valeria.demo@citadent.test` | Odontóloga: odontograma, historia clínica, notas y completar sus citas |
| `andres.demo@citadent.test` | Odontólogo |
| `lucia.demo@citadent.test` | Odontóloga |

- Corre en un plan gratuito: si nadie la visitó en los últimos 15 minutos, la primera carga tarda cerca de un minuto.
- Los datos son ficticios y compartidos con quien pruebe la demo: no escribas datos reales. Las notas clínicas y los cambios del odontograma no se pueden borrar desde la aplicación.
- No hay una cuenta de Admin pública.

Cómo está publicada: [docs/despliegue.md](docs/despliegue.md).

## Stack

| Capa | Tecnología |
| --- | --- |
| Backend | .NET 10, C#, arquitectura hexagonal (Domain, Application, Infrastructure, WebApiRest) |
| Base de datos | PostgreSQL 17 con EF Core (Npgsql) |
| Frontend | Angular 21 (componentes standalone, signals), Angular Material, TypeScript |
| Pruebas | xUnit (backend), Vitest (frontend) y Playwright (de extremo a extremo) |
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
└─ docker-compose.yml  PostgreSQL para desarrollo y, opcional, la aplicación en contenedor
```

## Requisitos

- SDK de .NET 10
- Docker Desktop
- Herramienta `dotnet-ef`: `dotnet tool install --global dotnet-ef --version "10.0.*"`
- Node.js 24 con npm, para el frontend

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

# Opcional: datos ficticios de demostración (3 odontólogos, 2 sillones,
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

### La aplicación en contenedor (opcional)

La imagen incluye la API y el frontend compilado, en la misma dirección. Para probarla como se desplegará, copia `.env.example` como `.env` en la carpeta raíz, pon un valor en `JWT_SIGNING_KEY` (32 bytes o más) y ejecuta:

```powershell
docker compose --profile api up -d --build
```

La aplicación queda en `http://localhost:8080` (`/health` responde `Healthy`). Corre como en producción, sin Swagger. Por defecto no aplica migraciones ni carga datos de demostración; se activan en `.env` con `DATABASE_MIGRATE_ON_STARTUP=true` y `SEED_DEMO_ENABLED=true` (con `SEED_DEMO_PASSWORD`). Se quita con `docker compose rm -sf api`.

Variables que lee la imagen: `ConnectionStrings__Default` y `Jwt__SigningKey` (obligatorias), y estas opcionales:

| Variable | Para qué |
| --- | --- |
| `Seed__Admin__Email`, `Seed__Admin__FullName`, `Seed__Admin__Password` | crear el primer Admin |
| `Database__MigrateOnStartup` | `true` aplica las migraciones pendientes al arrancar |
| `Seed__Demo__Enabled`, `Seed__Demo__Password` | `true` y una contraseña llenan una base vacía con datos ficticios |

## Cómo correr el frontend

Con la API corriendo en el puerto 5080, desde `Frontend/`:

```powershell
npm install
npm start
```

La aplicación queda en `http://localhost:4200`; `ng serve` envía `/api` a la API local (`proxy.conf.json`). Entra con el Admin de `Seed:Admin` o con una cuenta de demostración (por ejemplo, `recepcion.demo@citadent.test`). Todos los roles ven la agenda, los pacientes y los catálogos; cada pantalla muestra solo las acciones que su rol puede hacer (por ejemplo, Recepción agenda y cancela citas, y solo el Admin edita los catálogos). Usuarios es solo para el Admin.

## Capturas

Agenda del día, con una cita cancelada y su motivo:

![Agenda del día](docs/capturas/agenda-dia.png)

Agendar una cita: horarios libres del odontólogo para el procedimiento, sillón y resumen antes de confirmar:

![Agendar cita](docs/capturas/agendar-cita.png)

Odontograma con numeración FDI, estado por cara y el historial de la pieza elegida:

![Odontograma](docs/capturas/odontograma.png)

Historia clínica, con las alergias destacadas:

![Historia clínica](docs/capturas/historia-clinica.png)

Ficha de un paciente:

![Ficha de paciente](docs/capturas/paciente.png)

Usuarios (solo Admin):

![Usuarios](docs/capturas/usuarios.png)

Más: [inicio de sesión](docs/capturas/login.png), [agenda de la semana](docs/capturas/agenda-semana.png) y [horario semanal de un odontólogo](docs/capturas/horario-odontologo.png). Todos los datos son ficticios; las capturas se regeneran con `npm run capturas` (ver Pruebas).

## API

Todos los endpoints piden un token JWT salvo el login y `/health`. Hay tres roles:

| Rol | Puede |
| --- | --- |
| Admin | usuarios, odontólogos y su horario, sillones, procedimientos, pacientes, bloqueos de agenda y citas; la parte clínica solo la lee |
| Recepción | pacientes, bloqueos de agenda, agendar, cancelar y marcar inasistencia; de la parte clínica solo ve el odontograma |
| Odontólogo | consultar, completar sus propias citas y escribir la parte clínica: historia, odontograma y notas |

Recursos: `/api/auth/login`, `/api/users`, `/api/dentists`, `/api/chairs`, `/api/procedures`, `/api/patients`, `/api/schedule-blocks` y `/api/appointments` (agenda, disponibilidad, agendar, cancelar, completar e inasistencia). La parte clínica cuelga del paciente: `/api/patients/{id}/medical-history`, `/odontogram` y `/clinical-notes`. El detalle de cada uno está en Swagger y en [docs/traspaso.md](docs/traspaso.md). Los errores de negocio llegan como `ProblemDetails` con un `code` (`RN-xx`, `VALIDATION`, …).

## Pruebas

```powershell
docker compose up -d   # las pruebas de Infrastructure y de la API usan este PostgreSQL
cd Backend
dotnet test
```

Cada clase de pruebas de integración crea su propia base temporal y la borra al terminar.

Frontend, desde `Frontend/`:

```powershell
npx ng test --watch=false   # pruebas unitarias (Vitest)
```

Prueba de humo de extremo a extremo (Playwright), desde `Frontend/` y con Docker levantado:

```powershell
npx playwright install chromium   # una sola vez
npm run e2e        # Recepción registra un paciente, agenda y cancela una cita; una odontóloga registra una caries y una nota; Admin abre Catálogos y Usuarios
npm run capturas   # regenera las imágenes de docs/capturas/
```

Corre contra una base aparte, `citadent_e2e`, que se borra y se vuelve a crear con los datos de demostración en cada corrida; la base de desarrollo no se toca. Levanta la API en el puerto 5081 y la aplicación en el 4201, así que no choca con lo que tengas corriendo en el 5080 y el 4200. Necesita `dotnet-ef`.

La CI (GitHub Actions) corre en cada PR y en cada cambio de `main`: compila el backend en Release y corre sus pruebas, corre las pruebas unitarias y el build del frontend, y corre la prueba de humo de Playwright. Render publica `main` solo cuando todo eso está en verde ([docs/despliegue.md](docs/despliegue.md)).

## Estado

- [x] Fase 0: estructura, PostgreSQL con Docker, base del dominio, conexión de punta a punta
- [x] Fase 1a: dominio de agenda, pacientes y catálogo, con PostgreSQL y restricciones contra cruces
- [x] Fase 1b: API REST con JWT y roles, agenda, disponibilidad, Swagger y datos de demostración
- [x] Fase 1c: pantallas Angular (agenda, agendar y acciones sobre la cita, pacientes, catálogos, horario de odontólogos y usuarios)
- [x] Hito MVP: demo en Render y Neon, con publicación automática desde `main`
- [x] Fase 1d: historia clínica, odontograma y notas clínicas
- [ ] Fase 2: planes de tratamiento, abonos, adjuntos y recordatorios

Las reglas de negocio están en [docs/reglas-de-negocio.md](docs/reglas-de-negocio.md), las tareas en [docs/plan-de-trabajo.md](docs/plan-de-trabajo.md) y las decisiones de diseño en [docs/decisiones.md](docs/decisiones.md).