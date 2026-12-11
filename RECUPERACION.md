# Nailong Cinema: copia editable recuperada

Copia del código fuente guardado para la versión 1 de Nailong Cine. Commit: `132478f5954b46dda615d366dd8aa694e177ccd6`.

1. Extrae el ZIP completo. Abre la carpeta `Nailong-Cinema` en VS Code o Codex.
2. Usa Node.js 22.13 o posterior. En una terminal dentro de esa carpeta, ejecuta `npm ci`.
3. Arranca el proyecto en local con `npm run dev -- --host 127.0.0.1`. Abre la dirección local que imprima la terminal.
4. Lee `README.md` para entender la app. El backend original usa `DB` (Cloudflare D1) y `BUCKET` (Cloudflare R2). El esquema y las migraciones están en `drizzle/`. Prueba en un entorno local con datos de ejemplo.

## Dónde modificarlo
- Vista y controles de cine: `app/cinema-client.tsx`.
- Estilos: `app/globals.css`.
- Sincronización, chat, salas y API: `lib/cinema.ts`, `worker/index.ts` y `app/api/[...path]/route.ts`.
- Video local, caché y modo sin conexión: `app/offline.ts` y `public/sw.js`.

## Importante
Esta es una copia del código, no de los videos, conversaciones, claves de acceso ni datos de salas. No contiene credenciales de despliegue. Conserva la configuración original del proyecto para referencia: **no publiques** mientras estés recuperando o probando la app. Usa la app raíz para pruebas locales; la demo alternativa en `github/index.html` apunta expresamente a la API alojada y no debe usarse para probar con archivos privados. 
