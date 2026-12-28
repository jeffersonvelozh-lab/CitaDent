# CitaDent: documento de traspaso

> Pega este archivo al inicio de un chat nuevo y di: "Continuemos CitaDent después de la Fase 1d".
> Última actualización: 2026-12-28, tarea 1d-07 (cierre de la Fase 1d).

## Qué es
Aplicación web para un consultorio odontológico. Proyecto de portafolio (reinicio de MediCita). Autor: Jefferson (Ecuador; stack .NET/C#, Angular, SQL Server, TypeScript; aprendiendo Java).

## Decisiones cerradas
- .NET 10 + Angular + PostgreSQL 17 (EF Core 10 + Npgsql + EFCore.NamingConventions snake_case).
- Arquitectura hexagonal: Domain (sin dependencias) ← Application ← Infrastructure; WebApiRest referencia Application + Infrastructure.
- Código y base de datos en inglés; interfaz en español.
- MVP: un procedimiento por cita. Demo publicada en Render (contenedor, plan gratuito) con la base en Neon (PostgreSQL 17).
- El modelo soporta N dentistas y N sillones; el demo siembra 3 dentistas y 2 sillones.
- Metodología: Scrum/Kanban ligero, iteraciones de 1 semana, cortes verticales, pruebas de dominio primero, rama por historia, commits convencionales, CI, bitácora en docs/decisiones.md.

## Entorno local
- `docker compose up -d`: contenedor `citadent-db` (postgres:17), puerto host **5433** (el 5432 lo ocupa un PostgreSQL 18 de Windows), usuario/base/clave `citadent` / `citadent` / `citadent_dev`.
- Cadena de conexión: clave `ConnectionStrings:Default` en `appsettings.Development.json`.
- Clave de firma JWT (obligatoria; la API no arranca sin ella, mínimo 32 bytes). En desarrollo, una sola vez: `dotnet user-secrets set "Jwt:SigningKey" "<clave-larga-aleatoria>" --project WebApiRest` desde `Backend/`. Fuera de desarrollo, variable de entorno `Jwt__SigningKey`. Emisor, audiencia y expiración están en `appsettings.json`.
- Primer administrador (opcional): la API lo crea al arrancar si no existe ningún Admin. En desarrollo, una sola vez desde `Backend/`: `dotnet user-secrets set "Seed:Admin:Email" "admin@citadent.local" --project WebApiRest`, lo mismo con `Seed:Admin:FullName` y `Seed:Admin:Password` (mínimo 12 caracteres). Fuera de desarrollo, variables `Seed__Admin__Email`, `Seed__Admin__FullName` y `Seed__Admin__Password`. Sin las tres claves se omite con un aviso en el log; con una contraseña corta la API no arranca.
- Datos de demostración (opcionales; fuera de Development exigen además `Seed__Demo__Enabled=true`): una sola vez desde `Backend/`, `dotnet user-secrets set "Seed:Demo:Password" "<contraseña>" --project WebApiRest` (mínimo 12 caracteres). Al arrancar, si no hay odontólogos, sillones, procedimientos ni pacientes (ni siquiera inactivos), la API crea 3 odontólogos, 2 sillones, 8 procedimientos, 12 pacientes y un usuario de Recepción, sin citas. La base debe tener las migraciones aplicadas; la API solo las aplica con `Database:MigrateOnStartup=true`. Las 4 cuentas usan esa contraseña: `recepcion.demo@citadent.test`, `valeria.demo@citadent.test`, `andres.demo@citadent.test` y `lucia.demo@citadent.test`. No hay un Admin de demo: se usa `Seed:Admin`. Los miércoles de 09:00 a 12:00 atienden los tres odontólogos, para probar la falta de sillón (RN-03). Sin la contraseña se omite con un aviso en el log; con una corta la API no arranca. Cambiar la clave después no cambia la contraseña de las cuentas ya creadas.
- Endpoints disponibles: `POST /api/auth/login` (anónimo); `/api/procedures` (GET para cualquier rol; POST, PUT y `/{id}/activate|deactivate` solo Admin). `/api/patients` (`GET` con `term`, `includeInactive`, `page` y `pageSize`, y `GET /{id}`, para cualquier rol; POST, PUT y `/{id}/activate|deactivate` solo Admin y Reception; no hay DELETE, RN-11). `/api/chairs` (GET con `includeInactive` y `GET /{id}` para cualquier rol; POST, PUT y `/{id}/activate|deactivate` solo Admin; no hay DELETE). `/api/dentists` (GET con `includeInactive` y `GET /{id}`, con el horario, para cualquier rol; `POST` crea el odontólogo y su usuario, `PUT /{id}` edita nombre, apellido, licencia y especialidad (y el nombre completo de su usuario), `PUT /{id}/schedule` reemplaza el horario con un arreglo `[{ day, start, end }]` y `POST /{id}/activate|deactivate` activa o desactiva al odontólogo junto con su usuario; todos solo Admin; no hay DELETE). `/api/schedule-blocks` (`GET` con `from` y `to` obligatorios, días de la clínica en `yyyy-MM-dd`, ambos incluidos y máximo 366 días, más `dentistId` e `includeClinicWide` (por defecto true), y `GET /{id}`, para cualquier rol; `POST` con `{ dentistId, startsAt, endsAt, reason }`, donde `dentistId` nulo bloquea toda la clínica, y `DELETE /{id}`, para Admin y Recepción; responde los instantes en UTC). `/api/appointments` (`GET` con `from` y `to` obligatorios, días de la clínica en `yyyy-MM-dd`, ambos incluidos y máximo 31 días, más `dentistId`, para cualquier rol: la agenda en todos los estados, ordenada por inicio, con los nombres de paciente, odontólogo, sillón y procedimiento; `GET /availability` con `dentistId`, `procedureId` y `day` (día de la clínica en `yyyy-MM-dd`), los tres obligatorios, para cualquier rol: los inicios libres cada 15 minutos como `{ startsAt, endsAt, freeChairs: [{ id, name }] }`, sin horas pasadas (lista vacía si no hay; 400 si el odontólogo o el procedimiento no existe o está inactivo); `POST` con `{ patientId, dentistId, chairId, procedureId, startsAt }` para Admin y Recepción: el fin lo da el procedimiento y quien agenda sale del token; `GET /{id}` para cualquier rol; `POST /{id}/cancel` con `{ reason }` y `POST /{id}/no-show` para Admin y Recepción; `POST /{id}/complete` para Admin y el odontólogo asignado (otro odontólogo recibe 403 `RN-09`); se cancela solo antes del inicio y se completa o marca inasistencia solo desde el inicio (400); RN-02, RN-03, RN-05 y RN-07 responden 409, RN-06 y RN-08 responden 422). `/api/patients/{id}/medical-history` (`GET` para Admin y odontólogos, con los campos en null si no hay historia; `PUT` solo odontólogos, con `{ bloodType, allergies, medicalConditions, currentMedications, observations }`, que reemplaza la historia completa; Recepción recibe 403). `/api/patients/{id}/odontogram` (`GET` para cualquier rol: `current`, con el cambio vigente de cada pieza y cara, e `history`, con todos del más antiguo al más reciente; `POST /entries` solo odontólogos, con `{ tooth, surface, condition }`, donde `surface` nula es la pieza completa; el odontólogo sale del token y la fecha del servidor; una pieza fuera de la numeración FDI da 422 `RN-13`; no hay PUT ni DELETE, RN-14). `/api/patients/{id}/clinical-notes` (`GET` con `page` y `pageSize`, para Admin y odontólogos, de la más reciente a la más antigua y de todos los odontólogos; Recepción recibe 403 `RN-15`; `POST` solo odontólogos, con `{ text, appointmentId }`, donde la cita es opcional y debe ser del paciente, estar Completada y ser del odontólogo que firma; el odontólogo sale del token y la fecha del servidor; no hay PUT ni DELETE). `/api/users`, todo solo Admin: `GET` (`includeInactive` y `role` por nombre), `GET /{id}`, `POST` (cuentas de Recepción y Admin), `PUT /{id}/email`, `PUT /{id}/full-name` (no para cuentas de odontólogos), `PUT /{id}/password` (204), `PUT /{id}/role` (solo Admin ↔ Recepción) y `POST /{id}/activate|deactivate` (no para cuentas de odontólogos); nunca devuelve el hash, no hay DELETE y quitar o desactivar al último Admin activo da 409 `LAST-ADMIN`. Los enums viajan como texto, y los instantes (`DateTimeOffset`) deben llevar desfase (`-05:00` o `Z`): sin él la API responde 400.
- `dotnet ef` se ejecuta desde `Backend/` con `--project Infrastructure --startup-project WebApiRest`.
- Documentación de la API (solo en Development): Swagger UI en `/swagger` y el documento en `/openapi/v1.json`. Para probar endpoints protegidos: `POST /api/auth/login`, copiar el `accessToken` y pegarlo en **Authorize** (sin escribir `Bearer`).
- `dotnet test`: 1409 pruebas (292 de dominio, 377 de Application, 167 de Infrastructure y 573 de la API en `Tests/WebApiRest.Tests`; las de Infrastructure y API necesitan la base del compose y crean una base temporal por clase de pruebas).

## Frontend
- Angular 21 en `Frontend/`: componentes standalone, signals, sin zone.js, Angular Material (M3). Desde `Frontend/`: `npm install` y `npm start` (`http://localhost:4200`, con `proxy.conf.json` hacia la API en el 5080). En producción lo entrega la propia API desde `wwwroot` (ver `FrontendHosting`): `docker compose --profile api up -d --build` lo deja en `http://localhost:8080`.
- Estructura de `src/app/`: `core/` (sesión y guards, interceptor, errores en español en `errors/error-messages.ts`, formularios, fechas de la clínica), `shared/` (diálogo de confirmación, guard de cambios sin guardar), `layout/shell` (menú por rol, foco al cambiar de página) y `features/` (`agenda`, `patients`, `catalogs` con procedimientos, sillones y odontólogos con su horario, `users` y `auth`).
- La sesión vive en `sessionStorage`; el interceptor pone el token y, ante un 401, cierra la sesión y lleva al login. Los textos de la interfaz están en español y los códigos de error de la API se traducen en un solo diccionario.
- Pruebas: `npx ng test --watch=false` (Vitest con jsdom; 605 pruebas) y `npx ng build`. La CI corre las dos.
- Prueba de humo (Playwright): `npx playwright install chromium` una vez y `npm run e2e`, con Docker levantado. Usa la base `citadent_e2e`, que se recrea en cada corrida con los datos de demostración (API en el 5081 y aplicación en el 4201); la base de desarrollo no se toca. `npm run capturas` regenera `docs/capturas/`. También corre en la CI (trabajo `e2e`).

## Despliegue
- Demo: https://citadent-4zuj.onrender.com. Cuentas de demostración en el README (contraseña pública a propósito; el Admin es privado).
- Render corre la imagen de `Backend/WebApiRest/Dockerfile` (API más el Angular compilado) según `render.yaml`; la base está en Neon, con la conexión directa (sin pooler). La API migra y siembra al arrancar (`Database__MigrateOnStartup`, `Seed__Demo__Enabled`).
- Los secretos (cadena de conexión, clave JWT y datos del Admin) solo viven en Render; nunca en el repo.
- Publicación automática: `autoDeployTrigger: checksPass` publica cada commit de `main` cuando pasan todos los checks de GitHub (`backend`, `frontend` y `e2e`).
- Pasos, comprobaciones y errores frecuentes: `docs/despliegue.md`.

## Estructura (Backend)
- `Domain/`: Common (Entity, DomainException, TimeRange, Guard), Procedures, Patients (EcuadorianId), Scheduling (Dentist, WorkingHours, Chair, ScheduleBlock), Appointments (Appointment, AppointmentStatus, SchedulingContext), Clinical (MedicalHistory, ClinicalNote, ToothNumber, OdontogramEntry, Odontogram; con tablas, repositorios y API).
- `Infrastructure/`: DependencyInjection, Persistence/CitaDentDbContext, Configurations/*, Migrations (InitialCreate, AddCoreTables, AddAppointmentOverlapConstraints, AddUsers, AddDentistLicenseUniqueIndex, AddAppointmentEndsAtIndex, AddClinicalTables, AddClinicalNoteAppointment).
- `tools/perf/`: scripts para medir las consultas de agenda en una base temporal (`agenda-load.sql` siembra citas y bloqueos ficticios; `agenda-explain.sql` muestra los planes). Cómo usarlos: encabezado de cada script y entrada 1b-18b de `docs/decisiones.md`.
- `Tests/`: Domain.Tests, Application.Tests, Infrastructure.Tests, WebApiRest.Tests (`WebApplicationFactory`; reutiliza `PostgresFixture` enlazado; el recorrido completo por HTTP está en `EndToEnd/`).
- `WebApiRest/`: controladores delgados, `Contracts/` (cuerpos de solicitud), `Errors/` (traducción a `ProblemDetails`), `Security/` (JWT y políticas), `OpenApi/` (esquema Bearer del documento OpenAPI) y `Startup/` (siembras).
- `Directory.Build.props`: net10.0, Nullable, TreatWarningsAsErrors.

## Convenciones del dominio
- Errores de negocio: `DomainException(code, message)` con códigos RN-xx o "VALIDATION". La API los devuelve como `ProblemDetails` con la extensión `code`; el estado HTTP de cada código está en `WebApiRest/Errors/ErrorStatusCodes.cs`.
- `TimeRange` semiabierto [inicio, fin), UTC, `DateTimeOffset`.
- IDs: `Guid.CreateVersion7()`.
- La zona horaria (America/Guayaquil) y la fecha de "hoy" se pasan como parámetro; el dominio no tiene reloj. En Application, `ClinicClock` da `Today` y `Now` en la zona de `Clinic:TimeZone` (`appsettings.json`).
- Solo las citas en estado Scheduled (1) ocupan tiempo.
- Casos de uso: comando + manejador `ICommandHandler<,>` (registro automático con `AddApplication()`); se guarda una vez al final con `IUnitOfWork`, los repositorios no guardan. Ejemplo: `SeedInitialAdminHandler`. Consultas: `IQueryHandler<,>`. Errores de Application: `NOT-FOUND`, `DUPLICATE` y `LAST-ADMIN` (`ApplicationErrorCodes`; `LAST-ADMIN` responde 409). Para agendar, `SchedulingContextLoader` arma el `SchedulingContext` con los bloqueos (del odontólogo y de la clínica) y las citas `Scheduled` (del odontólogo o del sillón) que se solapan con el horario pedido; no es un manejador, se registra a mano en `AddApplication()`. `ScheduleAppointmentHandler` agenda (RN-06 en Application, RN-01..05 en el dominio). Para la disponibilidad, `GetAvailabilityHandler` usa `SchedulingContextLoader.LoadForRangeAsync`, que carga las citas `Scheduled` de todos los odontólogos en ese día, y `AvailabilityFinder` (dominio), que comparte con `Appointment.Schedule` las revisiones de `SchedulingContext`. Si la base rechaza una cita por cruce (`23P01`), `CitaDentDbContext.SaveChangesAsync` lanza `ScheduleConflictException` y el manejador la traduce a RN-02 o RN-03. La configuración de EF está en `CitaDentDatabaseOptions.UseCitaDentDatabase` (la usan la API y las pruebas) y reintenta errores transitorios, como el deadlock `40P01` que dan dos inserciones simultáneas que chocan. Listas paginadas: `PagedResult<T>` y `Paging` (página desde 1, tamaño 1..100); una página más allá del final devuelve ítems vacíos con el total.
- Auditoría: propiedades sombra CreatedAt/UpdatedAt rellenadas en SaveChanges con TimeProvider.

## Reglas de negocio (RN-01..RN-19)
Agenda RN-01..09, pacientes RN-10..12, clínico RN-13..15, catálogo RN-16, tratamientos RN-17, pagos RN-18..19.
Pertenecen a Application: RN-06 (no agendar en el pasado), RN-09 (quién completa la cita), RN-11. El texto completo está en `docs/reglas-de-negocio.md`.

## Base de datos (estado actual)
Tablas: users, procedures, patients, dentists, dentist_schedules, chairs, schedule_blocks, appointments, medical_histories, clinical_notes, odontogram_entries.
Restricciones EXCLUDE (btree_gist) `ex_appointments_dentist_no_overlap` y `ex_appointments_chair_no_overlap` sobre `tstzrange(starts_at, ends_at, '[)') WHERE status = 1`. Índice B-tree `ix_appointments_ends_at` para la agenda (1b-18b).

## Hoja de ruta
- Fase 0 (cimientos): hecha.
- Fase 1a (dominio + BD): hecha.
- Fase 1b (API + JWT con roles Reception/Dentist/Admin): hecha. Resumen y deudas en la entrada "Cierre de la Fase 1b" de `docs/decisiones.md`.
- **Fase 1c (pantallas Angular): hecha.** Resumen y deudas en la entrada "Cierre de la Fase 1c" de `docs/decisiones.md`.
- **Hito MVP (despliegue): hecho.** Resumen y deudas en la entrada "Cierre del hito MVP" de `docs/decisiones.md`.
- **Fase 1d (clínico/odontograma): hecha.** Resumen y deudas en la entrada "Cierre de la Fase 1d" de `docs/decisiones.md`. Pantallas en `features/patients/` (`odontogram`, `medical-history`, `clinical-notes`) y `features/agenda/visit-note-dialog`.
- Fase 2: planes de tratamiento, pagos, adjuntos, recordatorios.

## Siguiente paso
1. **Publicar la Fase 1d:** subir la rama y abrir el PR a `main`; al fusionarlo con la CI en verde, Render publica y aplica las migraciones al arrancar.
2. **Fase 2:** dividirla en tareas, empezando por los planes de tratamiento (RN-17), de los que dependen los pagos y saldos (RN-18 y RN-19).
3. Tareas sueltas que conviene planificar: fijar el SDK con `global.json` y limitar los intentos de login (ver "Límites conocidos").

## Límites conocidos
- La agenda no marca qué citas completadas ya tienen nota; se ve en la pestaña "Notas" del paciente. Mostrarlo exige que la API de la agenda lo devuelva.
- Historia clínica: si dos personas crean a la vez la primera historia de un paciente, la base rechaza una y esa petición recibe un 500 (al reintentar, funciona). Si editan a la vez una ya existente, gana la última en guardar.
- Las notas clínicas y los cambios del odontograma no se editan porque el dominio no lo permite, pero la base no lo impide: alguien con acceso directo podría alterarlos. Se evitaría con un trigger.
- Odontograma: cada pieza tiene un solo estado de pieza completa a la vez (no hay endodoncia, que suele coexistir con una corona), y no se rechazan combinaciones como caries en una pieza ausente.
- La regla de "al menos un Admin activo" se revisa en Application sin bloqueo: si dos Admins se desactivan o degradan uno al otro al mismo tiempo, podría no quedar ninguno. La siembra del Admin inicial no lo arregla, porque solo actúa si no existe ningún Admin (ni siquiera inactivo); habría que reactivarlo directamente en la base.
- Desactivar un usuario (por ejemplo, un odontólogo) le impide iniciar sesión, pero un token ya emitido sigue sirviendo hasta que expira (`Jwt:ExpirationMinutes`, 60 minutos). Lo mismo pasa con los datos del token (`email`, `name` y `role`): tras cambiar el correo, el nombre o el rol, un token anterior sigue mostrando los datos viejos, y como la autorización lee el rol del token, un Admin degradado conserva el acceso de Admin hasta que expira. Cortarlo antes requiere revisar el usuario en cada solicitud o revocar tokens. Por lo mismo, un usuario desactivado puede seguir agendando citas con su token hasta que expire.
- `updated_at` del dentista no cambia si solo cambia su horario semanal.
- El reintento de errores transitorios exige que no haya transacciones explícitas (`BeginTransaction`): si alguna vez se agrega una, hay que envolverla en `Database.CreateExecutionStrategy().ExecuteAsync(...)`.
- La traducción del `23P01` solo está en `SaveChangesAsync`; el `SaveChanges` sincrónico (que solo usan las pruebas) sigue lanzando `DbUpdateException`.
- Dos cambios de estado de la misma cita al mismo tiempo (por ejemplo, cancelar y completar): gana el último en guardar, porque `appointments` no tiene control de concurrencia. Se arreglaría con un token de concurrencia (`xmin`), que necesita migración.
- Crear un bloqueo de agenda no revisa ni cancela las citas `Scheduled` que ya caen en ese rango: solo impide agendar citas nuevas.
- Consultas de agenda (medidas en 1b-18b): el índice `ix_appointments_ends_at` acelera los días recientes y futuros, pero la agenda de un día muy antiguo vuelve a leer casi toda la tabla (unos 4 ms con 50 000 citas, unos 19 ms con 450 000). La disponibilidad y la carga del contexto leen todas las citas `Scheduled` (por el índice parcial de las `EXCLUDE`); si las citas pasadas no se marcan como completadas o inasistencia, siguen en `Scheduled` y esas consultas crecen con ellas. `schedule_blocks` no tiene índice por fecha: con 16 000 bloqueos tarda menos de 1,5 ms. Si alguna vez hace falta, la opción de fondo es consultar con `tstzrange(...) && ...` para usar un índice GiST, lo que cambia los repositorios.
- Si dos copias de la API arrancan a la vez sobre la misma base vacía, las dos pueden intentar crear los datos de demostración. Los índices únicos rechazan todo lo de una de ellas, que no arranca; al volver a iniciarla, encuentra los datos y sigue. Fuera de Development solo puede pasar con `Seed:Demo:Enabled=true`.
- La conversión de un día de la clínica a instantes (`StartOfDay`/`NextDay`) está copiada en `ListScheduleBlocksHandler` y `ListAppointmentsHandler`; ya existe `ClinicClock.DayRange`, que por ahora solo usa la disponibilidad; pasar esos dos manejadores a `ClinicClock` queda para una tarea propia.
- La disponibilidad solo ofrece inicios cada 15 minutos desde el inicio de cada tramo, así que pueden quedar huecos: tras una cita de 08:00 a 08:20, el siguiente inicio ofrecido es 08:30, aunque agendar acepta las 08:20. Tampoco reserva nada: otra persona puede ocupar el horario antes de agendar (RN-02 o RN-03).
- La agenda muestra los nombres actuales de paciente, odontólogo, sillón y procedimiento, no los que tenían al agendar.
- Testcontainers no se usa (base temporal sobre el compose).
- Frontend: la sesión vive en `sessionStorage`, así que abrir otra pestaña pide iniciar sesión otra vez. Recargar o cerrar la pestaña con un formulario a medias no avisa (el aviso de cambios sin guardar cubre solo la navegación dentro de la aplicación).
- Frontend: `ng test` a veces falla entero con "Vitest failed to find the runner" antes de correr una sola prueba; la corrida siguiente pasa. Parece del entorno local; si aparece en la CI, revisarlo en una tarea propia.
- Las capturas (`npm run capturas`) solo se generan en local.
- La CI compila con el SDK de .NET más nuevo del runner (hoy el 11), no con el 10 local, porque el repo no tiene `global.json`.
- El login no limita los intentos.
- La prueba de humo de la CI corre contra `ng serve`, no contra la imagen de Docker que publica Render: un fallo propio de la imagen solo se ve al desplegar (Render mantiene la versión anterior).
- No se probó a propósito que una CI en rojo detenga la publicación; se confía en cómo funciona `checksPass`.
- Con la contraseña pública, cualquiera puede cambiar los datos de la demo (también escribir notas y cambios del odontograma, que la aplicación no permite borrar), y no hay un reinicio automático: para volver a empezar hay que vaciar la base de Neon y reiniciar el servicio.
- Plan gratuito: el servicio se duerme tras 15 minutos sin visitas y tarda cerca de un minuto en despertar; el login tarda unos 3 segundos con 0.1 CPU.
- La búsqueda de pacientes distingue tildes ("perez" no encuentra "Pérez") y no tiene índice de texto: ignorar tildes requiere `unaccent` y acelerarla `pg_trgm`, ambas con migración.

## Cómo trabajamos
- Respuestas y explicaciones en español.
- Archivos listos para copiar, con la ubicación en el árbol de carpetas.
- Pegar cualquier error completo para diagnosticarlo.