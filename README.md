# Cozy Lab: Unpacking

Juego relajante de ordenar un laboratorio, inspirado en *Unpacking*. Hecho con
**Vite + TypeScript + Phaser 3**, pixel art y formato vertical para celular
(también jugable en PC).

- 5 capítulos jugables: de la niñez a su propio laboratorio.
- Objetos que viajan entre capítulos (el peluche, el cuaderno, la taza, la foto…).
- Progreso y posiciones guardados en `localStorage`.
- Sonido generado con Web Audio (sin archivos de audio) y vibración en celular.
- PWA instalable y con soporte offline.

## Historia: de la lupa al microscopio

1. **El rincón de los descubrimientos** (niñez): una lupa, frascos con tesoros y
   un microscopio de juguete. *“Todo empezó haciendo preguntas pequeñas sobre el
   mundo grande.”*
2. **Primer laboratorio** (universidad): bata, casillero, mesada compartida y la
   primera micropipeta. *“Las manos temblaban un poco… pero ya sabías que este
   era tu lugar.”*
3. **El salón de ciencias** (docencia): gises, maquetas, libretas de alumnos y
   una taza de café. *“Enseñar también es sembrar curiosidad en alguien más.”*
4. **La mesada de maestría** (investigación): micropipetas, cajas de Petri,
   laptop, foto polaroid y post-its. *“Entre protocolos, desvelos y resultados
   que al fin salen…”*
5. **Tu propio laboratorio** (futuro): microscopio binocular, incubadora, tesis
   empastada y todos los recuerdos que la trajeron hasta aquí. *“Siempre
   admirándote.”*

Los objetos con `"traveling": true` reaparecen en varios capítulos con mensajes
que conectan una etapa con la siguiente. La historia se cuenta sola.

## Requisitos

- Node.js 20 o superior.
- npm.

## Desarrollo

```bash
npm install
npm run dev
```

Vite imprime una URL local y una URL de red (`Network`). Para probar en el
celular, abre la URL de red desde el teléfono estando en la misma Wi-Fi.

> La instalación como PWA y el service worker necesitan HTTPS o `localhost`.
> En la URL de red por HTTP el juego funciona, pero el modo offline/instalación
> no se activa hasta desplegarlo (Vercel ya entrega HTTPS).

Otros comandos:

```bash
npm run build         # comprueba tipos y genera dist/
npm run preview       # sirve dist/ para probar la build
npm run typecheck     # solo TypeScript
npm run sprites       # crea solo los PNG que falten
npm run sprites:force # regenera todos los PNG base (sobrescribe arte)
npm run sprites:check # valida que no falte ningún PNG (CI)
npm run validate      # valida la estructura de los niveles (CI)
```

## Desplegar en GitHub + Vercel

1. Crea el repositorio (una sola vez):

   ```bash
   git init
   git add .
   git commit -m "Cozy Lab: primer nivel jugable"
   git branch -M main
   git remote add origin https://github.com/TU-USUARIO/cozy-lab.git
   git push -u origin main
   ```

