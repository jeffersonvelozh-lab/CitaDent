# Decisiones de arquitectura

Registro corto de las decisiones del proyecto, con fecha y motivo. Se agrega una entrada nueva cuando se toma otra decisión importante.

## 2026-11-18

### Arquitectura hexagonal
Domain, Application, Infrastructure y WebApiRest, con dependencias en un solo sentido: Domain no referencia a nadie, Application referencia a Domain, Infrastructure a Application, y la API a Application e Infrastructure.
**Motivo:** las reglas de agenda se prueban en el dominio sin base de datos ni HTTP.

### .NET 10, Angular y PostgreSQL
**Motivo:** .NET 10 es la versión con soporte de largo plazo; Angular es el frontend ya conocido para el proyecto.

### PostgreSQL en lugar de SQL Server
**Motivo:** PostgreSQL permite restricciones de exclusión (`EXCLUDE USING gist` con `btree_gist`) que impiden en la propia base que un odontólogo o un sillón tengan dos citas solapadas, incluso con dos usuarios agendando a la vez. Además, tiene hosting gratuito más accesible para la demo.

### Código en inglés, interfaz en español
Nombres de clases, tablas y columnas en inglés. Los errores de negocio llevan un código de regla (por ejemplo `RN-02`) y la interfaz los traduce al español.

### Claves primarias GUID generadas en el dominio
**Motivo:** el dominio puede crear entidades sin consultar a la base, y los identificadores no revelan cuántos registros hay.

### Fechas en UTC con `DateTimeOffset` y `timestamptz`
`TimeRange` normaliza todo a UTC. La interfaz muestra la hora de Ecuador (UTC-5).
**Motivo:** Npgsql solo escribe valores UTC en columnas `timestamptz`; normalizar en el dominio evita errores difíciles de rastrear.

### Nombres en `snake_case` en la base
Se usa el paquete `EFCore.NamingConventions`. En el código siguen en PascalCase.

### Una cita tiene un solo procedimiento en el MVP
**Motivo:** simplifica el cálculo de duración y los cruces. Varios procedimientos por cita se evalúan en la fase 2.

### Despliegue
Local con Docker Compose hasta tener un producto mínimo viable; después, un hosting gratuito.

### Puerto 5433 para PostgreSQL en Docker
**Motivo:** evitar el choque con instalaciones locales de PostgreSQL que usan el 5432.

## 2026-11-23

### Hash de contraseñas con PBKDF2 propio, sin ASP.NET Core Identity
El puerto `IPasswordHasher` vive en Application y la implementación `Pbkdf2PasswordHasher` en Infrastructure. Usa PBKDF2 con HMAC-SHA256, 600 000 iteraciones (recomendación de OWASP), un salt aleatorio de 16 bytes por hash y una clave de 32 bytes. Se guarda en un solo texto: `PBKDF2-SHA256$<iteraciones>$<salt base64>$<hash base64>`, en la columna `users.password_hash` de tipo `text`.
**Motivo:** solo usa la biblioteca base de .NET, sin agregar `Microsoft.Extensions.Identity.Core`. Como cada hash guarda su algoritmo y sus iteraciones, se pueden subir las iteraciones o cambiar de algoritmo más adelante sin invalidar las contraseñas ya guardadas. La comparación se hace en tiempo constante.

## 2026-11-24

### Autorización: autenticación exigida por defecto y políticas por grupo de roles
La API valida el JWT con `JwtBearer` usando los mismos `JwtOptions` que el emisor (emisor, audiencia, clave, solo HS256). Una política de respaldo (*fallback*) exige usuario autenticado en todo endpoint; solo `/api/auth/login`, `/health` y el documento OpenAPI llevan `AllowAnonymous`. Políticas: `AdminOnly`, `StaffWithAgendaAccess` (Admin y Reception) y `ClinicalAccess` (Admin y Dentist). Tolerancia de reloj (`ClockSkew`) de 30 segundos en vez de los 5 minutos por defecto. Los claims se leen con sus nombres cortos (`sub`, `role`), sin el mapeo de ASP.NET.
**Motivo:** un endpoint nuevo nace protegido aunque se olvide el atributo. Las políticas nombran necesidades del negocio (agenda, trabajo clínico) en vez de repetir listas de roles en cada controlador. Con 30 segundos, un token vencido deja de servir casi de inmediato.

### Errores de la API: `ProblemDetails` con código y tabla única de estados HTTP
Toda respuesta de error es `application/problem+json` con `status`, `title`, `detail` (en inglés), `traceId` y la extensión `code`, que el frontend traduce a español. `DomainException` se convierte en `DomainExceptionHandler` (un `IExceptionHandler`); cualquier otra excepción da un 500 genérico con `code = "INTERNAL"`, sin el mensaje ni la traza (que van solo al log), igual en todos los entornos. El 400 automático de `[ApiController]` (JSON mal formado, tipos incorrectos) también lleva `code = "VALIDATION"`. La tabla código → estado vive solo en `WebApiRest/Errors/ErrorStatusCodes.cs`:

| Estado | Códigos |
|---|---|
| 400 | `VALIDATION` |
| 401 | `AUTH-INVALID-CREDENTIALS` |
| 404 | `NOT-FOUND` (agregado en 1b-08b) |
| 403 | `RN-09`, `RN-15`, `RN-19` (reglas de permiso) |
| 409 | `RN-02`, `RN-03`, `RN-05`, `RN-07`, `RN-11` (choque con lo que ya existe) y `DUPLICATE` (agregado en 1b-08b) |
| 422 | `RN-01`, `RN-06`, `RN-08`, `RN-10`, `RN-12`, `RN-13`, `RN-14`, `RN-16`, `RN-17`, `RN-18` y cualquier código no listado |

`RN-10` queda en 422 (documento inválido); el documento repetido de la tarea 1b-09 usará un código propio con 409. Los 401 y 403 de la autorización siguen sin cuerpo.
**Motivo:** un solo formato de error para el frontend y un solo lugar para decidir el estado HTTP; una regla nueva nunca termina en 500, y un error inesperado no filtra datos internos.

### Convención de casos de uso y unidad de trabajo
Cada caso de uso vive en `Application/<Funcionalidad>/`: un comando (`record` inmutable) y un manejador `sealed` que implementa `ICommandHandler<TCommand, TResult>` con un solo método `HandleAsync`. Dentro, en este orden: (1) validar la entrada, lanzando `DomainException(DomainException.ValidationCode, ...)`, que da 400; (2) reglas que necesitan la base (unicidad, RN-06...); (3) llamar al dominio; (4) guardar una sola vez con `IUnitOfWork.SaveChangesAsync`. Los repositorios agregan y consultan, nunca guardan. `AddApplication()` registra por reflexión toda clase que implemente `ICommandHandler<,>`, como sí misma y como la interfaz, con ciclo de vida *scoped*; una prueba comprueba que todos se resuelven desde la API. `CitaDentDbContext` implementa `IUnitOfWork` y se registra como la misma instancia de la petición. El ejemplo de referencia es `SeedInitialAdminHandler`. Las consultas tendrán su propia interfaz cuando llegue la primera (1b-10). La validación vive en el manejador, sin FluentValidation ni clases validadoras aparte.
**Motivo:** un caso de uso nuevo no necesita configuración extra y no puede quedar sin registrar; guardar en un solo lugar hace que cada caso de uso sea una sola transacción y deja un punto único para traducir errores de la base (el `23P01` de la tarea 1b-15). Application agrega el paquete `Microsoft.Extensions.DependencyInjection.Abstractions` (solo interfaces) para que su registro viva en su propia capa.

### Consultas, códigos genéricos y unicidad sin distinguir mayúsculas
- `IQueryHandler<TQuery, TResult>` llega en 1b-08a (no en 1b-10) porque listar procedimientos ya es una consulta. `AddApplication()` registra comandos y consultas por igual. Una consulta no cambia estado ni guarda.
- Códigos de Application que no pertenecen a una regla: `NOT-FOUND` (registro inexistente, 404) y `DUPLICATE` (valor único repetido, 409), en `ApplicationErrorCodes`. Se reutilizan en procedimientos, sillones, pacientes y odontólogos; el documento repetido de pacientes (antes pendiente en RN-10) usará `DUPLICATE`.
- La unicidad de nombres (procedimientos, y luego sillones) se valida en Application **sin distinguir mayúsculas** (`lower(name)` en SQL). El índice único de la base distingue mayúsculas y queda como respaldo; si dos solicitudes simultáneas crean el mismo nombre, la base las detiene con `23505` y por ahora sale 500. La traducción de `23505` a `DUPLICATE` se hará en 1b-15 junto con la de `23P01`.
- Los procedimientos no se borran: se desactivan, porque las citas guardan su id.
**Motivo:** un solo par de códigos para el frontend en lugar de uno por entidad; "Limpieza" y "limpieza" son el mismo procedimiento para el personal de la clínica.

### Fecha de la clínica (`ClinicClock`) y unicidad del documento del paciente
- `ClinicClock` (Application) da `Now` y `Today` en la zona de la clínica a partir de `TimeProvider`. La zona sale de `Clinic:TimeZone` (por defecto `America/Guayaquil`) y se resuelve al arrancar: una zona desconocida detiene la API. Es una clase, no un puerto, porque solo depende de tipos de .NET. Los casos de uso le piden "hoy" y lo pasan al dominio; nunca se usa la fecha UTC como "hoy" (cerca de la medianoche en Ecuador, UTC ya es el día siguiente).
- El documento del paciente es único por **tipo y número** (igual que el índice), comparado después de que el dominio lo normaliza; un duplicado da `DUPLICATE` (409). El mensaje de error no repite el número, porque es un dato personal y los mensajes llegan a los logs.
- El plan decía "unicidad del documento (RN-11)"; la unicidad es RN-10. RN-11 (no borrar, desactivar) pasa a la tarea 1b-10.

### Enums como texto en la API
La API lee y escribe los enums por su nombre (`"documentType": "Cedula"`), con `JsonStringEnumConverter(allowIntegerValues: false)` en toda la API: un número o un nombre desconocido es un 400 `VALIDATION`. Los campos obligatorios de tipo valor (por ejemplo `documentType` y `birthDate` del paciente) son anulables en el contrato y llevan `[Required]` en el parámetro del `record`, para que un campo ausente sea un 400 y no llegue como su valor por defecto (`0001-01-01`).
**Motivo:** el contrato se lee solo, el frontend no depende de los números internos de los enums y un dato faltante nunca se guarda con un valor inventado.

### Alta de odontólogos con su usuario y licencia única
- El alta de un odontólogo (`RegisterDentistHandler`) crea en la misma operación el `User` con rol Dentist (email, contraseña con hash, nombre completo = nombre + apellido) y el `Dentist` ligado a él, y guarda una sola vez: nunca queda un odontólogo sin usuario ni un usuario odontólogo sin ficha. La contraseña exige el mismo mínimo que la del Admin inicial (12 caracteres). Un email ya usado da `DUPLICATE` sin repetir el email en el mensaje.
- La licencia profesional es única **sin distinguir mayúsculas**, validada en Application (`lower()` en SQL) con `DUPLICATE`; la migración `AddDentistLicenseUniqueIndex` agrega el índice único `ix_dentists_license_number` como respaldo, con la misma limitación de `23505` que los nombres.
- El horario semanal se reemplaza completo: EF borra las filas anteriores de `dentist_schedules` e inserta las nuevas. Una lista vacía deja al odontólogo sin horario. Los cruces dan `VALIDATION` (400), porque es un dato mal formado y no una regla RN.
- Editar los datos del odontólogo y activarlo o desactivarlo (con su usuario) queda para la tarea 1b-12c; la gestión de cuentas de usuario (correo, contraseña, activar/desactivar, usuarios de Recepción y Admin) para la 1b-12d. Ninguna regla RN las cubre.
**Motivo:** el plan no tiene gestión de usuarios y un odontólogo sin usuario no puede iniciar sesión; crear ambos a la vez evita estados a medias. Dos odontólogos con la misma licencia son, en la práctica, la misma persona registrada dos veces.

### Edición de odontólogos (1b-12c) y nueva división de tareas
- La tarea 1b-12c se dividió en dos: **1b-12c** (editar datos) y **1b-12d** (activar/desactivar con su usuario). La gestión de cuentas de usuario pasa a **1b-12e**. Esto reemplaza la numeración de la entrada anterior.
- `PUT /api/dentists/{id}` reemplaza los datos completos: nombre, apellido, licencia y especialidad. Si la especialidad falta o viene vacía, se borra. El correo, la contraseña, el estado y el horario no se editan aquí.
- Al editar, el nombre completo del `User` se recalcula como "nombre apellido" (recortado a 160 caracteres, igual que en el alta) y se guarda en la misma operación. Para eso se agregaron `User.ChangeFullName` en el dominio y `IUserRepository.GetByIdAsync` (con seguimiento) en Application.
- `IDentistRepository.LicenseNumberExistsAsync` recibe `excludingId`, como `IChairRepository.NameExistsAsync`: un odontólogo puede conservar su propia licencia escrita con otras mayúsculas.
- Si el odontólogo existe pero su `User` no, se lanza `InvalidOperationException` (500) y no `NOT-FOUND`: la llave foránea lo impide, así que sería un dato roto y no un error de quien llama.
**Motivo:** el nombre del usuario debe coincidir con la ficha del odontólogo, y separar editar de activar mantiene las tareas pequeñas.

