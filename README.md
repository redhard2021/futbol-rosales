# Fútbol Rosales

[Aplicación](https://futbol-rosales.vercel.app) · [Despliegues](https://github.com/redhard2021/futbol-rosales/actions)

PWA para organizar partidos de fútbol amateur con React, TypeScript, Vite, Lucide y Supabase. Para instalar en Android usá el menú de Chrome. En iOS abrí Safari y elegí Compartir → Agregar a inicio.

## Acceso y grupos

Sin iniciar sesión, el modo local empieza vacío y guarda el plantel, el sorteo y el historial en el navegador. La información local no se publica al crear una cuenta. Al cerrar sesión se recupera la misma copia local del dispositivo.

Registrate con un usuario o correo, y una contraseña de al menos ocho caracteres. El correo se trata como identificador, sin enviar mensajes de confirmación ni recuperación. Las cuentas originales mantienen su acceso.

- Dejá el ID vacío para crear un grupo. Como administrador podés copiar el código de cuatro letras junto a tu rol. Si el grupo está vacío, podés importar explícitamente tu copia local.
- Ingresá el ID al registrarte para unirte como miembro. Podés consultar los equipos y el historial del grupo y hacer sorteos personales. Solo los administradores pueden ver puntajes y guardar cambios.
- Cada cuenta está asociada a un solo grupo. Compartí el código únicamente con personas de confianza. Es una invitación corta, no una contraseña de alta seguridad.

La base aplica las reglas de acceso en PostgreSQL. La inscripción crea la membresía junto con la cuenta y limita los intentos de registro. La tabla de miembros y el sorteo se filtran por el usuario autenticado. Los cambios se sincronizan con Realtime y cada escritura comprueba la revisión anterior. La copia de consulta sin conexión se separa por grupo y usuario y omite puntajes.

## Desarrollo

Con Node 24 ejecutá npm ci y npm run dev. Sin variables se usa una demostración de datos locales para las pruebas. Para instalar una instancia independiente:

1. Ejecutá supabase/schema.sql, supabase/guests.sql, supabase/groups.sql y supabase/formats.sql en orden. Los scripts supabase/test-groups.sql y supabase/test-formats.sql verifican el aislamiento y los formatos con datos temporales.
2. Configurá VITE_PUBLIC_SUPABASE_URL y VITE_PUBLIC_SUPABASE_PUBLISHABLE_KEY para el cliente. La función de Vercel api/register.js necesita SUPABASE_URL y SUPABASE_SECRET_KEY exclusivamente en el servidor. Usá vercel dev para probar el registro integrado.
3. Para las pruebas sin variables ejecutá npm test, npm run build, npx playwright install chromium y npm run e2e.

## Publicar

Trabajá en develop. Al subir cambios, GitHub Actions ejecuta pruebas, compila y verifica la interfaz en Chromium. Si todo pasa, avanza main al mismo commit sin forzar el historial. La integración Git publica main automáticamente. Si al minuto todavía no aparece la versión esperada, el workflow usa un Deploy Hook de respaldo guardado como secreto VERCEL_DEPLOY_HOOK. Vercel compila el proyecto con la configuración de Supabase de producción. El workflow comprueba que version.txt corresponda al commit. Evitá hacer push directo a main porque saltea las pruebas. Los cambios de esquema se aplican por separado.

## Sorteo

En Partido de hoy elegí 5v5, 7v7, 8v8 u 11v11. Convocá 10, 14, 16 o 22 jugadores según el formato. Al cambiarlo se descarta el sorteo activo y se conservan los primeros convocados hasta completar el nuevo cupo. Los miembros solo cambian su sorteo personal. Los partidos anteriores sin formato siguen siendo 5v5. Se elige al azar entre las que están a dos puntos o menos de la diferencia mínima, evitando repetir el último reparto si hay alternativas. Los resultados conservan los nombres y puntajes de ese partido. Las estadísticas cuentan victorias por color.



## Actualizaciones de la PWA

Con conexión, la app comprueba la versión al abrirse, volver al primer plano, recuperar la red y cada minuto mientras está visible. Se descarga la nueva versión antes de activar el cambio. El documento se recarga cuando no hay un diálogo, búsqueda, marcador pendiente, guardado ni error de almacenamiento. Se conservan localStorage, la sesión y los datos de Supabase. Si la descarga falla sigue disponible la versión instalada.

Para pasar de una edición antigua que aún no incluía este mecanismo, abrí la app instalada con internet, esperá unos segundos y cerrala por completo antes de volver a abrirla. No borres datos ni desinstales la app.
