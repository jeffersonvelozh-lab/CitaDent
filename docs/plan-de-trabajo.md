# Plan de trabajo de CitaDent

Cada tarea es pequeña (idealmente una sesión de Claude Code) y termina con una **puerta de revisión**: Jefferson revisa el código, corre las pruebas y aprueba antes de pasar a la siguiente.

**Formato de cada tarea:** ID · qué se hace · criterio de aceptación (CA).
**Estado:** `[x]` hecho, `[ ]` pendiente.

## Cómo pedirle cada tarea a Claude Code
```
Lee CLAUDE.md, docs/traspaso.md y docs/plan-de-trabajo.md.
Haz solo la tarea 1b-03. Primero dime tu plan (archivos, pruebas, dudas) y espera mi aprobación.
```

---

## Fase 0: Cimientos `[x]`
Repo, Docker Compose con PostgreSQL, solución .NET, CI en GitHub Actions, `/health`.

## Fase 1a: Dominio y base de datos `[x]`
Entidades Procedure, Patient, Dentist, Chair, ScheduleBlock, Appointment; restricciones `EXCLUDE`; 131 pruebas en verde.

---

## Fase 1b: API y autenticación
Objetivo: una API que permita iniciar sesión por rol y gestionar pacientes, catálogo, odontólogos, sillones y citas, aplicando todas las reglas.

### Bloque A: Usuarios y seguridad
- `[x] 1b-01` **Entidad `User` y roles.** Dominio: `User` (email único, nombre, hash de contraseña, rol, activo) y enum `UserRole` (Admin, Reception, Dentist). CA: pruebas de dominio para creación, email inválido y activar/desactivar.
- `[x] 1b-02` **Configuración EF y migración de `users`.** Agrega las FK pendientes `dentists.user_id` y `appointments.created_by_user_id`. CA: migración aplicada, `\d users` correcto, pruebas de integración existentes siguen en verde.
- `[x] 1b-03` **Puerto y adaptador de hash de contraseñas.** Interfaz `IPasswordHasher` en Application, implementación con PBKDF2 en Infrastructure. CA: pruebas de hash correcto, hash incorrecto y salt distinto por hash.
- `[x] 1b-04a` **Caso de uso de login y emisión de JWT.** Puertos `IUserRepository` e `IAccessTokenIssuer`, `LoginHandler` en Application, emisor JWT (HS256) y repositorio de usuarios en Infrastructure. CA: pruebas del handler con dobles (credenciales válidas, inválidas, usuario inactivo), pruebas del token (claims, expiración, firma) y validación de la clave al arrancar.
- `[x] 1b-04b` **Endpoint de login.** `POST /api/auth/login` devuelve token con rol y expiración. CA: prueba de integración con `WebApplicationFactory` con credenciales válidas e inválidas; la clave de firma sale de configuración, no del código.
- `[x] 1b-05a` **Autorización por rol.** Validación del JWT en cada petición (JwtBearer), políticas `AdminOnly`, `StaffWithAgendaAccess` (Admin, Reception) y `ClinicalAccess` (Admin, Dentist), y autenticación exigida por defecto (`[AllowAnonymous]` solo en login, `/health` y OpenAPI). CA: un endpoint de prueba responde 401 sin token, 403 con rol insuficiente y 200 con el rol correcto; token con otra firma, vencido o de otro emisor da 401.
- `[x] 1b-05b` **Usuario administrador inicial.** Siembra del primer Admin desde configuración (`Seed:Admin:*`, contraseña por user-secrets o variable de entorno, mínimo 12 caracteres), idempotente. CA: pruebas del caso de uso con dobles, del repositorio y una de integración donde el Admin sembrado inicia sesión y accede a un endpoint `AdminOnly`.

### Bloque B: Base de la capa Application y la API
- `[x] 1b-06` **Manejo de errores.** Middleware que convierte `DomainException` en `ProblemDetails` con el código RN-xx (400/409/422 según el caso) y un 500 genérico para el resto. CA: pruebas que verifican el código y el estado HTTP por regla.
- `[x] 1b-07` **Convenciones de casos de uso.** Plantilla de caso de uso (comando, manejador, validación), registro por DI y `IUnitOfWork` o equivalente. CA: un caso de uso de ejemplo con prueba unitaria usando dobles.