### Activar y desactivar odontólogos (1b-12d)
- `POST /api/dentists/{id}/activate|deactivate` cambia en la misma operación el `Dentist` y su `User`. Un odontólogo inactivo no inicia sesión (el login ya rechazaba usuarios inactivos con el mismo 401 de credenciales inválidas) y sale de `GET /api/dentists` salvo con `includeInactive=true`. Pedir el estado que ya tiene responde 204 y no es error. Los odontólogos no se borran, porque las citas guardan su id.
- Desactivar no cancela ni revisa sus citas `Scheduled`. Impedir agendar con un odontólogo inactivo le toca a la tarea 1b-15 (agendar cita).
- Un token ya emitido sigue sirviendo hasta que expira (60 minutos); queda como límite conocido en `docs/traspaso.md`.
**Motivo:** el usuario y la ficha del odontólogo tienen que estar en el mismo estado. Cancelar citas automáticamente es una decisión de negocio que el plan no pide, y revocar tokens no compensa todavía con expiraciones cortas.

### Gestión de cuentas de usuario (1b-12e)
- La tarea de usuarios se dividió en **1b-12e** (dominio, casos de uso y repositorio) y **1b-12f** (endpoints `/api/users`). Editar el nombre de usuarios de Recepción y Admin queda en **1b-12g**.
- Un Admin crea cuentas de Recepción y Admin (los odontólogos se crean con su ficha), cambia el correo (único, `DUPLICATE`), restablece la contraseña sin pedir la anterior (mínimo 12 caracteres, igual que el Admin inicial), cambia el rol y activa o desactiva. `UserDto` nunca incluye el hash.
- El rol solo cambia entre Admin y Recepción: el dominio (`User.ChangeRole`) rechaza dar o quitar el rol Dentist con `VALIDATION`, porque ese rol va ligado a una ficha de odontólogo.
- Las cuentas de odontólogos aparecen al listar y consultar, y se les puede cambiar el correo o la contraseña; activarlas o desactivarlas por esta vía da `VALIDATION`, porque se hace con `/api/dentists` junto con la ficha.
- Desactivar al último Admin activo, o quitarle el rol, da el código nuevo `LAST-ADMIN` (en `ApplicationErrorCodes`; ninguna regla RN lo cubre). Un Admin inactivo no cuenta; desactivar o degradar a un Admin que ya está inactivo se permite, porque no reduce los Admins activos. Un Admin puede desactivarse a sí mismo si queda otro activo.
- La unicidad del correo usa `IUserRepository.EmailExistsAsync(email, excludingId)`, igual que la licencia y los nombres de sillón; el correo ya se guarda en minúsculas, así que la comparación es exacta.
**Motivo:** la clínica nunca debe quedar sin quien administre las cuentas, y el rol Dentist sin ficha (o una ficha sin ese rol) dejaría datos inconsistentes. La revisión del último Admin no usa bloqueo; el límite está en `docs/traspaso.md`.

### Endpoints de usuarios (1b-12f)
- Todo `/api/users` exige el rol Admin (política a nivel de controlador). `LAST-ADMIN` responde **409**, como los demás choques con el estado actual.
- El filtro `role` de la URL se lee como texto y solo acepta un nombre definido (`Admin`, `Reception`, `Dentist`, sin distinguir mayúsculas); un número (`?role=1`) o un nombre desconocido da 400 `VALIDATION`. El enlace de ASP.NET aceptaría números, incluso no definidos, y eso rompería la regla de enums como texto.
- `PUT /{id}/password` responde 204 sin cuerpo; correo y rol responden 200 con el usuario. Un Admin puede restablecer también su propia contraseña por esta vía sin dar la actual; un cambio de contraseña de autoservicio (con la actual, para cualquier rol) queda como idea para más adelante, fuera del plan.
**Motivo:** el contrato sigue las convenciones ya usadas en odontólogos y sillones, y la contraseña no tiene nada que devolver.

### Editar el nombre de usuarios (1b-12g)
- `PUT /api/users/{id}/full-name` cambia el nombre de cuentas de Recepción y Admin, en la línea de `/email`, `/password` y `/role` (un sub-recurso por dato). Las cuentas de odontólogos dan `VALIDATION`: su nombre se recalcula desde la ficha con `PUT /api/dentists/{id}`.
- El token lleva `email`, `name` y `role`; tras un cambio, un token anterior conserva los datos viejos hasta que expira. Se amplió la nota de tokens en `docs/traspaso.md`, que ahora advierte que un Admin degradado conserva el acceso de Admin hasta que su token expira.
**Motivo:** las cuentas de odontólogos se mantienen en un solo lugar, y el límite de los tokens es el mismo ya aceptado al desactivar usuarios.

### Bloqueos de agenda (1b-13a)
- La tarea se dividió en **1b-13a** (crear, consultar y quitar) y **1b-13b** (listar por odontólogo y rango), porque el listado comparte consultas con la carga del `SchedulingContext` (1b-14).
- `POST /api/schedule-blocks` y `DELETE /api/schedule-blocks/{id}` son para Admin y Recepción (`StaffWithAgendaAccess`), porque recepción maneja la agenda; `GET /{id}` es para cualquier rol. El bloqueo se borra de verdad, porque no es historial de ningún paciente. No se edita: se quita y se crea otro.
- Un bloqueo que ya terminó (su fin es igual o anterior a `ClinicClock.Now`) da `VALIDATION`; uno en curso se permite. El rango invertido o vacío lo revisa el caso de uso como `VALIDATION`, y no como el RN-01 que daría `TimeRange`, porque aquí es un dato mal formado y no una regla de citas. Un odontólogo inexistente en el cuerpo es `VALIDATION`, no `NOT-FOUND`, porque el 404 queda para el recurso de la URL.
- Se permiten bloqueos solapados entre sí y para odontólogos inactivos. Las citas `Scheduled` que ya caen en el rango se conservan (límite anotado en `docs/traspaso.md`).
- Nuevo convertidor JSON global `OffsetRequiredDateTimeOffsetConverter`: un `DateTimeOffset` sin desfase (`"2026-12-24T08:00:00"`) da 400 `VALIDATION`. Sin él, .NET usaría la zona horaria del servidor, que cambia entre la máquina de desarrollo y el hosting. Las respuestas siguen en ISO 8601 con desfase.
**Motivo:** que un bloqueo caiga en la hora correcta no puede depender de dónde corre la API, y la regla RN-05 ya vive en el dominio, así que aquí solo hace falta guardarlos y quitarlos.

### Listar bloqueos de agenda (1b-13b)
- `GET /api/schedule-blocks?from=&to=` recibe **días de la clínica** (`yyyy-MM-dd`, ambos incluidos), no instantes: el caso de uso los convierte a `[from 00:00, to + 1 día 00:00)` con la zona de `ClinicClock`. La agenda se consulta por días, y en la URL no actúa el convertidor JSON que exige desfase.
- El día se lee como texto y solo se acepta `yyyy-MM-dd`: el enlace de ASP.NET leería `01/03/2031` como 3 de enero (orden de EE. UU.), cuando en Ecuador significa 1 de marzo. Igual que `role` en `/api/users`.
- `from` y `to` son obligatorios y el rango tiene como máximo 366 días, así que la lista no se pagina. Entran los bloqueos que se solapan con el rango (uno que termina justo al empezar no entra).
- Con `dentistId` vienen sus bloqueos y, salvo `includeClinicWide=false`, los de toda la clínica; sin `dentistId`, los de todos los odontólogos. Un odontólogo inexistente da una lista sin bloqueos propios (200), porque es un filtro. Orden: inicio y luego id.
**Motivo:** la agenda de un odontólogo también debe mostrar los feriados, y un rango acotado mantiene la consulta barata sin índice nuevo; el índice se evalúa en 1b-14.

### Cargar el contexto de agenda (1b-14)
- `SchedulingContextLoader.LoadAsync(dentistId, chairId, slot)` carga **exactamente lo que se solapa con el horario pedido**: los bloqueos del odontólogo y de toda la clínica (con `IScheduleBlockRepository.ListAsync`), y las citas `Scheduled` del odontólogo o del sillón (con el nuevo `IAppointmentRepository.ListScheduledOverlappingAsync`), sin seguimiento. El dominio solo revisa solapamientos y las citas seguidas no chocan (RN-04), así que un margen alrededor no cambiaría ninguna decisión.
- Es una clase de Application, no un manejador, y se registra a mano en `AddApplication()`. Hace las dos consultas una tras otra porque comparten el `DbContext`. No revisa que el odontólogo o el sillón existan: lo hará el caso de uso de agendar (1b-15), que los carga.
- No se agregan índices todavía (límite anotado en `docs/traspaso.md`).
**Motivo:** cargar solo lo necesario mantiene la consulta pequeña aunque crezcan las tablas, y separar la carga deja el caso de uso de agendar corto y probado por partes. Si dos solicitudes chocan a la vez, la última palabra la tienen las restricciones `EXCLUDE` (1b-15).

### Agendar cita: caso de uso (1b-15a)
- La tarea se dividió en **1b-15a** (caso de uso, traducción del `23P01` y prueba de concurrencia) y **1b-15b** (endpoints).
- `ScheduleAppointmentHandler` valida en este orden: referencias que existan (`VALIDATION`), RN-06 (un inicio anterior a `ClinicClock.Now`; empezar justo ahora se permite y no hay anticipación mínima) y luego el dominio con el contexto de 1b-14. RN-06 se revisa antes de cargar el contexto.
- **El `23P01` se traduce en dos pasos, para que Application no conozca EF ni Npgsql:** `CitaDentDbContext.SaveChangesAsync` lo convierte en `ScheduleConflictException` (definida en Application) según el nombre de la restricción `EXCLUDE`, y el manejador la convierte en `DomainException` RN-02 o RN-03. Otros errores de base pasan sin cambios.
- **Deadlock entre inserciones simultáneas:** la prueba de concurrencia mostró que dos inserciones que chocan pueden recibir `40P01` (cada revisión de exclusión espera a la otra) en vez de `23P01`. Se activó `EnableRetryOnFailure` de Npgsql (3 reintentos, hasta 5 s; sin paquetes nuevos) en `CitaDentDatabaseOptions`, compartida por la API y las pruebas. Al reintentar, la otra cita ya está confirmada y la base responde `23P01`. Es seguro porque no hay transacciones explícitas.
- La prueba de concurrencia usa dos `DbContext` y una barrera que obliga a ambos a pasar la revisión del dominio antes de guardar; así solo la base puede detener a uno.
**Motivo:** el dominio revisa con lo que ve, pero solo la base garantiza la regla cuando dos personas agendan a la vez, y el usuario debe recibir el mismo RN-02 o RN-03 en los dos casos, nunca un 500.

### Agendar cita: endpoints (1b-15b)
- `POST /api/appointments` es para Admin y Recepción (`StaffWithAgendaAccess`); `GET /api/appointments/{id}` es para cualquier rol. El cuerpo no lleva el fin (RN-01) ni el usuario: `CreatedByUserId` sale del claim `sub` con `User.GetUserId()` (`WebApiRest/Security/ClaimsPrincipalExtensions.cs`). Un token sin `sub` válido es un error del programa (500), porque todos los tokens de la API lo llevan.
- Las pruebas de la API que guardan un autor usan usuarios reales de la base: Recepción con `CitaDentApiFactory.CreateClientForUser(ActiveUser)` y Admin con el token del login del Admin sembrado. No se agregó otro Admin a la fábrica, porque cambiaría las pruebas del último Admin.
**Motivo:** quién agenda tiene que ser quien tiene la sesión, no un dato que el cliente pueda inventar, y la clave foránea `created_by_user_id` exige que exista.

### Cancelar, completar y marcar inasistencia (1b-16)
- `POST /api/appointments/{id}/cancel` (con motivo, RN-08) y `/no-show` son para Admin y Recepción, que llevan la agenda; el odontólogo no. `/complete` usa la política `ClinicalAccess` (Admin y Dentist) y, además, **RN-09 en Application**: un Admin completa cualquier cita; un odontólogo solo la suya, comparando el `sub` del token con `Dentist.UserId`. Los tres responden 200 con la cita.
- El rol de RN-09 sale del token (`User.GetUserRole()`, solo nombres definidos), igual que las políticas.
- **Reglas de tiempo nuevas** (las reglas RN no decían nada; las aprobó Jefferson): se cancela solo **antes** del inicio, y se completa o marca inasistencia solo **desde** el inicio; si no, `VALIDATION` (400). Se revisan solo para una cita `Scheduled`, así que para una cita en otro estado responde RN-07, que explica más. Orden en completar: RN-09, después RN-07 y después la hora.
- Las pruebas de la API guardan las citas pasadas directo en la base con `CitaDentApiFactory.SaveInDatabase`, porque la API no agenda en el pasado (RN-06).
- Dos cambios de estado simultáneos de la misma cita no se detectan; queda como límite en `docs/traspaso.md`.
**Motivo:** quien completa una cita es quien la atendió; las reglas de tiempo evitan marcar como atendida o ausente una cita que no ha llegado, o cancelar una que ya pasó.

