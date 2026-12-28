# Fútbol Rosales

[Aplicación](https://futbol-rosales.vercel.app) · [Despliegues](https://github.com/redhard2021/futbol-rosales/actions)

PWA para organizar partidos de fútbol 5 con React, TypeScript, Vite, Lucide y Supabase. Para instalar en Android usá el menú de Chrome. En iOS abrí Safari y elegí Compartir → Agregar a inicio.

## Acceso y sincronización

Cualquier visitante puede consultar nombres, convocatoria, equipos, marcadores y estadísticas. Usá apodos si preferís evitar nombres reales. En Administrar ingresá con el usuario o correo y la contraseña de una cuenta autorizada. Cerrá sesión en equipos compartidos.

Los invitados pueden elegir diez jugadores existentes y sortear con conexión. PostgreSQL calcula el equilibrio sin entregar puntajes. La selección personal se pierde al recargar, cambiar de rol o recibir una nueva revisión. Restablecer vuelve a los equipos oficiales. Solo los administradores ven puntajes y registran partidos desde Resultado.

La base guarda una instantánea del grupo con revisión incremental. PostgreSQL aplica permisos de lectura y escritura con RLS. Cada actualización requiere la revisión leída. Si otro dispositivo se adelantó, revisá los datos y repetí el cambio. Realtime propaga los cambios y la app vuelve a consultar al recuperar conexión. Sin conexión se puede consultar la última copia disponible.

En la primera versión de la base, antes de editar, el administrador puede importar los datos de la versión local desde el mismo navegador y dominio. Esta operación reemplaza los datos de ejemplo tras confirmación. Las claves originales permanecen en localStorage.

## Desarrollo

Con Node 24 ejecutá npm ci y npm run dev. Sin variables de Supabase se utiliza un modo local de demostración. Para probar una instancia independiente:

1. En una base nueva ejecutá supabase/schema.sql y después supabase/guests.sql antes de cargar datos. Inicializá la fila con id 1 y payload igual al estado devuelto por read(() => null).state de src/model.ts.
2. Creá un usuario en Supabase Auth. Asigná rosales con valor admin en app_metadata mediante la API de administración desde un entorno de confianza. El perfil editable por el usuario no concede permisos.
3. Configurá VITE_PUBLIC_SUPABASE_URL y VITE_PUBLIC_SUPABASE_PUBLISHABLE_KEY en .env.local. Usá exclusivamente la clave publicable. Las claves privadas permanecen fuera de Git, del navegador y de GitHub Actions.
4. Ejecutá npm test, npm run build y npm run preview. Para los tests de interfaz usá el modo local sin variables, instalá Chromium con npx playwright install chromium y ejecutá npm run e2e.

## Publicar

Trabajá en develop. Al subir cambios, GitHub Actions ejecuta pruebas, compila y verifica la interfaz en Chromium. Si todo pasa, avanza main al mismo commit sin forzar el historial. La integración Git publica main automáticamente. Si al minuto todavía no aparece la versión esperada, el workflow usa un Deploy Hook de respaldo guardado como secreto VERCEL_DEPLOY_HOOK. Vercel compila el proyecto con la configuración de Supabase de producción. El workflow comprueba que version.txt corresponda al commit. Evitá hacer push directo a main porque saltea las pruebas. Los cambios de esquema se aplican por separado.

## Sorteo

Se evalúan las 126 divisiones únicas de diez jugadores en dos equipos de cinco. Se elige al azar entre las que están a dos puntos o menos de la diferencia mínima, evitando repetir el último reparto si hay alternativas. Los resultados conservan los nombres y puntajes de ese partido. Las estadísticas cuentan victorias por color.



## Actualizaciones de la PWA

Con conexión, la app comprueba la versión al abrirse, volver al primer plano, recuperar la red y cada minuto mientras está visible. Se descarga la nueva versión antes de activar el cambio. El documento se recarga cuando no hay un diálogo, búsqueda, marcador pendiente, guardado ni error de almacenamiento. Se conservan localStorage, la sesión y los datos de Supabase. Si la descarga falla sigue disponible la versión instalada.

Para pasar de una edición antigua que aún no incluía este mecanismo, abrí la app instalada con internet, esperá unos segundos y cerrala por completo antes de volver a abrirla. No borres datos ni desinstales la app.