### Bloque C: Catálogos y personas
- `[x] 1b-08a` **Procedimientos: casos de uso y repositorio.** Crear, editar, activar/desactivar, consultar y listar (RN-16) en Application; `IQueryHandler`; códigos `NOT-FOUND` y `DUPLICATE`; nombre único sin distinguir mayúsculas; `ProcedureRepository` en Infrastructure. CA: pruebas de Application con dobles y del repositorio; cambiar la duración no altera citas ya creadas.
- `[x] 1b-08b` **Procedimientos: endpoints.** `GET/POST/PUT /api/procedures`, `POST /api/procedures/{id}/activate|deactivate`; cualquier rol lee, solo Admin escribe; `NOT-FOUND` → 404 y `DUPLICATE` → 409. CA: pruebas de integración de los endpoints (201, 200, 204, 401, 403, 404, 409, 422).
- `[x] 1b-09a` **Pacientes: casos de uso y repositorio.** Crear y consultar en Application con RN-10 (documento válido y único por tipo, `DUPLICATE`) y RN-12; `ClinicClock` da la fecha de hoy en la zona de la clínica (`Clinic:TimeZone`, `America/Guayaquil`); `PatientRepository` en Infrastructure. CA: no se puede repetir documento; el menor exige representante; "hoy" se calcula en hora de Ecuador.
- `[x] 1b-09b` **Pacientes: endpoints.** `POST /api/patients` (Admin y Reception) y `GET /api/patients/{id}` (cualquier rol); enums como texto en el JSON. CA: pruebas de integración (201, 200, 400, 401, 403, 404, 409, 422).
- `[x] 1b-10a` **Pacientes: buscar y editar (casos de uso y repositorio).** `Patient.Update` en el dominio (RN-10, RN-12; si falla no cambia nada); `SearchPatientsHandler` (cada palabra debe aparecer en nombre, apellido o documento, sin distinguir mayúsculas; `%` y `_` como texto), `UpdatePatientHandler` (`DUPLICATE` si otro paciente tiene el documento) y `SetPatientActiveHandler` (RN-11: no hay borrado, solo desactivar); `PagedResult<T>` y `Paging` (página desde 1, tamaño 1..100, 20 por defecto; `VALIDATION` fuera de esos límites). CA: pruebas de búsqueda parcial, sin resultados y página fuera de rango (vacía con el total).
- `[x] 1b-10b` **Pacientes: endpoints de búsqueda y edición.** `GET /api/patients?term=&includeInactive=&page=&pageSize=` (cualquier rol), `PUT /api/patients/{id}` y `POST /api/patients/{id}/activate|deactivate` (Admin y Reception). CA: pruebas de integración (200, 204, 400, 401, 403, 404, 409, 422).
- `[x] 1b-11a` **Sillones: casos de uso y repositorio.** Crear, renombrar, activar/desactivar, consultar y listar en Application; nombre único sin distinguir mayúsculas (`DUPLICATE`), también frente a sillones inactivos; no se borran; `ChairRepository` en Infrastructure. CA: pruebas de unicidad y estado con dobles y del repositorio.
- `[x] 1b-11b` **Sillones: endpoints.** `GET /api/chairs` (`includeInactive`), `GET /api/chairs/{id}`, `POST`, `PUT /api/chairs/{id}` y `POST /api/chairs/{id}/activate|deactivate`; cualquier rol lee, solo Admin escribe. CA: pruebas de integración (200, 201, 204, 400, 401, 403, 404, 409).
- `[x] 1b-12a` **Odontólogos y horario semanal: casos de uso y repositorio.** `RegisterDentistHandler` crea el `User` (rol Dentist) y el `Dentist` a la vez (email y licencia únicos, `DUPLICATE`; contraseña de 12 caracteres o más); `SetWeeklyScheduleHandler`, consultar y listar; `DentistRepository`; migración `AddDentistLicenseUniqueIndex`. CA: bloques solapados rechazados; el horario se reemplaza completo (comprobado en `dentist_schedules`).
- `[x] 1b-12b` **Odontólogos y horario semanal: endpoints.** `GET /api/dentists` (`includeInactive`) y `GET /api/dentists/{id}` (cualquier rol), `POST /api/dentists` y `PUT /api/dentists/{id}/schedule` (solo Admin). CA: pruebas de integración (200, 201, 400, 401, 403, 404, 409).
- `[x] 1b-12c` **Odontólogos: editar datos.** `Dentist.Update` en el dominio (nombre, apellido, especialidad, licencia; si falla no cambia nada; una especialidad vacía la borra) y `User.ChangeFullName`; `IUserRepository.GetByIdAsync`; `PUT /api/dentists/{id}` (licencia única sin distinguir mayúsculas, `DUPLICATE`) que también actualiza el nombre completo de su `User`. Solo Admin. CA: pruebas de dominio, de Application con dobles y de integración (200, 400, 401, 403, 404, 409).
- `[x] 1b-12d` **Odontólogos: activar/desactivar.** `POST /api/dentists/{id}/activate|deactivate`, que activa o desactiva también su `User` (un odontólogo inactivo no inicia sesión). Solo Admin. CA: pruebas de Application con dobles y de integración (204, 401, 403, 404); un odontólogo desactivado recibe 401 al iniciar sesión y, reactivado, vuelve a entrar.
- `[x] 1b-12e` **Usuarios: casos de uso y repositorio.** En el dominio, `User.ChangeEmail`, `ChangePasswordHash` y `ChangeRole` (solo entre Admin y Recepción). En Application: crear usuarios de Recepción y Admin (los odontólogos se crean con `POST /api/dentists`), listar (`includeInactive`, rol) y consultar, cambiar el correo (único, `DUPLICATE`), restablecer la contraseña (mínimo 12 caracteres), cambiar el rol y activar/desactivar; nunca se devuelve el hash. Desactivar o degradar al último Admin activo da `LAST-ADMIN`. Los usuarios odontólogos se activan y desactivan solo con `/api/dentists` (`VALIDATION`). CA: pruebas de dominio, de Application con dobles y del repositorio.
- `[x] 1b-12f` **Usuarios: endpoints.** `/api/users` solo para Admin: `GET` (`includeInactive`, `role`), `GET /{id}`, `POST`, `PUT /{id}/email`, `PUT /{id}/password`, `PUT /{id}/role` y `POST /{id}/activate|deactivate`; `LAST-ADMIN` responde 409. CA: pruebas de integración (200, 201, 204, 400, 401, 403, 404, 409); tras cambiar el correo o la contraseña, el login funciona con los datos nuevos y falla con los viejos.
- `[x] 1b-12g` **Usuarios: editar el nombre completo** de usuarios de Recepción y Admin (el de los odontólogos sigue a su ficha). CA: pruebas de dominio ya existentes (`ChangeFullName`), de Application con dobles y de integración.
- `[x] 1b-13a` **Bloqueos de agenda: crear, consultar y quitar.** `POST /api/schedule-blocks` (de un odontólogo o de toda la clínica), `GET /{id}` (cualquier rol) y `DELETE /{id}`; crear y quitar, Admin y Recepción. Un bloqueo ya terminado, un rango invertido, un motivo vacío o un odontólogo inexistente dan `VALIDATION`; las fechas sin desfase horario dan 400. CA: pruebas de Application con dobles, del repositorio y de integración (201, 204, 400, 401, 403, 404). Que un bloqueo impide agendar (RN-05) ya lo prueba el dominio; la prueba por la API queda en 1b-15.
- `[x] 1b-13b` **Bloqueos de agenda: listar.** `GET /api/schedule-blocks` por odontólogo y rango de fechas, con o sin los bloqueos de toda la clínica (`from` y `to` son días de la clínica en `yyyy-MM-dd`, ambos incluidos, máximo 366 días). CA: pruebas de Application con dobles, del repositorio y de integración con bloqueos dentro, fuera y en el borde del rango.