### Disponibilidad libre: dominio, caso de uso y repositorio (1b-17b)
- La tarea se dividió en **1b-17b** (dominio, caso de uso y repositorio) y **1b-17c** (endpoint).
- `AvailabilityFinder` (dominio) ofrece inicios **cada 15 minutos desde el inicio de cada tramo** de trabajo, solo si el procedimiento cabe entero en el tramo. Cada inicio incluye sus sillones activos y libres, porque agendar exige uno; sin ninguno libre, no se ofrece. Es solo una consulta: al agendar se revisan otra vez las reglas.
- **Agendar y consultar la disponibilidad comparten las reglas:** las revisiones de bloqueos, odontólogo y sillón (RN-05, RN-02 y RN-03) están ahora en `SchedulingContext` (`IsBlocked`, `IsDentistBusy` e `IsChairBusy`). `Appointment.Schedule` las usa con los mismos errores y en el mismo orden. Una prueba comprueba que se ofrece exactamente lo que `Schedule` acepta en esa cuadrícula.
- El dominio no tiene reloj: recibe `notBefore`, y Application le pasa `ClinicClock.Now`. Empezar justo ahora se permite, como en RN-06. Un día pasado o sin atención da una lista vacía. Un odontólogo o procedimiento inexistente o inactivo da `VALIDATION`, como al agendar.
- `SchedulingContextLoader.LoadForRangeAsync` carga los bloqueos del odontólogo y de la clínica, y las citas `Scheduled` de **todos** los odontólogos en ese día (`ListAllScheduledOverlappingAsync`), porque las de otros también ocupan sillones. Se hace una sola carga por día, no una por cada inicio.
- `ClinicClock.DayRange(day)` convierte un día de la clínica en instantes. Solo lo usa el código nuevo; los dos listados que ya tenían su copia no se tocaron (anotado en `docs/traspaso.md`).
**Motivo:** si cada parte tuviera su propia copia de las reglas, la pantalla podría ofrecer horas que luego se rechazan. La cuadrícula fija da horas regulares y fáciles de leer, aunque deje algún hueco.

### Disponibilidad libre: endpoint (1b-17c)
- `GET /api/appointments/availability` recibe `dentistId`, `procedureId` y `day`, todos obligatorios, y está disponible para cualquier rol, como las demás consultas de la agenda. Agendar sigue siendo solo para Admin y Recepción.
- Los ids son `[Required] Guid?`, como en el `POST`: si falta uno, la respuesta 400 dice cuál. Con `Guid` llegaría un id vacío y el error diría que no existe. El día se lee como texto y solo acepta `yyyy-MM-dd`, igual que en la agenda.
- Las pruebas de la API no repiten la omisión de horas pasadas del mismo día, porque la API usa el reloj real y el resultado dependería de la hora en que se ejecuten; ya se prueba en el dominio y en Application con una hora fija.
**Motivo:** quien consulta la agenda también necesita ver los horarios libres, y un parámetro que falta debe dar un error claro.

### Datos de demostración (1b-18a)
- La tarea 1b-18 se dividió en **1b-18a** (datos de demostración) y **1b-18b** (medir las consultas de agenda). Con 12 pacientes y ninguna cita no se puede medir nada útil: en tablas tan pequeñas PostgreSQL normalmente lee todo, haya índice o no.
- `DemoDataSeeding` (WebApiRest) decide dónde se siembra: solo en `Development` y con `Seed:Demo:Password` configurada. Revisa primero el entorno, así que en los demás la contraseña no tiene efecto. Las cuatro cuentas la comparten; va en user-secrets y nunca en el repo.
- `SeedDemoDataHandler` (Application) siembra solo si no hay odontólogos, sillones, procedimientos ni pacientes, ni siquiera inactivos. Los usuarios no cuentan, porque el Admin inicial se crea antes. Si un correo de demo ya está en uso, no crea nada.
- El manejador usa las entidades y los repositorios, no los demás casos de uso, porque cada uno guarda por separado. Así se guarda una sola vez, todo o nada, y las reglas del dominio (RN-10, RN-12, RN-16) se aplican igual. Los datos están en `DemoDataSet`, separados de la lógica.
- Se agrega un usuario de Recepción para poder agendar aunque no haya un Admin configurado. No hay Admin de demo, porque ya existe `Seed:Admin`. Tampoco hay citas: las fechas fijas quedarían en el pasado.
- Los datos son inventados: correos `@citadent.test` (dominio reservado), teléfonos que empiezan con ocho ceros y cédulas de una secuencia artificial con dígito verificador válido. No se puede garantizar que ninguna cédula coincida con una real, y no se consultan en ningún servicio. La fecha de nacimiento de los menores se calcula desde la fecha actual de la clínica.
- La API no aplica migraciones al arrancar; sigue siendo un paso manual. Con la siembra activada, si faltan las tablas o la base no responde, la API no arranca.
- Las pruebas de la API arrancan en `Development`, que también lee la configuración y los user-secrets de quien las ejecuta. Por eso, antes de cada arranque que pueda sembrar, arrancan la API con las siembras apagadas y comprueban que usa la base temporal.
**Motivo:** quien descarga el proyecto puede probarlo enseguida, sin arriesgar datos existentes ni otros entornos.

### Medir las consultas de agenda (1b-18b)
- **Cómo se midió:** en una base temporal (`citadent_perf`) del contenedor del compose, con las migraciones aplicadas y datos ficticios de `Backend/tools/perf/agenda-load.sql`: 3 odontólogos, 2 sillones, 2000 pacientes, citas de 30 minutos de lunes a viernes de 08:00 a 18:00 (85 % de los turnos ocupados, sin cruces) y bloqueos de odontólogo y de clínica. El SQL de `agenda-explain.sql` es el que genera EF Core, capturado de su registro llamando a los repositorios; se midió con `EXPLAIN (ANALYZE, BUFFERS)`, en la segunda pasada (datos ya en memoria). Los tiempos son solo de PostgreSQL, sin red ni EF.
- **Volúmenes:** realista, 5 años de historia más 6 meses futuros (48 629 citas, 3 960 `Scheduled`, 1 850 bloqueos); estrés, 50 años (446 906 citas, 16 610 bloqueos). Día futuro: 2027-01-13; día pasado: 2024-03-13.
- **Antes (sin índice nuevo):**

  | Consulta | 50 000 citas | 450 000 citas | Plan |
  |---|---|---|---|
  | Agenda, 1 día, todos | 3,5 ms | 19 ms | recorrido completo de `appointments` |
  | Agenda, 1 día, un odontólogo | 1,7 ms | 10,7 ms | índice `dentist_id`: un tercio de la tabla |
  | Agenda, 31 días | 3,7 ms | 19 ms | recorrido completo |
  | Disponibilidad (1 día) | 1,1 ms | 1,2 ms | índice parcial de la `EXCLUDE` (todas las `Scheduled`) |
  | Contexto para agendar | 0,5 ms | 0,6 ms | índices parciales de las dos `EXCLUDE` |
  | Bloqueos (las 4 variantes) | < 0,3 ms | < 1,3 ms | recorrido o índice `dentist_id` |

  Ninguna pasaba de 10 ms con el volumen realista, pero la agenda leía la tabla entera y crecía con la historia: 10 veces más citas, 5 veces más tiempo.
- **Por qué no `starts_at`:** la condición `starts_at < fin` la cumple casi toda la historia, así que PostgreSQL ignoró un índice en `starts_at` (se probó). En cambio, `start < ends_at` solo la cumplen las citas desde ese día, y para hoy y los días siguientes son pocas.
- **Decisión: migración `AddAppointmentEndsAtIndex`** con un índice B-tree `ix_appointments_ends_at`, escrito en SQL porque las columnas son de la propiedad compleja `Slot` (como las `EXCLUDE`). No se tocan las consultas.
- **Después (con el índice):**

  | Consulta | 50 000, día futuro | 450 000, día futuro | 450 000, día pasado |
  |---|---|---|---|
  | Agenda, 1 día, todos | 1,4 ms | 1,8 ms | 8,3 ms |
  | Agenda, 1 día, un odontólogo | 1,7 ms | 3,9 ms | 3,9 ms |
  | Agenda, 31 días | 1,6 ms | 2,9 ms | 9,8 ms |
  | Disponibilidad | 1,0 ms | 1,8 ms | 2,6 ms |
  | Contexto para agendar | 0,4 ms | 0,9 ms | 2,4 ms |

  Con 50 000 citas, un día de hace casi 3 años sigue leyendo la tabla (3,8 ms, igual que antes): el índice solo se usa cuando descarta la mayor parte de la historia. La disponibilidad y el contexto quedaron un poco más lentos con 450 000 citas (PostgreSQL combina el índice nuevo con el de la `EXCLUDE`), siempre por debajo de 3 ms.
- **Bloqueos: sin índice.** Con 16 000 bloqueos (unos 30 veces lo esperable) ninguna variante pasa de 1,5 ms.
- **Alternativa no usada:** reescribir las consultas con `tstzrange(starts_at, ends_at) && tstzrange(...)` y un índice GiST resolvería también los días antiguos, pero cambia los repositorios y EF no lo traduce directamente. Queda para cuando haga falta.
- Prueba: `AppointmentIndexTests` comprueba que las migraciones crean el índice. No hay pruebas de rendimiento en `dotnet test`, porque dependen de la máquina; la medición se repite con los scripts de `Backend/tools/perf/`.
**Motivo:** la agenda del día es la pantalla más usada, y sin índice su costo crecía con cada año de historia; un índice de una columna lo corta sin cambiar código, y donde no se notaba nada (bloqueos) no se agrega.

### Vulnerabilidad en Microsoft.Bcl.Cryptography
- La auditoría de NuGet marcó `Microsoft.Bcl.Cryptography` 10.0.2 con gravedad alta (GHSA-jhxf-6qff-p2jg). No es una referencia directa: la trae `Microsoft.IdentityModel.Tokens` 8.23.0, que usan los JWT.
- Se fija la **10.0.16** (estable, de la línea de .NET 10) en `Infrastructure` y `WebApiRest`; los proyectos de pruebas la heredan por sus referencias. Se descartó la `11.0.0-rc.3`, porque es una versión preliminar de .NET 11.
- Cuando `Microsoft.IdentityModel.*` traiga por sí solo una versión corregida, se puede quitar esta referencia.
**Motivo:** cerrar la vulnerabilidad sin depender de una versión preliminar. `NU1901`..`NU1904` siguen como advertencias en `Directory.Build.props`, así que hay que revisarlas en cada compilación.

### OpenAPI y Swagger UI (1b-19a)
- La tarea 1b-19 se dividió en **1b-19a** (OpenAPI y Swagger UI) y **1b-19b** (pruebas de extremo a extremo).
- El documento lo sigue generando `Microsoft.AspNetCore.OpenApi` (`/openapi/v1.json`). Para verlo se agregó **`Swashbuckle.AspNetCore.SwaggerUI` 11.0.1**, solo la interfaz: licencia MIT, sin dependencias, no genera el documento. Ambos se publican **solo en Development**, en `/swagger`, sin pedir token.
- `BearerSecurityTransformer` (`WebApiRest/OpenApi`) declara el esquema `Bearer` (HTTP, JWT) y lo exige en cada operación sin `[AllowAnonymous]`, porque la política por defecto pide sesión en todo. No documenta qué rol exige cada política ni las respuestas de error (400, 404, 409 y 422 con `code`); queda para cuando el frontend lo necesite.
- Las pruebas (`OpenApiDocumentTests`) leen el documento con `IOpenApiDocumentProvider` (clave `v1`) en vez de pedir `/openapi/v1.json`, porque la fábrica arranca en `Testing` y así no hay que publicarlo en otro entorno. Comprueban el esquema, que todas las operaciones de `/api/` salvo el login lo exigen y que están los endpoints principales.
- `WeatherForecastController`, de la plantilla, sigue en el proyecto y aparece en Swagger; borrarlo queda para una tarea aparte.
**Motivo:** quien prueba la API (o el frontend en 1c) ve en un solo lugar qué endpoints hay y cuáles piden token, y puede llamarlos con su token desde el navegador.

### Pruebas de extremo a extremo de la API (1b-19b)
- `AppointmentJourneyTests` (`Tests/WebApiRest.Tests/EndToEnd`) recorre la API **solo por HTTP y con tokens del login**: sin `SaveInDatabase` ni tokens emitidos por la prueba. El Admin sembrado crea procedimiento, sillón y odontólogo con horario; Recepción (contraseña real) crea un paciente, pide la disponibilidad, agenda en el primer horario ofrecido, ve la cita en la agenda con los nombres, la cancela con motivo y ve que el horario vuelve a ofrecerse. Otra prueba corta comprueba que agendar sin sesión da 401.
- Es **una sola prueba larga**, porque su valor está en encadenar los pasos (cada uno usa los ids que devolvió el anterior); los comentarios numerados y los mensajes de `Assert` dicen dónde falla. Los casos de cada endpoint siguen en sus propias pruebas.
- Usa un día fijo futuro (miércoles 4 de diciembre de 2030), como las pruebas de disponibilidad, porque la API usa el reloj real. No incluye al odontólogo: completar exige que la cita ya haya empezado, lo que con el reloj real no se puede.
**Motivo:** las pruebas por endpoint no muestran que las piezas encajan como las usará el frontend; este recorrido sí, y falla si un paso deja de entregar lo que el siguiente necesita.

