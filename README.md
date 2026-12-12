# Nailong Cinema

Sala privada para ver una película juntos, con sincronización, chat y reacciones sobre el video.

- Cada dispositivo guarda la película antes de reproducirla. Los bytes del video se leen de IndexedDB mediante un service worker con soporte HTTP Range.
- Internet se utiliza para descargar antes de la función, sincronizar play/pausa/avances y enviar mensajes. El guardado local se puede pausar y reanudar.
- Las películas se suben en partes de 8 MiB. Cada archivo admite hasta 4 GB. El proyecto reserva hasta 8 GB de almacenamiento para películas y cargas pendientes.
- El enlace de invitación contiene una clave aleatoria de 192 bits en el fragmento. La API verifica su hash. El repositorio y la página de entrada no contienen películas, conversaciones ni claves de salas.
- Modo cine con el chat dentro del mismo contenedor; alternativa de pantalla ampliada para navegadores que no admiten la API de pantalla completa.
- Reacciones con animación y respeto a la preferencia de movimiento reducido. Emojis nativos de Apple en iOS/iPadOS; tipografía nativa disponible en otros sistemas.

## Desarrollo

Node 22.13 o posterior. `npm ci`, `npm run db:generate` cuando cambia el esquema, y `npm run dev` para desarrollo local. El backend se construye con el flujo Sites y usa bindings `DB` (D1) y `BUCKET` (R2). Las migraciones están en `drizzle/`.

El frontend para GitHub Pages se compila con `node node_modules/vite/bin/vite.js build --config github/vite.config.ts`. La salida está en `pages-dist/`.

## Publicación en GitHub Pages

1. En el repositorio, selecciona **Settings → Pages → GitHub Actions**. El flujo `.github/workflows/pages.yml` publica al subir cambios a `main`.
2. Con una cuenta de Cloudflare con R2 activo, despliega la API con `npx wrangler deploy --config wrangler.cinema.jsonc`. Wrangler puede aprovisionar la base D1 y el bucket. Conserva el bucket privado y aplica las migraciones con `npx wrangler d1 migrations apply DB --remote --config wrangler.cinema.jsonc`.
3. Guarda el origen HTTPS del Worker en la variable de Actions `NAILONG_API_ORIGIN` y ejecuta de nuevo el flujo. La portada indica que las salas todavía no están disponibles mientras falta la variable. Las salas del nuevo sitio usan la base y el bucket de ese Worker.

Usa un bucket de clase Standard. La API permite hasta 4,000 operaciones de subida y 20,000 de descarga por día UTC. La cuota de R2 se comparte con los demás buckets de la cuenta.

## Uso

Crear sala, subir película, copiar invitación, y guardar el video en cada dispositivo. Cada participante debe mostrar «Guardada aquí» antes de empezar. Se necesita espacio libre en el navegador y un formato de video compatible; MP4 con H.264/AAC ofrece buena compatibilidad. En móvil, la primera reproducción requiere un toque.

Los dispositivos mantienen sus copias mientras el navegador conserve los datos del sitio. El botón de personalización permite liberar esa copia. Borrar la película de la sala elimina su copia en la nube.