### Bloque D: Citas
- `[x] 1b-14` **Cargar `SchedulingContext`.** Consulta de bloqueos y citas `Scheduled` cercanas al horario pedido, por odontólogo y sillón. CA: prueba de integración que verifica que solo se cargan registros del rango relevante. Hecho con `SchedulingContextLoader` (Application) y `IAppointmentRepository.ListScheduledOverlappingAsync`; carga exactamente lo que se solapa con el horario pedido.
- `[x] 1b-15a` **Agendar cita: caso de uso.** `ScheduleAppointmentHandler` con RN-06, reglas del dominio (RN-01, 02, 03, 05) y traducción del `23P01` a RN-02 o RN-03 cuando dos usuarios chocan a la vez (el `DbContext` lanza `ScheduleConflictException`; los deadlocks `40P01` se reintentan). Paciente, odontólogo, sillón o procedimiento inexistente: `VALIDATION`. CA: prueba de concurrencia real contra PostgreSQL (dos solicitudes simultáneas, una gana).
- `[x] 1b-15b` **Agendar cita: endpoints.** `POST /api/appointments` (Admin y Recepción; el usuario que agenda sale del token) y `GET /api/appointments/{id}` (cualquier rol). CA: pruebas de integración (201, 400, 401, 403, 404, 409, 422), incluida la de RN-05 con un bloqueo creado por la API.
- `[x] 1b-16` **Cancelar, completar y marcar inasistencia.** RN-07, RN-08, RN-09 (quién puede completar). CA: pruebas por rol y por estado inicial inválido. Cancelar y marcar inasistencia: Admin y Recepción; completar: Admin o el odontólogo asignado. Se cancela solo antes del inicio; se completa o se marca inasistencia solo desde el inicio (`VALIDATION`).
- `[x] 1b-17a` **Agenda: listar citas.** `GET /api/appointments` con `from` y `to` (días de la clínica, `yyyy-MM-dd`, ambos incluidos, máximo 31 días) y `dentistId` opcional, para cualquier rol. Devuelve todos los estados, ordenados por inicio, con los nombres de paciente, odontólogo, sillón y procedimiento. CA: pruebas de Application con dobles, del repositorio (día de la clínica, rango semiabierto, estados, filtro) y de integración (200, 400, 401).
- `[x] 1b-17b` **Disponibilidad libre: dominio, caso de uso y repositorio.** Inicios libres de un odontólogo para un procedimiento en un día, cada 15 minutos desde el inicio de cada tramo, según su horario, bloqueos, citas y sillones libres (RN-02 a RN-05), sin ofrecer horas pasadas; cada inicio incluye sus sillones libres. Dominio primero. CA: pruebas con horarios, bloqueos y citas existentes; se ofrece exactamente lo que `Appointment.Schedule` acepta en esa cuadrícula.
- `[x] 1b-17c` **Disponibilidad libre: endpoint.** `GET /api/appointments/availability?dentistId=&procedureId=&day=` (`yyyy-MM-dd`, los tres obligatorios), para cualquier rol. CA: pruebas de integración (200, 400, 401); un horario ofrecido se puede agendar, deja de ofrecerse y vuelve a ofrecerse al cancelar la cita.

