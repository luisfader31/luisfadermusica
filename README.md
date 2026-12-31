# Radio Fader · Instrumental

**Luis Fader es el autor de las 156 composiciones.** Cada MP3 musical incluye su nombre en la etiqueta de compositor.

[Español](https://luisfader31.github.io/luisfadermusica/?lang=es) · [Русский](https://luisfader31.github.io/luisfadermusica/?lang=ru)

El selector ES / RU cambia el idioma sin interrumpir el audio. El navegador recuerda la elección. La programación de las 156 grabaciones continúa las 24 horas. El reproductor muestra el tema al aire y tres próximos títulos en la hora local de cada oyente. Se puede escuchar, pausar, silenciar y regular el volumen.

[Consultar el catálogo de la radio](CATALOGO.md)

Las 108 entradas instrumentales del portal de bandas sonoras corresponden a 99 grabaciones. Nueve se publicaron también con títulos italianos. Cinco de las 99 ya sonaban en la radio. Las 94 incorporaciones conservan el audio de las grabaciones originales y se sirven desde este repositorio.

## Identificación de la emisora

El [spot de Radio Fader Instrumental](spot-radio-fader-instrumental.mp3) se emite en ruso para todos los oyentes. Dura 5,486 segundos. Suena catorce veces por vuelta, aproximadamente cada media hora, al terminar la obra más cercana al horario previsto. La última emisión del spot cierra la vuelta. El texto en pantalla acompaña el idioma elegido por el oyente.

## Uso

Abrí la página y tocá **Escuchar en vivo**. Al pausar, el dispositivo deja de reproducir. El horario sigue avanzando, incluso al cerrar la página. **Volver al vivo** sintoniza el punto actual.

Para probarla sin publicar, conservá los archivos juntos y abrí `index.html` en el navegador. En ese caso, cada equipo usa su reloj local y conviene mantener la hora automática activada.

## Oyentes en vivo

El número junto a **En vivo** estima cuántos navegadores tienen la música en reproducción con sonido. Abrir la página no suma. Al pausar o silenciar el reproductor se deja de contar. Una transición breve entre pistas conserva la escucha. Si el audio deja de avanzar durante más de unos seis segundos, la radio retira la marca de escucha hasta que se reanuda.

Las pestañas del mismo navegador comparten un identificador aleatorio mediante el almacenamiento local. Se renueva tras media hora de inactividad. Otro navegador, un perfil privado o un segundo dispositivo pueden contar por separado. La radio no puede detectar el volumen del equipo ni cuántas personas comparten un parlante.

`listeners.js` usa el canal independiente `radio-fader-instrumental-v1` de Supabase Realtime Presence del portal musical. Solo publica identificadores temporales en el canal público. El contador no escribe en el ranking ni necesita tablas nuevas. El código de la web solo utiliza la clave publicable del portal. Nunca incluyas una clave privada en el reproductor.

Si se pierde la conexión con el servicio, se muestra **Sin datos** hasta que vuelva la señal del contador. Una desconexión abrupta puede tardar unos segundos en reflejarse en otros navegadores. La reproducción funciona de manera independiente.

## Publicación

Subí el contenido de esta carpeta a la raíz del repositorio. La web está lista para GitHub Pages con **Deploy from a branch**, rama **main**, carpeta **/ (root)**. La radio se sirve directamente desde GitHub Pages. Solo el contador de oyentes necesita el servicio de presencia.

## Funcionamiento

- `tracks.js` contiene los títulos originales, el compositor, las rutas y las duraciones en milisegundos. La reproducción usa el audio nativo del navegador. Las imágenes provienen de los MP3 y de las portadas de los discos del catálogo. La de «Te amaré» y las de los temas del tarot (`tarot-*.svg`) se crearon para la emisora. Los temas del tarot (`tarot-*.mp3`) llevan el volumen (−15 LUFS) y los agudos corregidos.
- `schedule.js` calcula la programación a partir del tiempo UTC. Una vuelta dura 6 horas, 46 minutos y 41 segundos, incluidas las identificaciones. Cada tema aparece una vez por vuelta y cambia el orden sin repetir el último al empezar la siguiente.
- Temas a hora fija (`nightly` en `tracks.js`), fuera de la rotación: «Misterio triste» cada noche a las 23:00 de Moscú (20:00 UTC), «Madrugada» seguida de «Placer de la alegría» cada madrugada a las 03:00 de Moscú (00:00 UTC), e «Invierno tímido» todos los días a las 10:00 y a las 16:00 de Moscú (07:00 y 13:00 UTC). Entran al terminar el tema que suena a esa hora; la rotación se detiene mientras tanto y después sigue donde estaba.
- Temas de noche (`nightPool` en `tracks.js`): los 22 arcanos del tarot y diez piezas del disco «Плач с севера» (todas menos el tema principal) suenan solo entre las 20:00 y las 05:00 de Moscú, una vez por noche cada uno, repartidos en 32 horarios y con un orden distinto cada noche. Entran igual que los de hora fija.
- Volumen: las obras están entre −16 y −13,5 LUFS, salvo las diez piezas nocturnas de «Плач с севера», que van a −19 LUFS y con las notas más fuertes suavizadas (30/12/2026). El 24/12/2026 se ajustaron 66 y el spot, casi todas sin recodificar (`mp3gain`, solo cambia la ganancia). Una obra nueva conviene dejarla cerca de −14,5 LUFS.
- `switcher.js` agrega el botón **Cambiar de radio** en la cabecera, con todas las emisoras de Radio Fader (`luisfader.github.io/radiofader`). Para sumar una, agregar una línea a `STATIONS`.
- `radio.js` toma muestras de la hora del servidor desde el mismo sitio. Si faltan, usa la última referencia válida o la hora del dispositivo. Ajusta la reproducción al entrar, al volver de una pausa y tras una interrupción. Solicita la precarga nativa del siguiente tema en los navegadores compatibles, salvo en modo de ahorro de datos. Si el audio deja de avanzar, vuelve a sintonizar mientras el oyente siga conectado y no haya pulsado pausa.
- La emisión es una programación web sincronizada. Puede haber pequeñas diferencias por la conexión, el reloj y el dispositivo. Los archivos en un repositorio público siguen siendo accesibles fuera de la interfaz de la radio.

Las familias tipográficas Manrope y Lora se distribuyen con sus respectivas licencias OFL.