### Cierre de la Fase 1b (1b-20)
- **Qué quedó:** API REST con JWT y tres roles (Admin, Recepción, Odontólogo); usuarios con regla del último Admin; catálogo (procedimientos, sillones, odontólogos con horario); pacientes con búsqueda paginada; bloqueos de agenda; agenda, disponibilidad, agendar, cancelar, completar e inasistencia, con RN-01..RN-09 entre dominio, Application y las restricciones `EXCLUDE`; siembra del Admin inicial y datos de demostración; OpenAPI con Swagger UI; consultas de agenda medidas y con el índice que hacía falta.
- **Verificación:** 1191 pruebas (219 de dominio, 336 de Application, 139 de Infrastructure y 497 de la API, incluido el recorrido de extremo a extremo), en verde también con la configuración de la CI (`dotnet build -c Release` y `dotnet test -c Release`) en Windows. La CI corre en Linux al abrir el PR; ese resultado y la etiqueta `fase-1b` (sobre el commit fusionado en `main`) los cierra Jefferson.
- **Deudas que pasan a la siguiente fase** (detalle en "Límites conocidos" de `docs/traspaso.md`): tokens que siguen valiendo tras desactivar o cambiar un usuario; la regla del último Admin sin bloqueo; dos cambios de estado simultáneos de una cita (falta token de concurrencia); los bloqueos no revisan las citas ya agendadas; huecos de la cuadrícula de disponibilidad; búsqueda de pacientes sensible a tildes; la conversión de días copiada en dos manejadores; la agenda de días muy antiguos sin índice útil, y `WeatherForecast` de la plantilla (se borra en 1c).
- No se crean etiquetas para las fases 0 y 1a.
**Motivo:** dejar la fase en un punto claro desde el cual empezar el frontend: qué ofrece la API, cómo se prueba y qué se sabe que falta.

## 2026-12-16

### Proyecto Angular y estructura (1c-01)
- **Sin SSR.** Se quitaron `@angular/ssr`, `@angular/platform-server`, `express` y `@types/express`, junto con `server.ts`, `main.server.ts` y las configuraciones de servidor. La aplicación es una SPA que se compila a archivos estáticos.
- **Estructura:** `core/` (servicios de toda la app; vacía hasta 1c-02), `layout/shell` (encabezado, menú lateral y contenido), `features/<funcionalidad>/` (agenda, patients, catalogs, users, auth) y `shared/` (por ahora, la página "no encontrada"). Las páginas se cargan con `loadComponent` (*lazy*). El login queda fuera del layout.
- **Rutas en español** (`/agenda`, `/pacientes`, `/catalogos`, `/usuarios`, `/login`), porque el usuario las ve en la barra de direcciones; los nombres de archivos y clases siguen en inglés.
- **API en desarrollo:** `environment.apiUrl = '/api'` y `proxy.conf.json` envía `/api` a `http://localhost:5080` durante `ng serve`. Así el backend no necesita CORS en desarrollo; para el despliegue se decidirá entre servir ambos bajo el mismo dominio o configurar CORS.
- **Estilos:** SCSS propio con variables CSS en `styles.scss` (colores, espacios, radio) y foco visible para el teclado. Angular Material se evaluará en 1c-04, al usar el primer formulario o tabla.
- La CI todavía solo cubre el backend; agregar el frontend (`npm ci`, `ng build`, `ng test`) queda para una tarea aparte.
**Motivo:** el token JWT vivirá en el navegador y con SSR los guards y el interceptor tendrían que distinguir entre servidor y navegador, sin ganancia para una aplicación interna detrás de un login.

### Login, token e interceptor (1c-02)
- La sesión (token, vencimiento, rol, nombre y correo) se guarda en **`sessionStorage`**: muere al cerrar la pestaña o el navegador, lo que conviene en computadoras compartidas de recepción. Se pierde al abrir otra pestaña, que pide login de nuevo. El nombre y el correo se leen del token sin validarlo; quien valida es la API.
- `AuthService` (`core/auth`) expone la sesión como *signal*. Al arrancar descarta una sesión vencida o mal formada, y `isAuthenticated()` la cierra si venció mientras la app estaba abierta. No hay un temporizador que cierre la sesión justo al vencer: lo detecta el guard al navegar o el interceptor con el 401.
- `authInterceptor` agrega `Authorization: Bearer` **solo** a las URL de `environment.apiUrl`, para no enviar el token a otros dominios. Ante un 401 (salvo del propio login) cierra la sesión y lleva a `/login?returnUrl=…`; un 403 no cierra la sesión.
- Guards: `authGuard` en el layout (`canActivate` y `canActivateChild`), `roleGuard('Admin')` en `/usuarios` (otro rol va a `/agenda`) y `guestGuard` en `/login`. El login vuelve a `returnUrl` solo si es una ruta interna (empieza con `/`, no con `//` ni `/login`).
- El menú oculta "Usuarios" a quien no es Admin; "Catálogos" lo ven todos porque la API permite leerlos a cualquier rol (se revisa en 1c-05).
- Los mensajes de error del login viven en la propia pantalla hasta que 1c-03 cree el diccionario único.
**Motivo:** la API ya decide qué puede hacer cada rol; el frontend solo evita pantallas que no sirven y no filtra el token fuera de la API.

### Traducción de errores al español (1c-03)
- **Diccionario único** en `Frontend/src/app/core/errors/error-messages.ts`: `ERROR_CODES` (todos los códigos que el backend puede responder: los de `ErrorStatusCodes.cs` más `AUTH-INVALID-CREDENTIALS` e `INTERNAL`) y `ERROR_MESSAGES: Record<ErrorCode, string>`, así que **TypeScript no compila si un código no tiene mensaje**. Incluye los RN que aún no se lanzan (11, 13, 14, 15, 17, 18 y 19) porque el backend ya les asigna estado. RN-04 no está: nunca falla.
- `toErrorMessage(error, entity?)` (`core/errors/api-error.ts`) lee el `code` del `ProblemDetails`; si no hay código (el 401 y el 403 de la autorización de ASP.NET llegan sin cuerpo, un fallo de red llega con estado 0) usa el estado HTTP. Un código desconocido deja un `console.warn` y también cae al estado. **Nunca muestra el `detail` del backend**, que está en inglés.
- `DUPLICATE` y `NOT-FOUND` son genéricos en la API; la pantalla pasa la entidad (`patient`, `procedure`, `chair`, `dentist`, `user`, `appointment`, `scheduleBlock`) para decir qué está repetido o no existe.
- **Códigos con más de una causa:** RN-05 (fuera de jornada o en un bloqueo), RN-10 (cédula o pasaporte), RN-16 (duración o precio) y `DUPLICATE` del odontólogo (correo o licencia) tienen un mensaje que cubre ambas causas. Distinguirlas exige un subcódigo en el backend (deuda); mientras tanto, los formularios validan antes de enviar.
- **Mantenimiento:** la lista se copia a mano del backend. Quien agregue un código en el backend debe agregarlo a `ERROR_CODES` y a la lista de la prueba `api-error.spec.ts`.
- No hay componente visual de errores: cada pantalla muestra el mensaje (1c-04 en adelante) y el pulido llega en 1c-09.
**Motivo:** un solo lugar para redactar y revisar los mensajes, con el compilador cuidando que ninguno falte.

### Pacientes: lista y Angular Material (1c-04a)
- La tarea 1c-04 se dividió en **1c-04a** (lista) y **1c-04b** (formulario, activar y desactivar).
- Se agregó **Angular Material y la CDK 21** (MIT, del equipo de Angular). Motivo principal: el autocompletado de pacientes con búsqueda en el servidor (1c-07), los diálogos (1c-08) y controles accesibles sin escribirlos a mano. Tema M3 en `styles.scss` (`mat.theme`, paleta cian, fuente del sistema, densidad -1); las variables propias siguen para el layout.
- **Peso:** registrar `MatPaginatorIntl` en `app.config.ts` metía todo el paginador en el bundle inicial (607 kB, sobre el presupuesto de 500 kB). Ahora cada página lo pide con `provideSpanishPaginator()` en sus `providers`, y el bundle inicial queda en unos 308 kB. Regla: los proveedores de componentes de Material van en la página que los usa, no en `app.config.ts`.
- **La búsqueda vive en la URL** (`/pacientes?term=…&page=…&inactivos=1`): el botón Atrás, recargar y el `returnUrl` del login la conservan. El buscador espera 300 ms sin teclear antes de cambiar la URL; buscar o cambiar "Incluir inactivos" vuelve a la página 1.
- **Edad:** `clinicToday()` (`core/time/clinic-date.ts`) da el día de hoy en `environment.clinicTimeZone` (`America/Guayaquil`, igual que `Clinic:TimeZone` del backend) con `Intl`, sin librerías; `ageOn()` calcula la edad como el backend (quien nació un 29 de febrero cumple el 28 en años no bisiestos).
**Motivo:** una lista que se puede compartir o recargar sin perder la búsqueda, y una base de componentes accesibles para las pantallas que siguen.

### Pacientes: formulario (1c-04b)
- `/pacientes/nuevo` y `/pacientes/:id` usan la misma pantalla, solo para Admin y Recepción (`roleGuard`). El odontólogo ve la lista sin enlaces; su ficha de solo lectura queda para la Fase 1d (historia clínica).
- **Validación adelantada en el cliente**, copia de la del dominio: cédula con el algoritmo de `EcuadorianId` (RN-10), pasaporte de al menos 5 letras o números, nacimiento no futuro con el día de la clínica, largos máximos y representante con nombre y teléfono para menores de 18 (RN-12, validador del formulario completo con un `ErrorStateMatcher` para que los dos campos muestren el error). Si se cambia la regla en el backend, hay que cambiarla en `patient-validators.ts`.
- Los errores de la API se muestran arriba con `toErrorMessage(error, 'patient')` y además marcan el campo: RN-10 y `DUPLICATE` en el número de documento, RN-12 en el representante.
- `toPatientRequest` recorta los textos, envía los opcionales vacíos como `null` (el `PUT` reemplaza todos los campos) y el pasaporte en mayúsculas, como lo guarda el backend.
- La fecha de nacimiento usa `<input type="date">` nativo: entrega `yyyy-MM-dd` sin `DateAdapter` y el navegador lo muestra en su idioma.
- Al guardar: aviso (`MatSnackBar`) y vuelta a `/pacientes?term=<documento>`, para ver al paciente en la lista.
- Desactivar pide confirmación con `ConfirmDialog` (`shared/confirm-dialog`, reutilizable; el foco empieza en "Cancelar"); activar no la pide.
- Pruebas: los componentes que abren diálogos o avisos usan `provideNoMaterialAnimations()` (`src/app/testing`), porque jsdom no termina las animaciones CSS y los diálogos nunca avisarían que se cerraron.
- Pendiente para 1c-09: avisar si se sale del formulario con cambios sin guardar.
**Motivo:** que la recepción vea el error junto al campo antes de enviar, y que la API siga siendo la que decide.

### Catálogos: pestañas y procedimientos (1c-05a)
- La tarea 1c-05 se dividió en **05a** (pestañas y procedimientos), **05b** (sillones), **05c** (odontólogos) y **05d** (horario semanal).
- `/catalogos` es una página con pestañas (`mat-tab-nav-bar`) y una ruta hija por catálogo: `/catalogos/procedimientos` (la de inicio), `/catalogos/sillones` y `/catalogos/odontologos`. Las dos últimas muestran "Próximamente" hasta sus tareas.
- **Todos los roles ven los catálogos en solo lectura** (a Recepción le sirven la duración y el precio); crear, editar, activar y desactivar solo lo ve el Admin, como exige la API.
- Procedimientos y sillones se editan en un **diálogo** (formularios cortos): crea o edita, se cierra con el resultado y, ante un error de la API, se queda abierto con el mensaje (`DUPLICATE` marca el nombre). Los odontólogos tendrán página propia.
- RN-16 se adelanta en el cliente: duración entera de 1 a **1440 minutos** (el tope es del frontend, para evitar errores de tipeo; el backend solo exige más de cero) y precio de 0 o más con dos decimales como máximo (hasta 99 999 999,99, el `numeric(10,2)` de la base).
- Formato: `formatUsd` (`es-EC`, dólares: "$1.234,50") y `formatDuration` ("1 h 30 min") en `core/format`.
- `requiredText` pasó de `patient-validators.ts` a `core/forms/validators.ts`, junto con `integer` y `maxDecimals`, porque ya lo usan dos funcionalidades.
- Detalle de pruebas: `[mat-dialog-close]` sin valor cierra con `''`; para "Cancelar" se usa `[mat-dialog-close]="undefined"`. El atributo `min` de un `input type="number"` también valida en formularios reactivos (`MinValidator`).
**Motivo:** la recepción consulta precios y duraciones sin poder cambiarlos, y el Admin mantiene el catálogo sin salir de la lista.

### Catálogos: sillones (1c-05b)
- Mismo patrón que procedimientos: lista para todos los roles, "Incluir inactivos" en la URL (`/catalogos/sillones?inactivos=1`) y un diálogo de un solo campo (nombre, obligatorio, máximo 50, recortado) solo para el Admin. Como el `PUT` solo renombra, la acción se llama **"Renombrar"**. `DUPLICATE` (el backend compara sin distinguir mayúsculas) deja el diálogo abierto y marca el nombre.
- **Duplicación consciente:** la página repite la carga con filtro, la recarga y el cambio de estado de `ProceduresPage`. No se extrajo nada común para no tocar procedimientos en esta tarea; queda como candidata de limpieza en 1c-09, cuando los odontólogos (1c-05c) muestren qué parte se comparte de verdad.
**Motivo:** la pantalla más simple del catálogo, coherente con la de procedimientos.