### Bloque E: Cierre
- `[x] 1b-18a` **Datos de demostración.** Siembra de 3 odontólogos con su usuario, 2 sillones, 8 procedimientos, 12 pacientes ficticios y un usuario de Recepción (solo en Development y con `Seed:Demo:Password`). CA: `dotnet run` en una base migrada y sin datos deja un entorno usable (Recepción inicia sesión y agenda una cita); reiniciar no duplica nada.
- `[x] 1b-18b` **Medir las consultas de agenda.** Con miles de citas y bloqueos ficticios en una base temporal, revisar los planes de ejecución de la agenda, la disponibilidad, los bloqueos y la carga del contexto. CA: resultados en `docs/decisiones.md` y la decisión de agregar o no índices; si hacen falta, con una migración nueva.
- `[x] 1b-19a` **OpenAPI y Swagger UI.** El documento OpenAPI declara el esquema Bearer (JWT) y marca qué operaciones lo exigen; Swagger UI (Swashbuckle) lo muestra en Development. CA: Swagger documenta los endpoints con autenticación; pruebas que lo comprueban.
- `[x] 1b-19b` **Pruebas de extremo a extremo de la API.** CA: un recorrido completo (login, crear paciente, agendar, cancelar) pasa con `WebApplicationFactory`, solo por HTTP y con tokens del login.
- `[x] 1b-20` **Cierre de fase.** Actualizar README, `docs/traspaso.md`, `docs/decisiones.md`; CI en verde; etiqueta `fase-1b`.

