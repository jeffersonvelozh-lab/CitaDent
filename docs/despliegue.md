# Despliegue de la demo

La aplicación corre en Render (contenedor, plan gratuito) y la base en Neon (PostgreSQL 17, plan gratuito). El servicio está descrito en `render.yaml`. Ningún secreto va en el repositorio.

URL pública: https://citadent-4zuj.onrender.com

## 1. Código en `main`
Render publica desde `main`. Sube `backend-desarrollo`, abre el PR hacia `main` y fusiónalo con la CI en verde.

## 2. Base de datos en Neon
1. Crea un proyecto con **PostgreSQL 17** en **AWS US East 1 (N. Virginia)**.
2. En **Connect**, desactiva **Connection pooling**: las migraciones necesitan la conexión directa, cuyo host no lleva `-pooler`.
3. Neon muestra `postgresql://USUARIO:CLAVE@HOST/BASE?...`. .NET no acepta ese formato; arma esta línea con los mismos datos:

```
Host=HOST;Database=BASE;Username=USUARIO;Password=CLAVE;SSL Mode=VerifyFull
```

## 3. Aplicación en Render
1. Entra con GitHub y autoriza solo el repositorio de CitaDent.
2. **New > Blueprint**, elige el repositorio y la rama `main`. Render lee `render.yaml`.
3. Escribe los valores que pide:

| Variable | Valor |
| --- | --- |
| `ConnectionStrings__Default` | la línea del paso anterior |
| `Seed__Admin__Email` | el correo del Admin |
| `Seed__Admin__Password` | larga, única y guardada en un gestor de contraseñas |

La clave JWT la genera Render. Confirma que el plan diga **Free** antes de crear el servicio. Si no empieza a publicar solo, usa **Manual Deploy**.

## 4. Publicaciones siguientes
Cada commit que llega a `main` se publica solo cuando todos sus checks de GitHub pasan (`autoDeployTrigger: checksPass`): backend, frontend y la prueba de humo de Playwright. Si alguno falla, Render no publica y la demo sigue con la versión anterior.

Render aplica los cambios de `render.yaml` solo si el Blueprint tiene activa la sincronización automática (**Blueprints >** el de CitaDent). Si no la tiene, usa **Manual Sync** después del merge.

## 5. Comprobar
- `https://<servicio>.onrender.com/health` responde `Healthy`.
- `recepcion.demo@citadent.test` inicia sesión con la contraseña de demostración de `render.yaml`, agenda y cancela una cita.
- Recargar `/pacientes` mantiene la pantalla.
- Tras **Restart service**, los datos no se duplican.

## Si no arranca
Mira **Logs** en Render:

| Mensaje | Causa |
| --- | --- |
| `open Dockerfile: no such file or directory` | el servicio se creó con **New > Web Service** y no lee `render.yaml`; bórralo y créalo con **New > Blueprint** |
| `Format of the initialization string` | se pegó la dirección `postgresql://` sin convertir |
| `password authentication failed` | usuario o clave de Neon incorrectos |
| `Invalid Seed:Admin configuration` | correo inválido o contraseña de menos de 12 caracteres |
| `Failed executing DbCommand` sobre `__EFMigrationsHistory` | normal en el primer arranque |

## Qué esperar del plan gratuito
- El servicio se duerme tras 15 minutos sin visitas y tarda cerca de un minuto en despertar.
- Con 0.1 CPU, iniciar sesión tarda unos 3 segundos: es el costo de proteger las contraseñas (PBKDF2 con 600 000 iteraciones), que no se reduce.
- No uses un servicio que lo visite para mantenerlo despierto: gastaría las horas gratuitas de Neon.