2. En [vercel.com](https://vercel.com), **Add New → Project** e importa el repo.
   Vercel detecta Vite automáticamente. Si no, usa:
   - Framework: `Vite`
   - Build Command: `npm run build`
   - Output Directory: `dist`

3. Deploy. Cada push a `main` vuelve a desplegar. `vercel.json` ya incluye los
   headers de caché para el service worker, los sprites mutables, la fuente y
   los iconos.

### Instalar en el celular

- **Android / Chrome:** menú → "Instalar aplicación" o "Añadir a pantalla de inicio".
- **iPhone / Safari:** Compartir → "Añadir a pantalla de inicio".

El manifest bloquea la orientación vertical en modo instalado. En navegador,
si giras el teléfono, aparece un aviso para volver a vertical.

## Cómo jugar

- La primera vez verás una bienvenida breve y pistas paso a paso en el Nivel 1.
  Cuando completas el primer capítulo o ya tienes progreso guardado, esas ayudas
  dejan de aparecer. La ayuda con `?` sigue siempre disponible.
- En el menú, el capítulo actual queda seleccionado: pulsa el botón grande para
  continuar. Los números 1–5 permiten elegir otro capítulo y las palomitas marcan
  los completados.
- Toca una caja para abrirla.
- Arrastra un objeto a su sitio. La sombra indica dónde va a caer.
- El objeto flota sobre el dedo para que no tapes el destino.
- Toca un objeto colocado para girarlo (o cambiar su variante).
- Algunas puertas se abren tocándolas.
- Los objetos en rojo están mal colocados: muévelos a otra zona.
- Fíjate en los objetos que viajan: el peluche, el cuaderno, la lupa, la taza,
  la foto y los post-its cuentan la historia entre capítulos.
- En PC: `Esc` vuelve al menú y `R` dos veces reinicia el nivel.
- En el menú, el botón `?` explica los controles y permite borrar todo el
  progreso (pide un segundo toque para confirmar).

## Editar contenido

### Niveles

Cada nivel vive en `src/data/levels/levelN.json` y se carga automáticamente.
La estructura está tipada en `src/types/level.ts`.

- `zones`: superficies donde se puede soltar algo (`mesada`, `repisa_alta`,
  `gabinete_interno`, `gradilla`, `escritorio_personal`, `tablero`, `pizarron`,
  `vitrina`, `piso`). Una zona con `"door": true` empieza cerrada y se abre
  tocándola. `tablero` es el corcho del cuarto infantil, `pizarron` la repisa del
  pizarrón y `vitrina` la vitrina de logros del laboratorio final.
- `boxStyle`: `carton` (niñez/aula) o `plastico` (niveles 4–5) para cambiar el
  aspecto de las cajas de la bandeja.
- `boxes`: cajas de la bandeja. Cada caja lista los `id` de los objetos que
  contiene.
- `items`: definición de cada objeto. `valid` son los tipos de zona aceptados;
  `invalidMsg` es el mensaje cuando no encaja. `count` permite varias copias;
  `stackable` las apila, `message` muestra una nota cariñosa al colocarlo bien y
  `traveling` marca los recuerdos que reaparecen en otros capítulos.
- `hosts`: para objetos que ofrecen huecos, como la gradilla con los tubos.
- `ending`: la nota de la polaroid final.

Antes de compilar, `npm run validate` comprueba que los ids no se repitan, que
cada item exista en una caja, que los sprites estén en `ASSET_KEYS` y tengan PNG,
que las zonas válidas existan, que la bandeja no pase de 12 objetos y que los
objetos viajeros aparezcan en más de un capítulo. El CI lo ejecuta.

Para añadir un nivel: copia un JSON existente, cambia `id`, rellena zonas, cajas
e items y pon `"ready": true`. El menú lo desbloquea al completar el anterior.

Los `uid` de cada copia se generan solos y son únicos aunque el mismo objeto
aparezca en varias cajas.

### Sprites

El juego carga PNG desde `public/sprites/<clave>.png`. Los PNG base se generan
desde los mapas de píxeles de `src/graphics/spriteMaps.json` y el script de
cajas e iconos del HUD. Como el canvas interno es 2x, los objetos se exportan a
**2x** (normalmente 24×24) y se dibujan a 1x para conservar su tamaño en el
mundo. Los mapas de `spriteMaps.json` siguen siendo 1x: el generador les aplica
un escalado Scale2x con esquinas suavizadas, bisel de luz/sombra, una banda de
sombra suave y un brillo puntual en cristal y metal.

```bash
npm run sprites        # crea solo los que falten; conserva tu arte
npm run sprites:check  # valida que no falte ninguno (lo usa el CI)
npm run sprites:force  # regenera todo; úsalo solo para volver a los placeholders
```

Para usar tu arte de Aseprite:

1. Exporta cada sprite a **2x**, idealmente 24×24 a 32×32, con fondo
   transparente. Así coincide con la resolución interna y se muestra a 1x.
2. Reemplaza el PNG conservando la misma clave. `npm run sprites` no vuelve a
   tocar los archivos que ya existen.
3. Si añades una clave nueva, agrégala a `ASSET_KEYS` en
   `src/config/AssetManifest.ts` y crea su mapa en `spriteMaps.json` (o su
   dibujo en el script). Después ejecuta `npm run sprites` para generar solo
   ese PNG. Si dibujas el mapa ya a 2x, añade la clave a `hiRes` para que el
   generador no lo escale otra vez.
4. `USE_REAL_SPRITES` ya está activo; no hay que tocar código.

Si falta un PNG, `PlaceholderSprites.ts` genera la textura de respaldo en
runtime. `scripts/export-sprites.mjs` también dibuja las cajas de cartón y
plástico y los iconos de 16×16 del HUD. El CI ejecuta `npm run sprites:check`
para avisar si falta alguna clave, sin sobrescribir arte personalizado.

### Sets visuales de los Niveles 1 a 5

El Nivel 1 usa el set de la infancia: ventana con cortina y sol, escritorio
infantil con cajón lateral, repisa pintada, tablero de corcho, caja de cartón y
los objetos `lupa`, `frasco_hojas`, `frasco_piedras`, `frasco`, `vaso_crayones`,
`dibujo_celula` y `lampara_noche`. El antiguo `peluche` es ahora **Kika**, una
gatita calicó de ojos azul y verde. También aparece **Tato**, un peluche de
armadillo. El tablero puede llenarse con `dibujo_laboratorio` y `dibujo_kika`,
dos dibujos infantiles firmados “E.”. La segunda sala es **El patio**.

El Nivel 2 usa el set universitario: pared de azulejos blancos y menta, piso de
linóleo gris, mesada oscura con cajón y patas metálicas, estante metálico y
casillero alto con balda, gancho y puerta. Añade `piseta`, `calculadora`,
`mochila` y el termo de agua, además de la gradilla y los tubos. El
`dibujo_hoja`, firmado “E.”, aparece como una nota personal del campus. La
segunda sala es el **Cuarto de preparación**.

El Nivel 3 usa el set del salón: pizarrón verde con esquema de célula, ventana
escolar, escritorio de profesora con dos cajones, librero didáctico de tres
niveles y repisa del pizarrón. Añade `pila_cuadernos`, `caja_plumones`,
`borrador_pizarron`, `maqueta_celula`, `folder_planeacion` y `dibujo_cohete`,
otro dibujo de infancia firmado “E.” que vuelve a aparecer en clase. La repisa
del pizarrón es un tipo de zona propio (`pizarron`). La segunda sala es **La
oficina**.

El Nivel 4 usa el set de maestría: pared moderna blanca/gris azulado, mesada
experimental con zona delimitada de bioseguridad, repisa metálica de reactivos,
área limpia y escritorio de tesis. Añade el tablero personal para la foto y los
post-its, la `minicentrifuga` y el `dibujo_adn`, un corazón de hélices firmado
“E.”. Las cajas son contenedores plásticos. La segunda sala es la **Cámara de
cultivos**.

El Nivel 5 usa el set del laboratorio propio: pared luminosa, ventanal con
plantas, mesada principal con gabinetes, vitrina de logros y escritorio para la
carta final. Añade `incubadora`, `espectrofotometro`, `carta_final` y el
`dibujo_nosotros`, que cierra la serie de dibujos de “E.” junto a Kika y Tato.
La segunda sala es **La oficina**.

Los escenarios incluyen decoración ambiental (carteles, relojes, plantas,
alfombras, luces y detalles de materiales) colocada fuera de las zonas de
colocación, para que el cuarto se sienta habitado sin estorbar el juego.

Kika, la gatita calicó, también aparece en la repisa del menú principal. Tato,
el armadillo, viaja por L1, L2 y L5. El pie del menú y las notas finales están
dedicados a Mimo, con la firma “E.”.

### Salas y deslizamiento

Cada nivel tiene dos salas contiguas. Se cambia de sala deslizando
horizontalmente sobre el cuarto (no sobre un objeto o una caja): la cámara sigue
el gesto y se ancla a la sala más cercana. Las cajas, la bandeja y el HUD quedan
fijos arriba/abajo, y unos puntos indican en qué sala estás.

- L1: El rincón · El patio.
- L2: El laboratorio · Cuarto de preparación.
- L3: El salón · La oficina.
- L4: La mesada · Cámara de cultivos.
- L5: El laboratorio · La oficina.

Las salas secundarias reutilizan el lenguaje visual del nivel (azulejos, madera,
luz fría, paneles cálidos) y añaden superficies de colocación propias. La
arquitectura admite más salas añadiendo entradas a `rooms` y zonas con su
`room`.

El HUD pasó a iconos de 16×16 (`hud_menu`, `hud_reset`, `hud_sound_on`,
`hud_sound_off`).

### Primera experiencia, accesibilidad y PWA

- Bienvenida personalizada **“Para Mimo”**, firmada por E.
- **Kika interactiva** en el menú: maullido/ronroneo, notas cariñosas y balanceo suave.
- **Pistas de Kika** si pasan muchos segundos sin colocar objetos.
- **Galería “El cuaderno de E.”** al completar los cinco capítulos, con los seis dibujos y sus notas.
- **Polaroid final especial** con `dibujo_nosotros` y acceso directo al cuaderno.
- **Instalación como app** desde la ayuda (`beforeinstallprompt` y ruta manual en iPhone).
- **Zonas seguras** (`env(safe-area-inset-*)` + `viewport-fit=cover`) para notch y barra de gestos.
- **Refuerzo para daltonismo**: sombra verde/roja más badge `OK`/`X`.
- **Movimiento reducido** y confirmación de dos toques antes de borrar el progreso.
- **Sonido procedural**: maullido, ronroneo, lápiz al colocar dibujos de E. y ambiente suave del menú.

### Textos y notas

Los mensajes personales están en los JSON (`message` de cada item y `ending`).
La fuente pixel es **VT323** (`public/fonts/VT323-Regular.ttf`, licencia OFL).

## Estructura

```
src/
  config/       tamaño del juego, paleta, estilos de texto, sprites
  data/levels/  niveles JSON (se cargan solos)
  graphics/     mapas de sprites y respaldo procedural
  scenes/       Boot, Menú, Nivel, Polaroid final
  systems/      arrastre, validación de zonas, guardado, audio
  types/        tipos de los niveles
scripts/
  export-sprites.mjs  genera los PNG base (npm run sprites)
public/
  sprites/         PNG del juego (reemplazables por tu arte)
  fonts/           VT323 + licencia
  icons/           iconos PWA
```

## Notas de despliegue

- El canvas se renderiza internamente a 360×640, pero el mundo lógico sigue
  midiendo 180×320 (`RENDER_SCALE` en `src/config/gameConfig.ts`). Esa doble
  resolución es la que mantiene nítido el texto pequeño al ampliarlo en pantalla.
- El service worker se actualiza solo (`registerType: 'autoUpdate'`). Si acabas
  de desplegar y ves la versión anterior, recarga una vez más o cierra y abre
  la PWA.
- El bundle principal ronda 365 KB gzip; el aviso de tamaño de Vite está
  subido a 1600 KB porque Phaser pesa lo suyo.
- Si cambias el nombre del repo o lo sirves en un subdirectorio, revisa `base`
  en `vite.config.ts` y `start_url`/`scope` del manifest.
- Los iconos están en `public/icons/` (192, 512 y maskable). Reemplázalos por tu
  arte si quieres.

## Créditos

- [Phaser 3](https://phaser.io/) — motor del juego.
- [Vite](https://vitejs.dev/) y `vite-plugin-pwa`.
- [VT323](https://fonts.google.com/specimen/VT323) — fuente pixel (SIL OFL).
- Hecho con cariño para alguien que ordena el laboratorio mejor que nadie.