---

## Fase 1c: Frontend Angular
Objetivo: interfaz en español para Recepción, Odontólogo y Admin.

- `[x] 1c-01` **Proyecto Angular y estructura.** Rutas, carpeta por funcionalidad, estilos base, entorno local. CA: `ng serve` muestra una pantalla vacía con layout.
- `[X] 1c-02` **Login, almacenamiento del token e interceptor.** Guard por rol. CA: rutas protegidas redirigen al login; el token se adjunta a las llamadas.
- `[x] 1c-03` **Traducción de errores RN-xx a español.** Diccionario único de mensajes. CA: cada código del backend tiene su mensaje.
- `[x] 1c-04a` **Pacientes: lista.** Búsqueda, paginación, inactivos y edad con el día de la clínica; instala Angular Material. CA: la búsqueda y la página quedan en la URL; estados de carga, vacío y error.
- `[x] 1c-04b` **Pacientes: formulario.** Alta y edición con validación de cédula o pasaporte y del representante de menores (RN-10, RN-12); activar y desactivar. CA: los errores de la API se muestran en español.
- `[x] 1c-05a` **Catálogos: pestañas y procedimientos.** Lista para todos los roles; crear, editar, activar y desactivar solo Admin (RN-16). CA: los errores de la API se muestran en español en el diálogo.
- `[x] 1c-05b` **Catálogos: sillones.** Lista; crear, renombrar, activar y desactivar solo Admin.
- `[x] 1c-05c` **Catálogos: odontólogos.** Lista; alta con su cuenta de usuario, edición, activar y desactivar solo Admin.
- `[x] 1c-05d` **Catálogos: horario semanal del odontólogo.** Editor de bloques por día que reemplaza el horario completo.
- `[x] 1c-06a` **Agenda diaria.** Día de la clínica y odontólogo en la URL, navegación entre días, todos los estados; el odontólogo ve solo su agenda. CA: estados de carga, vacío y error.
- `[x] 1c-06b` **Agenda semanal.** Selector Día/Semana y vista de lunes a domingo, reutilizando 06a.
- `[x] 1c-07` **Agendar cita:** formulario que muestra disponibilidad y errores de cruce de forma clara.
- `[x] 1c-08` **Acciones sobre la cita:** cancelar con motivo, completar, marcar inasistencia.
- `[x] 1c-09a` **Pulido: cambios sin guardar y foco.** Aviso al salir de un formulario con cambios sin guardar (también al cerrar sesión) y foco en el título de cada página nueva. CA: salir de un formulario editado pide confirmación; guardar no la pide.
- `[x] 1c-09b` **Pulido y accesibilidad básica:** errores del horario anunciados al lector de pantalla, aviso si falla la búsqueda de pacientes al agendar y revisión de estados vacíos, cargando, errores y teclado en todas las pantallas.
- `[x] 1c-09c` **Usuarios (solo Admin): lista y estado.** Lista con filtro por rol e inactivos (en la URL); cambiar el rol (Admin ↔ Recepción) y activar o desactivar, con confirmación. Las cuentas de odontólogos se ven, pero se gestionan desde Catálogos; la cuenta propia no se puede degradar ni desactivar desde aquí. CA: `LAST-ADMIN` se muestra en español; nunca se muestra el hash de la contraseña.
- `[x] 1c-09d` **Usuarios (solo Admin): alta y edición.** Alta de cuentas de Recepción y Admin; cambiar correo y nombre (el nombre de un odontólogo sigue a su ficha) y la contraseña, también de odontólogos y de la cuenta propia. Mueve `accountEmail` a `core/forms/validators.ts`. CA: `DUPLICATE` marca el campo de correo en español; foco en el primer error.
- `[x] 1c-10a` **Prueba de humo y capturas (Playwright):** sobre una base aparte (`citadent_e2e`) que se recrea en cada corrida con los datos de demostración. Recepción registra un paciente, agenda y cancela una cita; Admin abre Catálogos y Usuarios. Las capturas del README quedan en `docs/capturas/`. CA: `npm run e2e` en verde; la base de desarrollo no se toca.
- `[x] 1c-10b` **Cierre de fase:** trabajo `frontend` en la CI (`ng test` y `ng build`), README (frontend, capturas, estado), `docs/traspaso.md`, entrada de cierre en `docs/decisiones.md` y etiqueta `fase-1c` (local).

