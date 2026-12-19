# Mercybridge

Videojuego arcade para navegador ambientado en el puente de la Misericordia de Viveiro. El objetivo es avanzar por el puente, cruzar la carretera al llegar a la villa, derrotar a la excursión que bloquea la Puerta de Carlos V y pasar bajo su arco.

El juego tiene dos versiones. **Verano** incluye jevis y fodechinchos en las aceras. **Invierno** cambia el paisaje por lluvia y viento del Nordés y presenta selores que detienen al jugador para hablarle.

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

## Controles

| Acción | Control |
| --- | --- |
| Elegir verano o invierno | `1` o `2`, o tocar una opción del menú |
| Acelerar y frenar en el puente | `↑` y `↓` |
| Moverse lateralmente | `←` y `→` |
| Golpear con el bate en verano o el paraguas en invierno | `X` |
| Iniciar, pausar o continuar un diálogo | `Espacio` |
| Activar o silenciar el sonido | `M` |
| Volver al selector de estación | `Esc` |

La protagonista, vestida con vaqueros y chupa de cuero negra, camina despacio al iniciar la partida y su border collie corre a su lado. Mantén `↑` para acelerar. En invierno el Nordés la empuja hacia la derecha y reduce su velocidad. Frente a la Puerta de Carlos V puedes usar las flechas o tocar un destino en pantalla. En verano cruzan coches y estorban turistas; en invierno pasan tronos de Semana Santa y cofrades con capuchón. Tras superar a los cuatro personajes que custodian la puerta y cruzar el arco, llegas a la Plaza Mayor.

En pantallas táctiles aparecen botones para moverse, retroceder, usar el bate y pausar. Para probar el juego desde un móvil en la misma red local, inicia Vite con `npm run dev -- --host 0.0.0.0` y abre desde el móvil la dirección de red del ordenador.

## Proyecto

El juego utiliza Phaser, TypeScript y Vite. Los gráficos y el audio se generan mediante código. La música de fondo es un arreglo original de estilo retro inspirado en el aire marinero de «Catro vellos mariñeiros».

## Estado

Es un prototipo jugable. La arquitectura del puente, la puerta y el entorno está representada de forma aproximada en pixel art.
