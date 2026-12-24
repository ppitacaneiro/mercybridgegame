# Mercy Bridge

Videojuego arcade para navegador ambientado en el puente de la Misericordia de Viveiro. Tienes un minuto para atravesar el puente, cruzar la carretera, superar a quienes bloquean la Puerta de Carlos V y llegar a la Plaza Mayor.

El juego tiene dos versiones. **Verano** incluye jevis y fodechinchos en las aceras. **Invierno** cambia el paisaje por lluvia y viento del Nordés. Los señores te paran para hablar del tiempo y las señoras con carrito se detienen para ofrecerle una chuche a la perrita.

## Requisitos

- Node.js y npm

## Desarrollo local

```powershell
npm ci
npm run dev
```

Abre la dirección que indique Vite, normalmente [http://localhost:5173](http://localhost:5173).

Para generar y probar la versión de producción:

```powershell
npm run build
npm run preview
```

## Pruebas

```powershell
npm ci
npm test
```

Las pruebas unitarias cubren las reglas de cruce y el tráfico del puente. Las pruebas de integración abren el juego en Chrome y comprueban la carga, los controles móviles y la disposición de escritorio. En cada `push` a `main`, GitHub Actions ejecuta ambas en Chromium antes de publicar en Pages. Si Chrome no está instalado en tu equipo, instala Chromium con `npx playwright install chromium` y ejecuta `$env:CI=1; npm run test:integration` en PowerShell.
Si el puerto de pruebas está ocupado, puedes elegir otro con `$env:PLAYWRIGHT_PORT=4176; npm test`.

## Controles

| Acción | Control |
| --- | --- |
| Elegir verano o invierno | `1` o `2`, o tocar una opción del menú |
| Acelerar y frenar en el puente | `↑` y `↓` |
| Moverse lateralmente | `←` y `→` |
| Golpear con el bate en verano o el paraguas en invierno | `X` |
| Pausar, reanudar o reiniciar la partida al terminar | `Espacio` |
| Activar o silenciar el sonido | `M` o el botón de música del menú |
| Volver al selector de estación | `Esc` |

La protagonista comienza en la acera izquierda del acceso al puente de la Misericordia y camina despacio con su border collie a su lado. Lleva pantalones cortos y camiseta de tiras en verano, y vaqueros y chupa de cuero negra en invierno. Mantén `↑` para acelerar. En invierno el Nordés la empuja hacia la derecha y reduce su velocidad. Frente a la Puerta de Carlos V puedes usar las flechas o tocar un destino en pantalla. En verano cruzan coches y estorban turistas; en invierno pasan tronos de Semana Santa y cofrades con capuchón. Tras superar a los cuatro personajes que custodian la puerta y cruzar el arco, llegas a la Plaza Mayor.

En pantallas táctiles aparecen botones para moverse, acelerar, frenar, golpear y pausar. Para probar el juego desde un móvil en la misma red local, inicia Vite con `npm run dev -- --host 0.0.0.0` y abre desde el móvil la dirección de red del ordenador.

Un choque con un vehículo cuesta una vida y la partida continúa desde el lugar del impacto. Si te topas con un peatón, la protagonista se queda quieta durante dos segundos mientras el tráfico y la cuenta atrás siguen en marcha.

En el primer paso de cebra tendrás que cruzar a la acera derecha y en el segundo volver a la izquierda. Los coches que ya están pasando siguen su marcha y los siguientes ceden el paso hasta que superes el desvío.

## Proyecto

El juego utiliza Phaser, TypeScript y Vite. Los gráficos del juego y los efectos de sonido se generan mediante código. El menú incluye una ilustración en pixel art basada en una fotografía del puente de la Misericordia.

`BootScene` coordina la partida y los controles. `BridgeTraffic` gestiona coches y peatones; `GameRenderer` dibuja el menú y las distintas fases a partir del estado de la escena.

La música de fondo es una adaptación de «Catro vellos mariñeiros», con las dos voces de la [partitura de la Folkoteca Galega](https://folkotecagalega.gal/pezas/valses/catro-vellos-marineiros/catro-vellos-marineiros-partitura), un tempo un 10 % más rápido, timbres electrónicos de 8 bits y acompañamiento de bajo y percusión digital. El MIDI original de la partitura se conserva en `src/assets/catro-vellos-marineiros.midi`. El audio se puede regenerar con `node scripts/render-arcade-music.mjs`.

Partitura procedente de [Folkoteca Galega](https://folkotecagalega.gal), bajo licencia [CC BY-NC 4.0](https://folkotecagalega.gal/licenza), para uso no comercial con reconocimiento de la fuente.

## Estado

Es un prototipo jugable. La arquitectura del puente, la puerta y el entorno está representada de forma aproximada en pixel art.
