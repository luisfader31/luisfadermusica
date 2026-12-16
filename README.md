# Radio Fader · Instrumental

Radio web de Luis Fader. La programación de las nueve grabaciones continúa las 24 horas. El reproductor muestra el tema al aire y tres próximos títulos en la hora local de cada oyente. Se puede escuchar, pausar, silenciar y regular el volumen.

## Uso

Abrí la página y tocá **Escuchar en vivo**. Al pausar, el dispositivo deja de reproducir. El horario sigue avanzando, incluso al cerrar la página. **Volver al vivo** sintoniza el punto actual.

Para probarla sin publicar, conservá los archivos juntos y abrí `index.html` en el navegador. En ese caso, cada equipo usa su reloj local y conviene mantener la hora automática activada.

## Publicación

Subí el contenido de esta carpeta a la raíz del repositorio. La web está lista para GitHub Pages con **Deploy from a branch**, rama **main**, carpeta **/ (root)**. No hay compilación, claves ni dependencias externas.

## Funcionamiento

- `tracks.js` contiene títulos, rutas, duraciones en milisegundos y datos de la onda de sonido. Los MP3 son las grabaciones originales. Las portadas proceden de sus etiquetas.
- `schedule.js` calcula la programación a partir del tiempo UTC. Una vuelta dura 29 minutos y 1,112 segundos. Cada tema aparece una vez por vuelta y cambia el orden sin repetir el último al empezar la siguiente.
- `switcher.js` agrega el botón **Cambiar de radio** en la cabecera, con todas las emisoras de Radio Fader (`luisfader.github.io/radiofader`). Para sumar una, agregar una línea a `STATIONS`.
- `radio.js` toma muestras de la hora del servidor desde el mismo sitio. Si faltan, usa la última referencia válida o la hora del dispositivo. Ajusta la reproducción al entrar, al volver de una pausa y tras una interrupción. Precarga el próximo tema cuando quedan menos de 35 segundos, salvo en modo de ahorro de datos.
- La emisión es una programación web sincronizada. Puede haber pequeñas diferencias por la conexión, el reloj y el dispositivo. Los archivos en un repositorio público siguen siendo accesibles fuera de la interfaz de la radio.

Las familias tipográficas Manrope y Lora se distribuyen con sus respectivas licencias OFL.