### Catálogos: odontólogos (1c-05c)
- **Página propia** para el formulario, no diálogo: `/catalogos/odontologos/nuevo` y `/catalogos/odontologos/:id`, hijas de `/catalogos` (la pestaña sigue marcada) y solo para Admin (`roleGuard`). La lista, `/catalogos/odontologos`, es para todos los roles. Se borró `CatalogPlaceholder`, que ya no usa ninguna ruta.
- **Alta y edición son distintas:** al crear se pide la cuenta (correo y contraseña inicial de al menos 12 caracteres, con botón Mostrar/Ocultar en lugar de un campo de confirmación) y los datos profesionales; al editar, solo los datos profesionales, porque el `PUT` no recibe el correo ni la contraseña (se cambian en Usuarios) y la respuesta ni siquiera trae el correo.
- **Correo como en el backend:** `accountEmail` (`dentists/dentist-validators.ts`) copia la regla de `User`: una sola "@", algo antes, un punto en el dominio que no sea el primero ni el último y sin espacios. `Validators.email` aceptaba `ana@clinica`, que el backend rechaza con un `VALIDATION` genérico. Pacientes no se tocó. El correo se envía recortado y en minúsculas, como lo guarda el backend; la contraseña, tal como se escribió.
- **`DUPLICATE` ambiguo:** al editar solo puede ser la licencia (no se envía el correo), así que se marca ese campo; al crear se muestra el mensaje que cubre ambas causas sin marcar ninguno. Distinguirlas sigue necesitando un subcódigo en el backend (deuda de 1c-03).
- La lista muestra cuántos días trabaja cada odontólogo ("Sin horario" resaltado, porque sin horario no se le pueden agendar citas). El editor del horario llega en 1c-05d.
- Activar y desactivar están en la lista, como en procedimientos y sillones; la confirmación avisa que el odontólogo tampoco podrá iniciar sesión.
**Motivo:** un formulario con dos secciones y reglas distintas al crear y al editar no cabe bien en un diálogo, y validar como el backend evita errores genéricos.

### Catálogos: horario semanal del odontólogo (1c-05d)
- `/catalogos/odontologos/:id/horario`, **solo Admin** (`roleGuard`), como la API para cambiarlo. Se llega desde "Horario" en la lista y "Editar horario" en el formulario de edición. Recepción verá los horarios en la agenda y la disponibilidad (1c-06 y 1c-07); una vista de solo lectura para otros roles queda para después si hace falta.
- **Un formulario con siete `FormArray`** (lunes a domingo), un bloque `{ start, end }` por fila con `input type="time"` en horas de la clínica. "Guardar horario" envía todo de una vez, porque el `PUT` reemplaza el horario completo; el cuerpo va de lunes a domingo y por hora de inicio, con horas `"HH:mm"` (la API responde `"HH:mm:ss"`).
- **Reglas del dominio adelantadas** en `dentists/working-hours.ts`: `endAfterStart` por bloque (`WorkingHours`) y `noOverlap` por día (`Dentist.SetWeeklySchedule`): los bloques pueden tocarse (12:00 y 12:00), no cruzarse. Si se cambia la regla en el backend, hay que cambiarla ahí.
- **Minutos libres:** `step="900"` solo guía al selector; no se exigen múltiplos de 15 porque el backend no lo hace (la disponibilidad ofrece inicios cada 15 minutos desde el inicio de cada bloque).
- **Guardar sin bloques pide confirmación**, porque el odontólogo queda sin poder recibir citas. La página avisa que cambiar el horario no mueve ni cancela las citas ya agendadas (el backend no las revisa).
- Fuera de alcance, candidatos para 1c-09: "copiar el lunes a los días hábiles" y avisar de cambios sin guardar al salir. Los errores de cada bloque se muestran como texto bajo el bloque, sin anunciarse a lectores de pantalla (revisar en 1c-09).
**Motivo:** el horario se edita y se guarda como un todo, igual que lo trata la API, y los errores se ven en el día afectado antes de enviar.

### Agenda diaria (1c-06a)
- La tarea 1c-06 se dividió en **06a** (agenda diaria) y **06b** (agenda semanal).
- **El estado vive en la URL:** `/agenda?fecha=yyyy-MM-dd&odontologo=<id>`. Sin `fecha` (o con una inválida, como `2026-02-30`) es hoy en la clínica, y "Hoy" la quita de la URL; sin `odontologo`, todos. Se pide `GET /api/appointments` con `from = to = fecha`.
- **Lista ordenada por hora**, no cuadrícula: más simple, accesible y legible en pantallas pequeñas. Columnas Hora, Paciente, Procedimiento, Sillón, Odontólogo (solo cuando se ven todos) y Estado. Se muestran **todos los estados** (Agendada, Completada, Cancelada con su motivo, Inasistencia); las canceladas y las inasistencias se ven atenuadas.
- **El odontólogo ve solo su agenda:** la sesión ahora guarda `userId` (el claim `sub` del token) y la página busca en `GET /api/dentists` la ficha con ese `userId`; el `odontologo` de la URL se ignora y no hay selector. La API le permitiría ver todas; es una decisión de pantalla. Si no se encuentra su ficha activa, se explica en vez de mostrar la agenda de todos. Una sesión guardada antes de este cambio (sin `userId`) se descarta y pide volver a iniciar sesión.
- **Fecha y hora sin librerías** (`core/time/clinic-date.ts`): `clinicTime` muestra un instante en la zona de la clínica (`Intl`, 24 horas), `isClinicDay`, `addDays` (aritmética en UTC, sin horario de verano) y `formatDayLong` ("miércoles, 16 de diciembre de 2026", `es-EC`). El selector de fecha es un `input type="date"` nativo, sin el datepicker de Material ni su adaptador de fechas.
- Fuera de alcance: agendar (1c-07), acciones sobre la cita (1c-08), mostrar la jornada y los bloqueos del día, y refrescar solo.
**Motivo:** la recepción comparte o recarga la agenda de un día y un odontólogo sin perderla, y el odontólogo abre directo la suya.

### Agenda semanal (1c-06b)
- **Selector Día/Semana en la URL:** `/agenda?vista=semana&fecha=yyyy-MM-dd&odontologo=<id>`. Sin `vista` es el día, así los enlaces de 06a siguen valiendo. El selector conserva `fecha`: al volver a Día se ve el mismo día que se tenía.
- **La semana va de lunes a domingo** y es la que contiene `fecha` (`startOfWeek` en `core/time/clinic-date.ts`). Se pide con una sola llamada `GET /api/appointments?from=<lunes>&to=<domingo>`, dentro del máximo de 31 días de la API. "Anterior" y "Siguiente" mueven 7 días; "Hoy" se desactiva mientras la semana visible contiene hoy.
- **La misma lista de 06a, agrupada por día**, no una cuadrícula de 7 columnas, por las mismas razones (legible en pantallas pequeñas y accesible). Se muestran siempre los 7 días, porque la clínica no tiene días fijos de cierre (depende del horario de cada odontólogo); los vacíos dicen "Sin citas". El encabezado de cada día enlaza a su vista diaria, conservando el odontólogo.
- **Cada cita va al día de la clínica de su inicio** (`clinicDayOf`, en `America/Guayaquil`), no al día UTC: `2026-12-17T03:00Z` cae el 16.
- **La tabla se sacó a `features/agenda/agenda-table/`**, un componente de presentación (`items`, `showDentist`, `caption`) que usan las dos vistas.
- Límite: una cita que empieza antes del lunes y termina ya dentro de la semana (cruzando la medianoche del domingo) la devuelve la API, pero no se muestra, porque su inicio cae fuera de los 7 días. Con los horarios de la clínica no debería ocurrir.
**Motivo:** la recepción ve de un vistazo la carga de la semana y salta al día que le interesa, sin perder el filtro ni el día al cambiar de vista.

### Agendar cita (1c-07)
- **Página propia `/agenda/nueva`**, no diálogo, solo para Admin y Recepción (`roleGuard`, como el `POST` de la API). Se llega desde "Agendar cita" en la agenda, que pasa el día (si no es pasado) y el odontólogo que se están viendo: `/agenda/nueva?fecha=yyyy-MM-dd&odontologo=<id>`. Un día pasado o inválido en la URL se cambia por hoy.
- **Una sola pantalla que se va llenando**, sin asistente por pasos: paciente (autocompletado sobre `GET /api/patients`, solo activos, desde 2 letras y tras 300 ms), odontólogo y procedimiento (solo activos, con la duración), y día (no deja elegir días pasados). Al lado del paciente hay un enlace a "Nuevo paciente"; no vuelve solo al formulario.
- **La disponibilidad se pide sola** (`GET /api/appointments/availability`) cuando están el odontólogo, el procedimiento y el día, y otra vez si cambia alguno; cada horario libre es un botón con `aria-pressed`. Sin horarios, se explica por qué puede ser y se ofrece el día anterior o el siguiente.
- **Al elegir una hora se elige el primer sillón libre** de ese horario, que se puede cambiar por otro de sus `freeChairs`. Se envía `startsAt` tal como lo dio la API.
- **Errores de cruce:** si al agendar la API responde RN-02, RN-03, RN-05 o RN-06 (alguien ocupó el horario o la hora pasó desde que se consultó), se muestra el mensaje en español con "Elige otro horario; la disponibilidad se actualizó", se quita la hora elegida y se vuelve a pedir la disponibilidad. Otros errores solo muestran su mensaje.
- Al agendar se muestra "Cita agendada." y se vuelve a la agenda de ese día y odontólogo.
- Límites: los horarios se ofrecen cada 15 minutos, como los da la API (ver "Límites conocidos" en el traspaso); el formulario no permite escribir una hora libre. Si falla la búsqueda de pacientes, la lista queda vacía sin aviso. No se avisa de cambios sin guardar al salir (candidato para 1c-09).
**Motivo:** la recepción agenda viendo solo lo que está libre y, si alguien se le adelanta, ve al instante qué queda sin recargar la página.

### Acciones sobre la cita (1c-08)
- **Un menú (⋮) por cita en la tabla de la agenda**, en las vistas de día y semana, sin página de detalle. `AgendaTable` sigue siendo de presentación: recibe `actionsFor` (qué acciones tiene cada cita) y emite `act`; la página abre los diálogos y llama a la API.
- **Solo se muestran las acciones posibles**, según `availableActions` (`features/agenda/appointment-actions.ts`), que copia lo que acepta la API: solo una cita Agendada cambia de estado (RN-07); Admin y Recepción cancelan antes del inicio y marcan inasistencia desde el inicio; completan Admin y el odontólogo asignado, desde el inicio (RN-09). Recepción no ve "Completar". Si cambian esas reglas en el backend, hay que cambiarlas ahí.
- **La hora se toma al abrir el menú**, así una cita que empieza con la página abierta ofrece sus nuevas acciones. Límite: el botón ⋮ se decide al cargar la agenda, así que para un odontólogo una cita que aún no empezaba no muestra el botón hasta que se actualiza la agenda.
- **Cancelar** abre un diálogo con el motivo (obligatorio, máximo 200 caracteres como `Appointment.CancelReasonMaxLength`, con contador) y muestra los errores ahí. **Completar e inasistencia** piden confirmación (`confirmAction`), porque son estados finales.
- **Después de cada acción** se muestra un aviso y se recarga la agenda, también si hubo error: así, si otra persona ya cambió la cita (RN-07), se ve su estado actual.
- **El `VALIDATION` de tiempo se traduce según la acción**, porque el mensaje genérico no ayuda: al cancelar, "La cita ya empezó y no se puede cancelar…"; al completar o marcar inasistencia, "La cita todavía no empieza.". La API no distingue ese caso de otros `VALIDATION`, pero la pantalla no envía datos inválidos.
**Motivo:** recepción y odontólogos cambian el estado desde la misma agenda donde ven la cita, sin opciones que la API rechazaría.

## 2026-12-18

### Pulido: cambios sin guardar y foco (1c-09a)
- La tarea 1c-09 se dividió en **09a** (cambios sin guardar y foco) y **09b** (anuncios de errores, búsqueda de pacientes que falla y revisión general).
- **`unsavedChangesGuard`** (`shared/unsaved-changes/`, un `canDeactivate`) pregunta "Cambios sin guardar" con el `ConfirmDialog`; el foco empieza en "Seguir editando" y "Salir sin guardar" es la otra opción. Lo usan el formulario de paciente, el de odontólogo, el horario semanal y agendar cita. Cada página implementa `HasUnsavedChanges` con `form.dirty`: lo que carga la página (los datos guardados o el día y el odontólogo de la URL) no cuenta como cambio. Al guardar con éxito, la página marca el formulario como limpio antes de navegar. En el horario, agregar o quitar un bloque marca el formulario como modificado, porque `push` y `removeAt` no lo hacen solos.
- **El guard está en `shared/`, no en `core/forms`** como se propuso al planear la tarea, porque usa `ConfirmDialog` y `core` no depende de `shared`. **El diálogo se carga solo cuando hace falta** (`import()` dentro del guard): `app.routes.ts` es parte del bundle inicial, que pasó de 312,6 kB a 315,0 kB, sin meter el diálogo de Material.
- **Sin sesión no pregunta:** si la sesión venció o la API respondió 401, el interceptor ya cerró la sesión y el usuario va al login sin el aviso (los cambios se pierden; no hay forma de guardarlos sin sesión).
- **Cerrar sesión pregunta:** `Shell.logout` primero navega a `/login` con `info: LOGOUT_NAVIGATION` y cierra la sesión solo si la navegación termina. `guestGuard` deja pasar esa navegación aunque haya sesión. Si el usuario elige "Seguir editando", sigue con su sesión en el formulario.
- **Foco al cambiar de página:** el shell lleva el foco al `<h1>` de la página nueva (con `tabindex="-1"`) o, si no hay, a `<main>`. Solo cuando cambia la ruta, no cuando cambia solo la consulta: buscar pacientes, cambiar de día en la agenda o filtrar no mueven el foco. La primera página tampoco, para que el enlace "Saltar al contenido" siga siendo lo primero. En las páginas hijas de Catálogos el `<h1>` es "Catálogos".
- Límites: cerrar la pestaña o recargar no avisa (haría falta `beforeunload`, con un aviso del navegador que no se puede redactar). Los diálogos de procedimientos y sillones no usan el guard: se cierran con "Cancelar" o Escape, como antes.
**Motivo:** que la recepción no pierda un formulario a medias por un clic en el menú o en "Cerrar sesión", y que quien usa teclado o lector de pantalla empiece cada página por su título.