## Hito MVP: despliegue
Objetivo: la aplicación publicada en un hosting gratuito, con datos ficticios. El proveedor se elige después de `mvp-01`.

- `[x] mvp-01` **API en contenedor.** Dockerfile de la API y configuración por variables de entorno. CA: el contenedor arranca en local contra la base del compose y `/health` responde; ningún secreto queda en la imagen ni en el repo.
- `[x] mvp-02` **Migraciones y datos de demostración fuera de Development.** Hoy la siembra de demostración solo corre en Development. CA: una base vacía queda lista para usar y reiniciar no duplica nada.
- `[x] mvp-03` **Frontend para producción.** URL de la API, rutas de Angular al recargar y CORS o mismo dominio. CA: el build de producción funciona contra el contenedor de la API.
- `[x] mvp-04` **Primer despliegue.** Elegir el hosting, crear los servicios y la base gestionada, y publicar. CA: se puede iniciar sesión y agendar una cita desde la URL pública.
- `[X] mvp-05a` **Prueba de humo en la CI y publicación automática.** Trabajo `e2e` de Playwright en la CI y `autoDeployTrigger: checksPass` en `render.yaml`. CA: un cambio en `main` con la CI en verde se publica solo; con la CI en rojo, no.
- `[x] mvp-05b` **Cierre del hito.** README (estado, enlace a la demo y cuentas de prueba), `docs/traspaso.md` y entrada de cierre en `docs/decisiones.md`.
- `[x] mvp-06` **Límite de intentos de login.** Rate limiter de ASP.NET Core en `POST /api/auth/login`, por IP real detrás del proxy de Render. CA: al superar el límite responde 429, con pruebas de integración; el frontend muestra un mensaje en español; las pruebas existentes y la de humo siguen en verde. Falta comprobar la IP real en Render después de publicar (`docs/despliegue.md`, sección 5).

---

## Fase 1d: Clínico y odontograma
Reglas RN-13 a RN-15 (ver `docs/reglas-de-negocio.md`).

