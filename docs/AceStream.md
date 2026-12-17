# Cómo ver AceStream en IP Player

Guía para **Google Chrome de escritorio** en [Windows](#windows), [macOS](#macos) y [Linux](#linux). El motor de Ace Stream recibe la emisión. Para los canales que Chrome no puede decodificar, el conversor de IP Player usa Node.js y FFmpeg para producir vídeo H.264 y audio AAC.

**Si ya usas IP Player**, entra en **Ayuda (?) → Guía → Instalar y comprobar AceStream**. Si ves los dos indicadores verdes, ve directamente al paso 4. Puedes repetir la comprobación mientras ves un canal.

![Comprobación de Ace Stream Engine y FFmpeg en IP Player](AceStream.png)

## 1. Carga la extensión en Chrome

1. Descomprime el proyecto en una carpeta que vayas a conservar. Localiza la que contiene `manifest.json`, `player.html` y la carpeta `native`.
2. Escribe `chrome://extensions` en la barra de direcciones. Activa **Modo de desarrollador**, pulsa **Cargar descomprimida** y selecciona esa carpeta.
3. Abre IP Player desde el menú de extensiones de Chrome.

Si actualizas una copia que ya tienes, conserva su carpeta y usa **Volver a cargar** en su ficha. Guarda los cambios pendientes antes de recargar porque Chrome puede cerrar el reproductor. Evita quitar la extensión para conservar las listas locales.

## 2. Instala y abre el motor

Sigue las instrucciones de tu sistema. Después abre **Ayuda → Guía → Instalar y comprobar AceStream** y pulsa **Volver a comprobar**. Espera a que aparezca **En ejecución** con la versión del motor. El motor debe seguir abierto durante la reproducción.

IP Player consulta el [puerto local 6878](https://docs.acestream.net/developers/connect-to-engine/). La comprobación no solicita ningún canal. Al reproducir, Ace Stream usa P2P fuera del proxy de IP Player y puede compartir datos con otros participantes.

### Windows

Descarga [Ace Stream Media para Windows](https://www.acestream.org/), instálalo en el equipo donde usas Chrome y abre **Ace Stream Engine** desde Inicio.

### macOS

En Mac con Intel o Apple Silicon puedes ejecutar el motor de Linux mediante [Docker Desktop](https://docs.docker.com/desktop/setup/install/mac-install/). Esta opción utiliza una [imagen comunitaria de jopsis](https://hub.docker.com/r/jopsis/acestream) para AMD64 y ARM64. Revisa su procedencia antes de usarla. La configuración de IP Player fija la versión mediante su huella SHA-256 y solo publica la API en `127.0.0.1:6878`.

1. Instala Docker Desktop para tu procesador, ábrelo y espera a que esté listo.
2. Abre Terminal, escribe `cd ` con un espacio al final, arrastra la carpeta de la extensión a la ventana y pulsa Intro.
3. Ejecuta el siguiente comando. La primera vez Docker descargará la imagen.

   ```sh
   docker compose -f native/compose.yaml up -d
   ```

Puedes cerrar Terminal y mantener Docker abierto. Repite el comando para volver a iniciar el motor. Para pararlo, ejecuta `docker compose -f native/compose.yaml stop`. Para retirar el contenedor, ejecuta `docker compose -f native/compose.yaml down`. Estos comandos se ejecutan desde la carpeta de la extensión.

### Linux

Descarga una [compilación de Ace Stream Engine](https://docs.acestream.net/products/#linux) compatible con tu distribución y arquitectura. Extrae el paquete, por ejemplo en `~/.local/share/acestream`. Desde la carpeta donde está el archivo `start-engine`, [inicia el motor](https://docs.acestream.net/developers/running-engine-desktop/) y deja abierta esa terminal.

```sh
./start-engine --client-console
```

Si no hay una compilación compatible, puedes seguir los pasos de [macOS](#macos) con [Docker Engine y Compose](https://docs.docker.com/engine/install/) en Linux. Usa un solo motor a la vez.

## 3. Activa la conversión automática

Puedes probar los canales compatibles directamente tras el paso 2. Para tener también conversión automática, instala [Node.js LTS](https://nodejs.org/es/download) (22 o posterior) y [FFmpeg](https://ffmpeg.org/download.html) con los codificadores `libx264` y `aac`. Hazlo en el sistema donde abres Chrome, incluso si usas Docker para el motor.

### Dependencias en Windows

1. Abre PowerShell y ejecuta cada línea si te falta el programa correspondiente.

   ```powershell
   winget install --id OpenJS.NodeJS.LTS --exact --source winget
   winget install --id Gyan.FFmpeg --exact --source winget
   ```

   Si no dispones de WinGet, instala [Node.js LTS](https://nodejs.org/es/download) (22 o posterior) y [FFmpeg para Windows](https://ffmpeg.org/download.html#build-windows). Si descargas FFmpeg en un ZIP, extráelo y añade a la variable de usuario `Path` la carpeta `bin` que contiene `ffmpeg.exe`.

2. Cierra la terminal. En el Explorador de archivos abre **la misma carpeta que seleccionaste en Chrome**. Escribe `powershell` en la barra de direcciones y pulsa Intro. Verifica los programas.

   ```powershell
   node --version
   ffmpeg -hide_banner -encoders | Select-String ' libx264 | aac '
   ```

   Debes ver una versión de Node.js y los dos codificadores, `libx264` y `aac`. Si falta alguno, comprueba el paso anterior.

### Dependencias en macOS y Linux

En **macOS**, si usas [Homebrew](https://brew.sh/), ejecuta `brew install node ffmpeg`. En **Debian o Ubuntu**, instala FFmpeg con `sudo apt install ffmpeg` y usa el [instalador de Node.js](https://nodejs.org/es/download) si la versión de tu distribución es anterior a la 22. En otras distribuciones utiliza los paquetes equivalentes.

Abre otra terminal y comprueba la versión y los dos codificadores.

```sh
node --version
ffmpeg -hide_banner -encoders | grep -E ' libx264 | aac '
```

### Registro en los tres sistemas

Desde la carpeta que contiene `manifest.json`, con tu usuario habitual y sin `sudo`, ejecuta lo siguiente.

```sh
node native/install.mjs
```

Debe aparecer **Conversor de IP Player registrado**. El instalador autoriza el ID de la extensión correspondiente a la ruta de esa carpeta. Puedes compararlo con el de `chrome://extensions`. El [registro del auxiliar de Google Chrome](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging) depende del sistema.

| Sistema | Dónde se registra para tu usuario |
|---|---|
| Windows | Registro de Chrome en `HKCU` y archivos en `%LOCALAPPDATA%\IPPlayer\AceStream` |
| macOS | `~/Library/Application Support/Google/Chrome/NativeMessagingHosts/` |
| Linux | `~/.config/google-chrome/NativeMessagingHosts/` o la carpeta configurada con `CHROME_CONFIG_HOME` o `XDG_CONFIG_HOME` |

En `chrome://extensions` pulsa **Volver a cargar** en IP Player. Abre el reproductor de nuevo y verifica en **Ayuda** que aparece **FFmpeg · Disponible**. Puedes cerrar la terminal de instalación. Chrome inicia el conversor cuando hace falta.

## 4. Reproduce o guarda un canal

1. Pulsa **Añadir → Canal** o la tecla **N**. Pega el enlace completo `acestream://` seguido del identificador de 40 caracteres hexadecimales. También puedes pegar solo el identificador.
2. Deja el tipo y el motor en automático. Comprueba los indicadores bajo el enlace.
3. Pulsa **Solo reproducir** para probarlo sin crear una lista. Para guardarlo, selecciona una lista o pon nombre a una nueva y pulsa **Guardar**.

En listas M3U y JSON utiliza el enlace completo. No necesitas convertirlo a M3U8. Si aparece **AceStream · FFmpeg** durante la reproducción, el conversor está trabajando y puede aumentar el uso de CPU.

## Si algo falla

| Mensaje o síntoma | Qué hacer |
|---|---|
| **Instalado, sin respuesta** | El auxiliar encontró el ejecutable en una ruta conocida o detectó el contenedor local de IP Player. Reinicia el motor como indica el paso 2 y pulsa **Volver a comprobar**. |
| **Docker no responde** | Abre Docker y ejecuta `docker compose -f native/compose.yaml ps` desde la carpeta de la extensión. Si Docker está cerrado, el auxiliar no puede comprobar si existe el contenedor. |
| **Sin respuesta en el puerto 6878** | Comprueba si el motor está abierto. Sin el auxiliar o con una instalación en otra ruta, la extensión no puede confirmar si está instalado cuando no responde. Prueba [la consulta local de versión](http://127.0.0.1:6878/webui/api/service?method=get_version). Si devuelve una versión, repite la comprobación. |
| **Conversor no detectado** | Comprueba el paso 3. Ejecuta de nuevo el instalador si has movido la carpeta, actualizado el auxiliar o cambiado las rutas de Node.js o FFmpeg. Recarga la extensión en `chrome://extensions` y vuelve a abrirla. |
| **Faltan FFmpeg o sus códecs** | Comprueba los dos codificadores del paso 3 y vuelve a registrar el conversor. |
| **Ambos indicadores verdes, pero el canal no carga** | Comprueba el ID y prueba otra emisión disponible. Los indicadores verifican el equipo, no la disponibilidad de cada emisión. |

Para quitar solo el conversor, cierra la reproducción y ejecuta `node native/install.mjs --remove` desde la carpeta de la extensión. Se conservan las listas, Ace Stream, Node.js y FFmpeg.