### Pulido: errores accesibles, búsqueda de pacientes y estado de la agenda (1c-09b)
- **Foco en el primer error al enviar:** `focusFirstInvalid` (`core/forms/`), después del siguiente render, enfoca el primer campo que muestra un error. Lo usan los formularios de paciente, odontólogo, horario y agendar cita cuando el envío se rechaza en el cliente. Busca `.mat-form-field-invalid` además de `aria-invalid="true"`, porque Material no pone `aria-invalid` en un campo obligatorio vacío.
- **Horario semanal:** un `ErrorStateMatcher` marca los dos campos de un bloque cuando el error es del bloque (fin antes del inicio) y todos los del día cuando sus bloques se cruzan, así reciben `aria-invalid` y el borde rojo. Los campos apuntan con `aria-describedby` a los mensajes, que viven dentro de regiones `aria-live="polite"` que existen desde el inicio para que el lector de pantalla los anuncie.
- **Búsqueda de pacientes al agendar:** si falla, la pista del campo dice "No se pudo buscar pacientes…" (el pie del campo de Material ya es `aria-live`); si no hay resultados, la lista muestra una opción desactivada "No hay pacientes activos que coincidan.". Se quitó `distinctUntilChanged` para que volver a escribir el mismo término reintente la búsqueda; el `debounceTime` de 300 ms sigue limitando las llamadas.
- **La agenda anuncia lo que cargó:** un texto oculto con `aria-live="polite"` dice, por ejemplo, "miércoles, 16 de diciembre de 2026: 2 citas." o "Semana del 14 al 20 de diciembre de 2026: 1 cita.". Calla mientras carga y tras un error, que ya tiene su `role="alert"`. No se muestra en pantalla, porque la tabla ya deja ver las citas.
- **Revisión general:** las tablas ya tenían `caption`, las barras de carga su etiqueta y los botones de cada fila nombran su elemento; no hizo falta cambiarlas.
- Fuera de alcance: el refactor común entre procedimientos y sillones, y "copiar el lunes a los días hábiles" en el horario.
- Pruebas: `ng test` a veces falla entero con "Vitest failed to find the runner" antes de correr una sola prueba; con el mismo código, la corrida siguiente pasa. Parece del entorno (el arranque de jsdom en paralelo), no del código.
**Motivo:** que quien usa teclado o lector de pantalla sepa qué corregir y qué cargó, sin depender de ver el color rojo o la tabla.

### Usuarios: lista, rol y estado (1c-09c)
- La tarea de usuarios se dividió en **09c** (lista, rol y estado) y **09d** (alta, correo, nombre y contraseña), para mantener cambios pequeños. `UsersApi` ya trae todos los endpoints de `/api/users`, también los que usará la 09d.
- **`/usuarios`** muestra nombre, correo, rol y estado. Los filtros viven en la URL, como en Catálogos: `?rol=administracion|recepcion|odontologia` (en español, como las rutas; un valor desconocido se ignora) e `?inactivos=1`.
- **Acciones en un menú ⋮ por fila**, como en la agenda: cambiar al otro rol (Admin ↔ Recepción) y desactivar, ambos con confirmación; activar va directo, igual que en Sillones. `LAST-ADMIN` se muestra como aviso con el mensaje del diccionario.
- **Las cuentas de odontólogo no tienen acciones aquí** ("Se gestiona en Catálogos"): la API las rechaza (`VALIDATION`), porque su estado sigue a la ficha del odontólogo. En la 09d tendrán "cambiar correo" y "cambiar contraseña".
- **La cuenta propia no se puede degradar ni desactivar desde la pantalla** (se marca "Tu cuenta" y no tiene menú). La API lo permite si queda otro Admin activo, pero así nadie se deja fuera por un clic. Es una regla solo de la interfaz; para cambiarla hace falta otro Admin.
- Las confirmaciones avisan que una sesión abierta conserva el acceso anterior hasta que su token expira (máximo una hora), el límite ya anotado en `docs/traspaso.md`.
- La tabla solo muestra los campos de `User`; aunque la respuesta trajera un hash, no se mostraría (hay una prueba).
**Motivo:** que el Admin gestione los roles y el acceso de recepción sin tocar la base, sin opciones que la API rechazaría ni la posibilidad de bloquearse a sí mismo.

### Usuarios: alta y edición (1c-09d)
- **`accountEmail` pasó a `core/forms/validators.ts`** (con sus pruebas), porque lo usan Odontólogos y Usuarios; se borró `dentist-validators.ts`, que solo lo tenía. Odontólogos no cambia de comportamiento.
- **`UserDialog` crea y edita.** El alta pide nombre, correo, contraseña inicial (12 o más caracteres, con Mostrar/Ocultar y sin "confirmar", como en Odontólogos) y rol (Recepción por defecto o Administración); las cuentas de odontólogos se siguen creando en Catálogos. El correo se envía sin espacios y en minúsculas; la contraseña, tal cual.
- **Editar envía solo lo que cambió**, primero el correo (lo único que puede fallar por `DUPLICATE`) y después el nombre; si nada cambió, se cierra sin llamar a la API. Si el correo se guarda y el nombre falla, el diálogo queda abierto con "El correo se guardó, pero el nombre no." y reintentar solo envía el nombre. La página recarga la lista al cerrar la edición aunque se cancele, para no esconder un correo ya guardado.
- **El nombre de un odontólogo no se edita aquí** (campo desactivado con la pista de que sigue a su ficha), igual que la API (`VALIDATION`). Su correo y su contraseña sí: el menú ⋮ de los odontólogos y de la cuenta propia ofrece "Editar datos" y "Cambiar contraseña"; la cuenta propia sigue sin cambio de rol ni desactivación.
- **`PasswordDialog`** pone una contraseña nueva sin pedir la anterior (`PUT /{id}/password`) y avisa que la anterior deja de funcionar en ese momento.
- **En la cuenta propia no se cierra la sesión** al cambiar el correo o la contraseña: el diálogo avisa que el dato nuevo vale desde el próximo inicio de sesión.
- `DUPLICATE` marca el campo de correo con el mensaje del diccionario y lleva el foco ahí; un envío con errores enfoca el primer campo inválido (`focusFirstInvalid`).
**Motivo:** que el Admin gestione todas las cuentas desde la aplicación, sin pasos que la API rechazaría y sin perder de vista un cambio guardado a medias.

### Prueba de humo y capturas con Playwright (1c-10a)
- La tarea de cierre se dividió en **10a** (prueba de humo y capturas) y **10b** (CI del frontend, documentación y etiqueta).
- Se agregó **`@playwright/test`** como dependencia de desarrollo; el navegador (Chromium) se instala aparte con `npx playwright install chromium` y queda fuera del repositorio. Los avisos de `npm audit` que aparecen son previos (Vite, a través de `@angular/build`): Playwright solo sumó sus tres paquetes.
- **Base aparte, `citadent_e2e`**, en el mismo contenedor: la base de desarrollo tenía datos cargados a mano y no las cuentas de demostración, y así las capturas siempre muestran los mismos datos ficticios. `e2e/start-api.mjs` la borra y la vuelve a crear (`dotnet ef database drop/update`) y arranca la API en el puerto 5081; **se niega a correr si la cadena de conexión no apunta a `citadent_e2e`**, para no borrar nunca otra base.
- **Los valores del entorno e2e no son secretos:** la contraseña de las cuentas de demo y un Admin de prueba están en `e2e/e2e-config.ts` porque solo sirven en esa base desechable; la clave JWT se genera al azar en cada corrida. Se pasan como variables de entorno y tienen prioridad sobre los user-secrets, que no se tocan.
- `ng serve` corre en el puerto 4201 con `proxy.e2e.json` (hacia la 5081), así que puede convivir con el `ng serve` normal en la 4200. Chromium se abre con `--lang=es-EC`, porque los campos nativos de fecha y hora siguen el idioma del navegador y no el `locale`.
- **`npm run e2e`** (proyecto `smoke`): Recepción inicia sesión, registra un paciente con pasaporte único, agenda una cita en el primer horario libre del siguiente día hábil, la ve en la agenda, la cancela con motivo y cierra sesión; el Admin abre Odontólogos y Usuarios. Cada corrida parte de una base nueva.
- **`npm run capturas`** (proyecto `capturas`): agenda cinco citas por la API (una cancelada) y guarda siete capturas de 1280×800 en `docs/capturas/`: login, agenda del día y de la semana, agendar cita (página completa), ficha de paciente, horario de un odontólogo y usuarios.
- `tsconfig.e2e.json` (referenciado desde `tsconfig.json`) da a `e2e/` y a `playwright.config.ts` los tipos de Node, que ya venían con `@types/node`; sin él, el editor no los reconocía (`node:path`, `__dirname`). No cambia `ng build` ni `ng test`.
- Límites: necesita Docker con `citadent-db` y la herramienta `dotnet-ef`; la primera corrida compila la API. No corre en la CI (necesita API, base y datos levantados); queda para la tarea de despliegue. Se ejecuta en serie (un solo navegador) porque las pruebas comparten la base.
**Motivo:** comprobar el camino principal de la clínica en un navegador real, de punta a punta, sin tocar la base de desarrollo, y tener capturas del README que se pueden regenerar con un comando.

### Cierre de la Fase 1c (1c-10b)
- **Qué quedó:** aplicación Angular 21 con Angular Material, en español y con menú por rol: login con sesión en `sessionStorage`; agenda del día y de la semana con filtro por odontólogo; agendar con disponibilidad y sillón libre; cancelar, completar y marcar inasistencia; pacientes (búsqueda, alta, edición, activar y desactivar); catálogos (procedimientos, sillones, odontólogos y su horario semanal); usuarios (alta, correo, nombre, contraseña, rol y estado). Errores de la API traducidos en un solo diccionario, aviso de cambios sin guardar, foco al cambiar de página y en el primer error, y anuncios para lector de pantalla.
- **CI:** nuevo trabajo `frontend` en `.github/workflows/ci.yml` (Node 24, `npm ci`, `ng test` y `ng build`), en paralelo con el del backend. Se verificó en local con una copia limpia del frontend (`npm ci`, 485 pruebas y build); la primera corrida real será en el próximo PR.
- **Lockfile y versión de npm:** la primera corrida de la CI falló en `npm ci` con "Missing: @emnapi/core@1.11.3 / @emnapi/runtime@1.11.3 from lock file". El lockfile lo había escrito npm 11.6.2 (el local), que omite esas dependencias *peer* opcionales de `@napi-rs/wasm-runtime` (un binario WebAssembly opcional de las herramientas de Angular); el npm más nuevo de la CI las exige. Se regeneró `package-lock.json` con npm 11.21 (`npm install --package-lock-only`): agrega esas dos entradas y reordena marcas `peer`, sin cambiar ninguna versión. Con el lockfile nuevo, `npm ci` pasa con npm 11.6.2, 11.21 y 12. Conviene actualizar npm en local (`npm install -g npm@11`) para que futuros lockfiles salgan completos.
- **Verificación al cierre:** 485 pruebas del frontend, 1191 del backend y la prueba de humo de Playwright (`npm run e2e`), todas en verde.
- **Documentación:** el README suma "Cómo correr el frontend", capturas y las pruebas del frontend; `docs/traspaso.md` suma la sección Frontend, el siguiente paso (hito MVP y Fase 1d) y los límites del frontend.
- **Etiquetas:** `fase-1c` (anotada) en el commit de cierre de la rama `frontend-desarrollo`, que sigue sirviendo tras fusionar a `main` sin squash. También se crea ahora `fase-1b`, que faltó al cerrar esa fase, sobre `a1502a6` (`docs: mark task 1b-20 as done`). Ambas solo en local hasta que Jefferson decida subirlas.
- **Deudas que pasan a la siguiente fase** (detalle en "Límites conocidos" de `docs/traspaso.md`): la prueba de humo fuera de la CI; la sesión que no se comparte entre pestañas; recargar con un formulario a medias no avisa; el fallo intermitente del runner de Vitest en local; y las deudas de la API que ya venían de la 1b. `WeatherForecastController` sigue pendiente de borrar.
**Motivo:** dejar la fase en un punto claro desde el cual desplegar el MVP o seguir con la parte clínica: qué hace la aplicación, cómo se prueba de punta a punta y qué se sabe que falta.

