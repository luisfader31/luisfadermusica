# Radio Fader · Instrumental

**Luis Fader es el autor de las 116 composiciones.** Cada MP3 incluye su nombre en la etiqueta de compositor.

[Español](https://luisfader31.github.io/luisfadermusica/?lang=es) · [Русский](https://luisfader31.github.io/luisfadermusica/?lang=ru)

El selector ES / RU cambia el idioma sin interrumpir el audio. El navegador recuerda la elección. La programación de las 116 grabaciones continúa las 24 horas. El reproductor muestra el tema al aire y tres próximos títulos en la hora local de cada oyente. Se puede escuchar, pausar, silenciar y regular el volumen.

[Consultar el catálogo de la radio](CATALOGO.md)

Las 108 entradas instrumentales del portal de bandas sonoras corresponden a 99 grabaciones. Nueve se publicaron también con títulos italianos. Cinco de las 99 ya sonaban en la radio. Las 94 incorporaciones conservan el audio de las grabaciones originales y se sirven desde este repositorio.

## Uso

Abrí la página y tocá **Escuchar en vivo**. Al pausar, el dispositivo deja de reproducir. El horario sigue avanzando, incluso al cerrar la página. **Volver al vivo** sintoniza el punto actual.

Para probarla sin publicar, conservá los archivos juntos y abrí `index.html` en el navegador. En ese caso, cada equipo usa su reloj local y conviene mantener la hora automática activada.

## Publicación

Subí el contenido de esta carpeta a la raíz del repositorio. La web está lista para GitHub Pages con **Deploy from a branch**, rama **main**, carpeta **/ (root)**. No hay compilación, claves ni dependencias externas.

## Funcionamiento

- `tracks.js` contiene los títulos originales, el compositor, las rutas y las duraciones en milisegundos. La reproducción usa el audio nativo del navegador. Las imágenes provienen de los MP3 y de las portadas de los discos del catálogo. La de «Te amaré» se creó para la emisora.
- `schedule.js` calcula la programación a partir del tiempo UTC. Una vuelta dura 5 horas, 54 minutos y 51,180 segundos. Cada tema aparece una vez por vuelta y cambia el orden sin repetir el último al empezar la siguiente.
- `switcher.js` agrega el botón **Cambiar de radio** en la cabecera, con todas las emisoras de Radio Fader (`luisfader.github.io/radiofader`). Para sumar una, agregar una línea a `STATIONS`.
- `radio.js` toma muestras de la hora del servidor desde el mismo sitio. Si faltan, usa la última referencia válida o la hora del dispositivo. Ajusta la reproducción al entrar, al volver de una pausa y tras una interrupción. Solicita la precarga nativa del siguiente tema en los navegadores compatibles, salvo en modo de ahorro de datos. Si el audio deja de avanzar, vuelve a sintonizar mientras el oyente siga conectado y no haya pulsado pausa.
- La emisión es una programación web sincronizada. Puede haber pequeñas diferencias por la conexión, el reloj y el dispositivo. Los archivos en un repositorio público siguen siendo accesibles fuera de la interfaz de la radio.

Las familias tipográficas Manrope y Lora se distribuyen con sus respectivas licencias OFL.