- `[x] 1d-01` **Dominio de la historia clínica del paciente y sus notas.** `MedicalHistory` (una por paciente: tipo de sangre `BloodType`, alergias, antecedentes, medicamentos actuales y observaciones, todos opcionales; `Update` reemplaza todo y si falla no cambia nada) y `ClinicalNote` (paciente, odontólogo, texto obligatorio y momento en UTC pasado como parámetro; solo se agregan, no se editan). CA: pruebas de dominio de creación, validación y actualización sin cambios parciales.
- `[x] 1d-02` **Dominio del odontograma.** `ToothNumber` (numeración FDI, RN-13), `OdontogramEntry` (un cambio con odontólogo y fecha en UTC, en una cara o en la pieza completa; solo se agregan, RN-14) y `Odontogram` (estado actual calculado a partir de los cambios). CA: pruebas de dominio de las 52 piezas válidas, los estados por cara y por pieza, y el historial que se conserva.
- `[x] 1d-03` **Persistencia y migración.** Tablas `medical_histories` (una por paciente), `clinical_notes` y `odontogram_entries` con sus restricciones; migración `AddClinicalTables`. Los repositorios quedan para la 1d-04, con los casos de uso. CA: pruebas contra PostgreSQL de guardar y leer, de la historia única, de las piezas FDI que acepta la base y de que no se borra un paciente u odontólogo con registros clínicos.
- `[x] 1d-04a` **Historia clínica: casos de uso, repositorio y endpoints.** `GET` y `PUT /api/patients/{id}/medical-history`; el odontólogo lee y escribe, el Admin solo lee y Recepción no accede (política nueva `DentistOnly`). Sin historia registrada, `GET` responde 200 con los campos vacíos; `PUT` la crea o la reemplaza completa. CA: pruebas de Application con dobles, del repositorio y de integración (200, 400, 401, 403, 404).
- `[x] 1d-04b` **Odontograma: casos de uso, repositorio y endpoints.** `GET /api/patients/{id}/odontogram` (estado actual e historial, para cualquier rol) y `POST /api/patients/{id}/odontogram/entries` (solo odontólogo; el autor sale del token). CA: pruebas de Application con dobles, del repositorio y de integración, con RN-13 y RN-14.
- `[x] 1d-04c` **Notas clínicas: casos de uso, repositorio y endpoints.** `GET` y `POST /api/patients/{id}/clinical-notes`; el odontólogo lee y escribe, el Admin solo lee y Recepción recibe 403 `RN-15`. CA: pruebas de Application con dobles (RN-15 por rol), del repositorio y de integración.
- `[x] 1d-05a` **Odontograma: ver.** `/pacientes/:id/odontograma`, para todos los roles: gráfico FDI con el estado de cada cara y pieza, piezas temporales opcionales, y detalle con historial de la pieza elegida (`?pieza=16`); enlace desde la lista de pacientes. CA: caras bien orientadas en cada cuadrante; el estado no depende solo del color; estados de carga, vacío y error.
- `[x] 1d-05b` **Odontograma: registrar cambios.** Solo el odontólogo elige una cara o la pieza completa y su nuevo estado. CA: el cambio se ve en el gráfico y en el historial; los errores de la API se muestran en español.
- `[x] 1d-05c` **Historia clínica: pantalla.** El odontólogo la lee y la edita, el Admin solo la lee y Recepción no la ve. CA: aviso de cambios sin guardar; los errores de la API se muestran en español.
- `[x] 1d-06a` **Nota ligada a la cita: dominio, migración y API.** `appointmentId` opcional en las notas; con cita, debe ser del paciente, estar Completada y ser del odontólogo que firma. Migración `AddClinicalNoteAppointment`. CA: pruebas de dominio por estado de la cita, de Application con dobles, contra PostgreSQL y de integración (201, 400, 404).
- `[x] 1d-06b` **Notas: pantalla.** Pestaña "Notas" del paciente: el odontólogo lee y escribe, el Admin solo lee y Recepción no la ve. CA: la nota de una consulta muestra su fecha; los errores de la API se muestran en español.
- `[x] 1d-06c` **Nota desde la agenda.** El odontólogo asignado escribe la nota de una cita completada desde la agenda. CA: la nota queda ligada a esa cita.
- `[x] 1d-07` **Cierre de fase.** Paso clínico en la prueba de humo, capturas del odontograma y de la historia clínica, README, `docs/traspaso.md` y entrada de cierre en `docs/decisiones.md`.

---

## Fase 2: Ampliaciones
- Planes de tratamiento (RN-17): varios procedimientos con seguimiento.
- Pagos y saldos (RN-18, RN-19).
- Adjuntos del paciente (radiografías, consentimientos).
- Recordatorios de cita (correo o WhatsApp).
- Varios procedimientos por cita (reevaluar el cálculo de duración).
- Reportes básicos.

Cada punto se divide en tareas de este mismo formato cuando se llegue a él.

---

## Definición de "hecho" para cualquier tarea
- `dotnet build` y `dotnet test` en verde (y `ng test`/`ng build` cuando toque el frontend).
- Pruebas nuevas que cubren el comportamiento y los casos de error.
- Sin advertencias nuevas ni cambios fuera del alcance.
- Resumen entregado a Jefferson según `CLAUDE.md`.
- CI en verde antes de fusionar.