### Limpieza de la plantilla
- Se borraron `WeatherForecastController` y `WeatherForecast.cs`, que venían de la plantilla de ASP.NET y salían en Swagger. `WebApiRest.http` cambia su única petición (`GET /weatherforecast/`) por `POST /api/auth/login`, con correo y clave en variables de marcador (`change-me`): la clave real se pone solo en local y nunca se sube.
**Motivo:** que la API publique solo endpoints de CitaDent antes del despliegue del MVP.

### API en contenedor (mvp-01)
- El hito MVP se dividió en cinco tareas (`mvp-01` a `mvp-05`). El hosting se elige después de tener la imagen, que sirve para casi cualquier proveedor.
- **Se corrigió el Dockerfile de la plantilla de Visual Studio.** Copia los cuatro `.csproj` y `Directory.Build.props` antes de restaurar, para reutilizar los paquetes en caché, y publica en un solo paso. Conserva la fase `base` (la usa Visual Studio) y el usuario sin privilegios. Solo expone el 8080: el HTTPS lo pondrá el hosting.
- **`appsettings.Development.json` ya no entra en la imagen** (`.dockerignore`), ni `Tests/` ni `tools/`. Toda la configuración propia del entorno llega por variables; sin `Jwt__SigningKey` la API no arranca.
- **El servicio `api` del compose usa el perfil `api`**, así que `docker compose up -d` sigue levantando solo la base. La clave JWT no se marca como obligatoria en el compose porque Docker la exigiría también para levantar solo la base. El puerto 8080 solo se abre en `127.0.0.1`.
- **`.env.example` entra al repo** (antes git lo ignoraba); `.env` sigue ignorado.
- **Pendiente para `mvp-04`:** la API avisa que no conoce el puerto HTTPS para redirigir. No afecta en local; detrás del proxy del hosting habrá que revisar las cabeceras reenviadas.
**Motivo:** tener una imagen sin secretos, probada en local, antes de elegir dónde publicarla.

### Migraciones y datos de demostración al arrancar (mvp-02)
- **`Database:MigrateOnStartup=true` aplica las migraciones pendientes** antes de crear el Admin y sembrar, para no depender de que el hosting permita ejecutar `dotnet ef`. Apagado por defecto: en local se sigue usando `dotnet ef database update`.
- **Una migración que falla detiene el arranque**: es preferible a una API que funciona con una base a medias. EF Core toma un bloqueo en la base, así que dos copias no migran a la vez.
- **El usuario de la base necesita permiso para cambiar tablas.** Es aceptable en una demo; en un consultorio real convendría migrar en un paso aparte, con otro usuario.
- **Fuera de Development, los datos de demostración exigen `Seed:Demo:Enabled=true` y la contraseña**, para que no aparezcan por accidente. `Enabled` sin contraseña detiene el arranque. En Development basta con la contraseña, como antes.
- **`StartupOptions` lee y valida las opciones antes de tocar la base**: un valor distinto de `true` o `false` detiene el arranque sin cambiar nada. Vacío equivale a no configurado, porque Docker Compose pasa así las variables sin valor.
- En el primer arranque sobre una base vacía, EF Core escribe un `fail` en el log al buscar la tabla `__EFMigrationsHistory`, que aún no existe. Es esperado y no se repite.
**Motivo:** que una base recién creada en el hosting quede lista para la demo con solo configurar variables, sin arriesgar una base con datos.

### Frontend para producción (mvp-03)
- **La API entrega el Angular compilado**, en vez de publicarlo aparte: una sola dirección, un solo servicio y sin CORS. A cambio, un cambio solo del frontend obliga a publicar la imagen completa, y la pantalla no carga si la API está dormida.
- **No cambió código del frontend**: ya llamaba a `/api` sin dominio.
- **Toda ruta fuera de `/api` que no sea un archivo devuelve `index.html` sin pedir token** (`FrontendHosting`), para que recargar o compartir una pantalla funcione. Una ruta inexistente de `/api` responde 401 o 404 como antes, nunca la página.
- **Caché:** `index.html` se revalida siempre (`no-cache`); los archivos con versión en el nombre se guardan un año.
- **Sin `wwwroot/index.html`, la API se comporta como antes.** Es el caso en desarrollo, donde se sigue usando `ng serve`.
- **La imagen se construye desde la raíz del repo**, porque necesita `Backend/` y `Frontend/`; por eso `.dockerignore` pasó a la raíz y el `.csproj` declara `DockerfileContext` para Visual Studio (ese perfil no se probó).
- **Verificación:** la prueba de humo de Playwright pasó contra el contenedor, con una base temporal y una configuración fuera del repo.
**Motivo:** la forma más simple de publicar la demo en un hosting gratuito, con una sola dirección que compartir.

### Hosting de la demo (mvp-04)
- **Render para la aplicación y Neon para la base**, ambos en Virginia. El PostgreSQL gratuito de Render vence a los 30 días; el de Neon es permanente y admite `btree_gist`, que necesitan las restricciones contra cruces.
- **`render.yaml` describe el servicio** y deja los secretos fuera (`sync: false`); Render genera la clave JWT. El despliegue automático queda apagado hasta `mvp-05`.
- **La contraseña de demostración es pública a propósito**, para que cualquiera pueda probar la aplicación. Ninguna cuenta de demostración es Admin; la del Admin es privada.
- **`ASPNETCORE_FORWARDEDHEADERS_ENABLED`** hace que la API reconozca el HTTPS que termina en el proxy de Render, sin cambiar código.
- **Se usa la conexión directa de Neon**, no la del pooler, porque la API migra al arrancar.
- **Medido en local con 512 MB y 0.1 CPU:** primer arranque con migración y siembra, 56 s; reinicio, 28 s; login, 3 a 6 s; unos 80 MB de memoria. No se reducen las iteraciones de PBKDF2 para acelerar el login.
- **Riesgo conocido:** el login no limita los intentos. Conviene una tarea propia.
**Motivo:** una demo pública gratuita que no caduca, sin secretos en el repositorio.

### Publicación automática (mvp-05a)
- **Render publica `main` con `autoDeployTrigger: checksPass`**: espera a que pasen todos los checks de GitHub del commit. Se descartó un deploy hook llamado desde Actions porque obliga a guardar la URL del hook como secreto en GitHub y a mantener un paso más en la CI.
- **La prueba de humo de Playwright corre en la CI** (trabajo `e2e`) igual que en local: PostgreSQL de servicio en el puerto 5433, `dotnet-ef` para recrear `citadent_e2e`, la API y `ng serve` levantados por `playwright.config.ts`. Si falla, el informe y las trazas quedan como artefacto 7 días.
- **Los trabajos corren en paralelo**, sin `needs:`: `checksPass` ya espera a todos.
- **Límite:** la prueba corre contra `ng serve` y no contra la imagen de Docker que publica Render; un fallo propio de la imagen (por ejemplo, del Dockerfile) solo se ve en el despliegue, que en ese caso no reemplaza la versión anterior.
**Motivo:** que un cambio en `main` se publique solo, y nunca con la CI en rojo.

### Cierre del hito MVP (mvp-05b)
- **Qué quedó:** la demo pública en https://citadent-4zuj.onrender.com (Render, contenedor con la API y el Angular compilado) con la base en Neon. Migra y siembra al arrancar, sin secretos en el repo, y se publica sola desde `main` cuando la CI (backend, frontend y la prueba de humo de Playwright) está en verde.
- **Primer despliegue:** falló con `open Dockerfile: no such file or directory` porque el servicio se había creado como Web Service, que no lee `render.yaml`. Se creó de nuevo como Blueprint; quedó en la tabla de errores de `docs/despliegue.md`.
- **Primera corrida del trabajo `e2e`:** falló con `NETSDK1004` porque `dotnet ef` no restaura los paquetes y el runner no tiene `obj/`. Se agregó `dotnet restore` antes; se reprodujo y se comprobó en una copia limpia del repo.
- **Pruebas que dependían de la fecha:** dos pruebas de `agenda-page.spec.ts` esperaban `fecha` en la URL para días futuros fijos, pero la página la quita cuando el día es hoy: fallaron el 2026-12-23 y habrían fallado el 2027-01-04. Ahora usan días pasados. Como la primera dejaba una petición abierta, las demás pruebas caían en cadena con "Cannot configure the test module". El arreglo se hizo en `backend-desarrollo` por rapidez, aunque es del frontend.
- **Verificación al cierre:** 1215 pruebas del backend, 485 del frontend y la prueba de humo, en verde en local y en la CI; el merge del PR #13 se publicó solo (Auto-Deploy de `8a02585`) y `/health` responde `Healthy`.
- **Etiqueta:** `mvp` (anotada) en el commit de cierre, solo en local hasta que Jefferson decida subirla.
- **Deudas** (detalle en "Límites conocidos" de `docs/traspaso.md`): fijar el SDK con `global.json`, limitar los intentos de login, la prueba de humo que no usa la imagen de Docker, la publicación con la CI en rojo sin probar y la demo sin reinicio automático de datos.
**Motivo:** dejar el MVP publicado y documentado, con un camino claro hacia la Fase 1d.

### Historia clínica y notas: dominio (1d-01)
- **`MedicalHistory` y `ClinicalNote` son entidades aparte, cada una con `PatientId`**, en `Domain/Clinical`, y no una colección de notas dentro de la historia: se guardan y se consultan por separado, y en la 1d-06 la nota se podrá ligar a la cita sin cargar la historia.
- **Una historia por paciente**, con todos los campos opcionales: tipo de sangre (`BloodType`, enum de A+ a O−, `byte` desde 1, como `DocumentType`), alergias, antecedentes médicos, medicamentos actuales y observaciones, cada texto de hasta 1000 caracteres. `Update` reemplaza la historia completa (un texto vacío borra el campo) y, como `Patient.Update`, valida todo antes de asignar. Que haya una sola por paciente lo garantizará la base (1d-03).
- **Las notas solo se agregan:** no hay edición ni borrado; una corrección es una nota nueva, como en un registro clínico en papel y en la línea de RN-14. El texto es obligatorio (hasta 4000 caracteres) y `WrittenAt` lo pasa quien llama (el dominio no tiene reloj) y se guarda en UTC. Todavía no tiene `AppointmentId`: se agrega en la 1d-06.
- **RN-15 (quién ve las notas) no está en el dominio:** es de Application y se implementa con los casos de uso (1d-04).
**Motivo:** empezar la parte clínica por un modelo simple y probado, sin persistencia, que deje abiertas las decisiones de la 1d-03 a la 1d-06.

### Odontograma: dominio (1d-02)
- **Se guardan los cambios, no el estado:** cada `OdontogramEntry` lleva paciente, odontólogo, pieza, cara, estado y `RecordedAt` (UTC, lo pasa quien llama). No hay edición ni borrado (RN-14); una corrección es un cambio nuevo. `Odontogram` calcula el estado actual: vale el cambio más reciente de cada pieza y cara, y si dos tienen la misma fecha desempata el id, para que el resultado no dependa del orden de carga.
- **`ToothNumber` valida la numeración FDI** (RN-13): cuadrantes 1 a 4 con 8 piezas y 5 a 8 con 5. Un rango 11–85 no basta, porque aceptaría 19, 20 o 56.
- **Cinco caras:** palatina es la lingual de las piezas superiores e incisal es la oclusal de las anteriores; el nombre lo elegirá la interfaz.
- **La cara es opcional:** sin cara, el estado es de la pieza completa (presente, ausente, corona, extracción indicada); con cara, sana, caries, restauración, sellante o fractura. Un estado en el lugar equivocado da `VALIDATION`; una pieza o cara inválida, `RN-13`.
- **Las caras y la pieza completa son independientes:** una corona no borra lo registrado en las caras, y no se rechazan combinaciones como caries en una pieza ausente, porque ninguna regla lo pide.
- **Límite:** un solo estado de pieza completa a la vez; por eso no se incluye la endodoncia, que suele coexistir con una corona.
**Motivo:** cumplir RN-14 por diseño y evitar cambiar la tabla cuando se necesiten las piezas ausentes.

### Persistencia de la parte clínica (1d-03)
- **Tres tablas en una migración (`AddClinicalTables`):** `medical_histories`, `clinical_notes` y `odontogram_entries`. Solo agrega tablas.
- **La base garantiza una historia por paciente** con el índice único de `patient_id`.
- **La base repite los límites de RN-13** con restricciones `CHECK`: piezas FDI, caras de 1 a 5 y estados 1 a 5 solo con cara o 6 a 9 solo sin ella. Una prueba compara las piezas que acepta la base con las que acepta el dominio. Agregar un estado nuevo exige una migración que cambie `ck_odontogram_entries_condition`.
- **No se borra un paciente ni un odontólogo con registros clínicos** (`RESTRICT`), en la línea de RN-11.
- **Índices por paciente y fecha** en notas y odontograma, porque siempre se leen por paciente.
- **Sin trigger contra modificaciones:** RN-14 la cumple el dominio, que no ofrece edición; un trigger complicaría corregir o limpiar los datos de la demo.
- **Los repositorios quedan para la 1d-04**, cuando los casos de uso definan qué necesitan.
**Motivo:** proteger los datos clínicos también en la base, sin adelantar decisiones de los casos de uso.

