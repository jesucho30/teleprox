# Teleprox

Teleprompter con cámara selfie como app web instalable (PWA). Sin servidor: guiones, ajustes y videos se guardan en el propio teléfono.

## Funciones
- Al entrar al estudio se enciende la cámara frontal (botón ⟲ para cambiar a la trasera).
- Texto sobre la cámara, cerca del lente, con línea de lectura.
- Scroll automático, velocidad −/+ (mantén presionado para cambiar rápido), tocar el texto pausa o reanuda, arrastrar mueve el texto.
- Video vertical (9:16) u horizontal (16:9), y zoom: botones "Ver todo · 1x · 1.5x · 2x" o pellizcando la imagen.
- Ajustes: tamaño de letra, velocidad, interlineado, márgenes, alto del área de texto, oscurecer fondo, posición de la línea de lectura, alineación, color, espejo horizontal o vertical (para vidrio reflector), cuenta regresiva, calidad 720p/1080p.
- Música de fondo: elige una canción del teléfono; se mezcla dentro del video con volumen de música y de voz por separado, punto de inicio y repetición.
- Efectos de imagen: brillo, contraste, saturación, calidez, suavizar piel, sepia y filtros listos (Vívido, Cálido, Frío, Suave, B/N, Sepia).
- Modo voz: el texto avanza solo cuando hablas (medidor de micrófono con sensibilidad ajustable).
- La pantalla no se apaga mientras estás en el estudio.
- Videos guardados en el teléfono (IndexedDB), con galería, reproducción, borrar y "Guardar en el teléfono" (menú compartir → Fotos o Galería; en computador, descarga).
- Teclado o control Bluetooth: Espacio = scroll, ↑/↓ = velocidad, R = grabar, Re Pág/Av Pág = mover el texto.
- Funciona sin internet después de la primera carga.

## Probar en el computador
```
python -m http.server 5180 --directory .
```
y abrir http://localhost:5180

## Instalar en el celular
**Android (APK):** [descargar Teleprox.apk](https://github.com/jesucho30/teleprox/releases/latest/download/Teleprox.apk)

**App web:** https://jesucho30.github.io/teleprox/

La cámara y la instalación necesitan **https**. Publica esta carpeta en cualquier hosting estático (GitHub Pages, Netlify, Vercel, Cloudflare Pages) y abre la dirección en el celular:
- **Android (Chrome):** botón "⬇ Instalar" dentro de la app, o menú ⋮ → *Instalar app*.
- **iPhone (Safari):** Compartir → *Agregar a inicio*.

Al publicar una versión nueva, cambia `CACHE` en `sw.js` (por ejemplo `teleprox-v2`).