### Permisos clínicos e historia clínica en la API (1d-04a)
- **La 1d-04 se dividió en tres:** historia clínica (a), odontograma (b) y notas (c), porque sus permisos son distintos.
- **Permisos de la parte clínica:**

| | Odontólogo | Admin | Recepción |
|---|---|---|---|
| Historia clínica | lee y escribe | lee | sin acceso |
| Odontograma | lee y escribe | lee | lee |
| Notas clínicas | lee y escribe | lee | sin acceso (RN-15) |

- **Solo escribe el odontólogo** (política nueva `DentistOnly`): las notas y los cambios del odontograma exigen un odontólogo como autor, y el Admin no lo es. La historia sigue la misma regla, aunque no guarda autor.
- **Recepción no ve la historia clínica:** RN-15 solo restringe las notas, pero alergias y medicamentos son datos sensibles que no necesita para agendar. El odontograma sí lo verá, porque servirá para los presupuestos de la fase 2.
- **Un paciente sin historia responde 200 con los campos vacíos**, y no 404, para que 404 signifique siempre que el paciente no existe.
- **`PUT` crea o reemplaza la historia completa**, también de pacientes inactivos, como la edición de sus datos.
**Motivo:** dar a cada rol solo los datos clínicos que necesita, con una regla de escritura única.

### Odontograma en la API (1d-04b)
- **El autor y la fecha no se aceptan del cliente:** el odontólogo se busca por el usuario del token (`IDentistRepository.GetByUserIdAsync`) y la fecha sale de `ClinicClock`. Un usuario con rol Dentist sin ficha de odontólogo recibe `VALIDATION`.
- **Un cambio por petición**, como se usará en la pantalla (tocar una cara y elegir su estado). Guardar varios juntos se puede agregar después sin romper este endpoint.
- **Cualquier odontólogo registra cambios en cualquier paciente**, sin exigir una cita previa: ninguna regla lo pide y cada cambio deja constancia de su autor.
- **`GET` devuelve el estado actual y el historial juntos:** el estado se calcula a partir de todos los cambios, así que separarlos no ahorraría lecturas. Los nombres de los odontólogos (también inactivos) son los actuales, como en la agenda.
- **No hay `PUT` ni `DELETE`** (RN-14): una corrección es un cambio nuevo.
- **Pieza fuera de la numeración FDI: 422 `RN-13`.** Una cara o un estado con un nombre desconocido da 400 `VALIDATION`, porque se rechaza al leer el JSON.
**Motivo:** que el historial clínico sea confiable y que la pantalla del odontograma se arme con una sola petición.

### Notas clínicas en la API (1d-04c)
- **RN-15 se valida en Application** (`ListClinicalNotesHandler`), como dice la regla: solo Odontólogo y Admin leen las notas. El `GET` no lleva política de rol a propósito, para que el 403 de Recepción incluya el código `RN-15`. Se revisa antes de buscar al paciente, así que tampoco revela si existe.
- **Escribir usa la política `DentistOnly`**, como el resto de la parte clínica; ese 403 no lleva código de regla.
- **Un odontólogo ve las notas de sus colegas:** RN-15 habla del rol, y para atender hace falta el historial completo.
- **Las notas se paginan** (20 por defecto, máximo 100), de la más reciente a la más antigua: cada una puede tener 4000 caracteres y se acumulan por años.
- **Autor y fecha como en el odontograma:** salen del token y del servidor. No hay `PUT` ni `DELETE`.
- **Las notas todavía no se ligan a una cita:** es la 1d-06.
**Motivo:** cumplir RN-15 donde se puede probar sin HTTP y con un error que la interfaz ya sabe traducir.

### Pantalla del odontograma: ver (1d-05a)
- **La 1d-05 se dividió en tres:** ver el odontograma (a), registrar cambios (b) y la pantalla de la historia clínica (c), que faltaba en el plan aunque su API ya existía.
- **`/pacientes/:id/odontograma`, para todos los roles**, como la API. Se llega desde la columna "Clínica" de la lista de pacientes, que es el primer enlace que ve el odontólogo ahí. La pieza elegida vive en la URL (`?pieza=16`); un número que no es FDI se ignora.
- **Gráfico en SVG propio, sin librerías:** cada pieza es un cuadrado con sus cinco caras. La vestibular mira hacia afuera y la mesial, a la línea media (`surfaceAt`, probado en los ocho cuadrantes). La derecha del paciente queda a la izquierda de la pantalla.
- **Rojo para lo que requiere atención y azul para lo ya tratado**, siempre con una letra o marca y leyenda, para no depender del color. Lo no registrado queda en blanco, distinto de "sana".
- **Cada pieza es un botón** con su estado en palabras ("Pieza 16: oclusal con caries"). Límite: con teclado hay que recorrerlas una a una con Tab (32, o 52 con las temporales).
- **Nombres según la pieza:** palatina en las superiores y lingual en las inferiores; incisal en incisivos y caninos, y oclusal en las demás.
- **Las piezas temporales se muestran al entrar** solo si el paciente es menor de edad o ya tiene registros en ellas; una casilla las muestra u oculta.
- **`min-width: 0` en el contenido del layout:** sin eso, el gráfico ensanchaba toda la página en pantallas pequeñas en vez de desplazarse en su recuadro.
**Motivo:** que cualquier rol entienda de un vistazo el estado de la boca y su historia, con teclado, lector de pantalla o teléfono.

### Pantalla del odontograma: registrar cambios (1d-05b)
- **Un botón "Cambiar" por cara y por pieza completa** en el detalle, solo para el odontólogo, que abre un diálogo con los estados posibles. Se descartó elegir sobre el gráfico: en un teléfono las caras son muy pequeñas, y un error queda en un historial que no se borra.
- **El diálogo solo ofrece lo que la API acepta** para esa parte (`SURFACE_CONDITIONS` o `WHOLE_TOOTH_CONDITIONS`) y desactiva el estado actual, para no llenar el historial de repetidos. La API sí acepta repetir un estado: es una regla de la pantalla.
- **Después de registrar se vuelve a pedir el odontograma completo**, en vez de agregar el cambio en memoria, para traer también lo que haya registrado un colega. El gráfico sigue en pantalla, con la misma pieza y las mismas filas. Si esa recarga falla, se avisa que el cambio sí se guardó y se ofrece actualizar, para que nadie lo registre dos veces.
**Motivo:** registrar rápido y con pocas posibilidades de error, porque una corrección siempre deja rastro (RN-14).

### Pantalla de la historia clínica (1d-05c)
- **Abre en modo lectura, con un botón "Editar" para el odontólogo.** Guardar reemplaza la historia completa y no se conserva la versión anterior, así que conviene evitar cambios accidentales. El Admin usa la misma vista sin el botón, y Recepción no entra (guard por rol, además de la API).
- **Vacío se muestra como "Sin registro"**, distinto de "Ninguna conocida": lo primero es que no se sabe, lo segundo es que ya se preguntó. Las alergias registradas se destacan, salvo que el texto sea exactamente "Ninguna conocida".
- **Pestañas "Odontograma" e "Historia clínica"** (`clinical-nav`) en las dos pantallas. Recepción no las ve, porque solo tiene acceso al odontograma.
- **Sin aviso de edición simultánea:** si dos personas editan la misma historia, gana la última en guardar. Detectarlo exige control de concurrencia en el backend.
**Motivo:** que lo importante (las alergias) se vea primero y que editar sea una acción deliberada.

### Nota clínica ligada a la cita (1d-06a)
- **La 1d-06 se dividió en tres:** API (a), pestaña de notas (b) y nota desde la agenda (c).
- **La cita es opcional** (`clinical_notes.appointment_id` acepta nulos): las notas anteriores siguen siendo válidas y se puede anotar algo fuera de una consulta.
- **Con cita, el dominio exige que esté Completada y que firme su odontólogo asignado** (`ClinicalNote.CreateForAppointment`); si no, `VALIDATION`, porque no hay una RN para esto. El paciente se toma de la cita, así que nunca pueden no coincidir. Un colega puede escribir una nota sin cita.
- **Una cita inexistente o de otro paciente responde 404** (Application), sin distinguir los dos casos.
- **Varias notas por cita:** las notas no se editan, así que una corrección es otra nota. Por eso el índice no es único.
- **`GET` devuelve `appointmentStartsAt`**, para mostrar de qué consulta es la nota sin otra petición. Las citas de una página se leen en una sola consulta.
**Motivo:** saber qué se hizo en cada consulta y que lo firme quien atendió, sin obligar a que toda nota tenga una cita.

### Pestaña de notas clínicas (1d-06b)
- **Desde esta pestaña se escriben notas sueltas.** Las de una consulta se escribirán desde la agenda (1d-06c), donde la cita ya está elegida; elegirla aquí exigiría un endpoint con las citas del paciente. Las que sí tienen cita muestran la fecha de la consulta.
- **La página va en la URL (`?page=2`)**, como en la lista de pacientes. Si la página ya no existe, se pasa a la última.
- **Al guardar se vuelve a la primera página**, donde está la nota nueva. Si la lista no se puede actualizar, se avisa que la nota sí se guardó, para que nadie la escriba dos veces.
**Motivo:** leer el historial rápido y escribir sin sorpresas, porque una nota no se edita ni se borra.

### Nota de la consulta desde la agenda (1d-06c)
- **"Escribir nota" es una acción más del menú de la cita** (`availableActions`): solo en citas Completadas y solo para su odontólogo asignado, igual que en la API. Sigue disponible aunque ya haya una nota, porque una corrección es otra nota.
- **Al completar una cita, el odontólogo recibe el ofrecimiento de escribirla** en el mensaje de confirmación (10 segundos). No se abre sola: completar y escribir son dos cosas, y puede hacerlo después desde el menú.
- **Con texto escrito, Escape o un clic fuera no cierran el diálogo**, y "Volver" pide confirmación.
- **Los mensajes con botón se retiran al salir de la agenda**, para que no ofrezcan algo fuera de contexto.
**Motivo:** que la nota quede ligada a la consulta sin tener que buscar la cita, y en el momento en que el odontólogo la termina.

### Cierre de la Fase 1d (1d-07)
- **Qué quedó:** historia clínica (una por paciente), odontograma con numeración FDI y su historial, y notas clínicas, sueltas o ligadas a una cita completada; en el dominio, la base, la API y las pantallas. RN-13 y RN-14 están en el dominio y RN-15 en Application.
- **Permisos:** el odontólogo lee y escribe; el Admin solo lee; Recepción solo ve el odontograma.
- **La prueba de humo suma un paso clínico:** una odontóloga registra una caries y escribe una nota. Así la CI también protege esta parte antes de publicar.
- **Capturas:** se agregan `odontograma.png` e `historia-clinica.png`; `npm run capturas` registra antes los datos ficticios que muestran.
- **Verificación al cierre:** 1409 pruebas del backend, 605 del frontend y la prueba de humo, en verde en local. La CI todavía no corrió sobre esta fase: lo hará en el PR a `main`.
- **Al publicar** se aplican solas las migraciones que falten en la base de la demo, entre ellas `AddClinicalTables` y `AddClinicalNoteAppointment`. Solo agregan tablas, una columna que acepta nulos e índices, así que no tocan los datos existentes.
- **Demo pública:** cualquiera con la contraseña puede escribir registros clínicos que la aplicación no borra. Se acepta y se avisa en el README; la base se puede vaciar cuando haga falta.
- **Etiqueta:** `fase-1d` (anotada) en el commit de cierre, solo en local hasta que Jefferson decida subirla.
- **Deudas** (detalle en "Límites conocidos" de `docs/traspaso.md`): sin control de edición simultánea en la historia; la base no impide alterar notas ni odontograma a quien tenga acceso directo; un solo estado de pieza completa a la vez; y la agenda no marca qué citas ya tienen nota.
**Motivo:** dejar la parte clínica completa, probada y documentada antes de publicarla y empezar la Fase 2.

### Límite de intentos de login (mvp-06)
- **10 intentos por minuto y por IP** en `POST /api/auth/login`, con el rate limiter de ASP.NET Core: ventana fija y sin cola. Se configura en `LoginRateLimit` (`appsettings.json`). Cuenta también los logins correctos, porque se decide antes de revisar la contraseña; así también se ahorra el costo de PBKDF2.
- **Al superarlo responde 429** con `ProblemDetails`, `code: TOO-MANY-ATTEMPTS` y `Retry-After`.
- **La IP real se lee de `CF-Connecting-IP`** (`ForwardedHeaders__ClientIpHeader` en `render.yaml`), que escribe Cloudflare, delante de Render. Se descartó `X-Forwarded-For`: ASP.NET toma su último valor, que puede ser el de un proxy, y el primero podría falsificarlo el cliente. Sin `ASPNETCORE_FORWARDEDHEADERS_ENABLED`, como en local, la cabecera se ignora.
- **Pendiente de comprobar en Render:** que esa cabecera llegue a la API. Si no llega, el límite puede ser común para todos los visitantes. Los pasos están en la sección 5 de `docs/despliegue.md`.
- **Las direcciones IPv6 se agrupan por red /64**, para que cambiar de dirección dentro de la misma red no evite el límite.
- **Límites:** el contador vive en memoria (se reinicia con el servicio y no se comparte entre copias), un consultorio con una sola IP pública comparte los 10 intentos, y un ataque repartido entre muchas IP no se frena; eso pediría un límite por cuenta.
**Motivo:** frenar la fuerza bruta contra las contraseñas en una demo pública, sin agregar paquetes ni servicios.
