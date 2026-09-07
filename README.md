# 🏦 Training Neobanco — Construir una app de banca dirigiendo a una IA

## 🎯 Objetivo del proyecto

Este proyecto **no se resuelve escribiendo código a mano**: se resuelve
**dirigiendo a un asistente de IA** con especificaciones claras y verificando
lo que produce.

Partes de tres ficheros de requisitos y una secuencia de prompts. El resultado
debe ser un neobanco funcionando: cuentas, transferencias, tarjetas,
domiciliaciones, tributos, depósitos, retiradas y préstamos, con su suite de
tests y desplegado en la plataforma.

Con este proyecto el alumno aprende:

- A convertir una idea vaga en un **SRS, una arquitectura y un modelo de datos**
  antes de escribir una línea.
- A **detectar cuándo la IA se inventa cosas**: tests que no prueban nada,
  documentación que promete garantías inexistentes, dependencias que nunca se
  instalaron.
- A razonar sobre **atomicidad y concurrencia** con dinero de por medio:
  transacciones, idempotencia, invariantes contables.
- A **desplegar en CI/CD** y a diagnosticar lo que falla en un entorno real,
  que nunca es lo mismo que en local.

## 📁 Qué hay en este repositorio

| Fichero | Para qué |
|---|---|
| `IDEAS.md` | Los requisitos de partida: funcionalidad, arquitectura y modelo de datos |
| `IDEAS2.md` | Una segunda tanda de requisitos, que llega **cuando el proyecto ya está hecho** |
| `PROMPT.md` | La secuencia de **14 prompts**, en orden, con notas sobre las trampas de cada uno |
| `gitlab-ci.yml.txt` | El fichero de despliegue del proyecto terminado, **como referencia** |

**No hay código.** Eso es lo que tienes que producir.

`gitlab-ci.yml.txt` va con esa extensión a propósito: GitLab solo ejecuta un
fichero llamado exactamente `.gitlab-ci.yml` en la raíz, así que este queda
inerte y tu fork no despliega nada hasta que tú lo decidas. Úsalo para comparar
contra el tuyo cuando llegues a los prompts 7 a 12.

## 🚀 Cómo trabajar

1. Haz **fork** de este repositorio a tu espacio personal y clónalo.
2. Abre tu asistente de IA en la carpeta del proyecto.
3. Ejecuta los prompts de `PROMPT.md` **en orden**, uno a uno. Son 14: los seis
   primeros construyen el proyecto y lo someten a una revisión crítica; el
   resto lo despliegan y lo arreglan contra un entorno real.
4. Tras cada prompt, **revisa lo que ha hecho antes de seguir**. Este es el
   trabajo de verdad; el resto lo escribe la máquina.

El prompt 1 te va a hacer preguntas de desambiguación. Contéstalas pensando: de
esas respuestas sale el diseño entero, y cambiarlas después cuesta caro.

## ✅ Cómo saber si lo has hecho bien

No basta con que la aplicación arranque. Estas son las señales de que el trabajo
está bien hecho:

**El dinero cuadra.** El saldo de cada cuenta debe ser exactamente la suma de
sus movimientos. Si tu implementación permite que diverjan, tienes un agujero
contable aunque la pantalla se vea bien.

**Los tests prueban lo que puede romperse.** Un test que solo comprueba el
camino feliz no vale nada aquí. Los que importan:

- Si falla el abono de una transferencia, ¿se revierte el cargo?
- Dos retiradas simultáneas sobre el mismo saldo, ¿pueden pasar las dos?
- El mismo webhook de pago entregado tres veces, ¿abona tres veces?
- ¿Se puede dejar una cuenta en negativo por alguna vía?

**La documentación no miente.** Si el documento de arquitectura dice que hay
una regla de lint o una CSP, tiene que existir. Documentar en presente algo que
no está construido es el error más fácil de cometer con una IA, y el más difícil
de detectar después.

**Nada se despliega sin pasar los tests.**

## ⚠️ Dos trampas en las que se cae siempre

**Coma flotante para dinero.** `0.1 + 0.2` no es `0.3`. Usa enteros de céntimos
desde el primer día; corregirlo después toca todo el código.

**Tests que se inventan su sujeto.** Si un test llama a un endpoint que no
existe, o siembra un saldo saltándose la lógica de negocio, pasará en verde sin
comprobar nada. Cuando un test pase a la primera, sospecha: rómpelo a propósito
y comprueba que falla.

## 📦 Entrega

El repositorio con el proyecto terminado, desplegado, y con la retrospectiva del
prompt 5. Se valora tanto lo que funciona como que **hayas dejado escrito con
honestidad lo que no** — qué quedó pendiente, qué se rompió y por qué.

<!-- BEGIN cc:que-se-valora -->
## 📋 Qué se valora

¡Hola! Para que tengas claro qué miramos al corregir tu proyecto del Neobanco, te cuento en qué nos fijamos:

Lo que más pesa es que tu Neobanco funcione como se espera y cumpla con todo lo que te pedimos en el enunciado. También es importante que tu código esté bien organizado y sea de calidad, y que tu vídeo demo sea claro y muestre bien tu trabajo. Por último, aunque con un peso menor, valoramos que expliques tus decisiones y que tu documentación sea útil.

Recuerda que el enunciado es la guía principal, y no te preocupes, no te penalizaremos por cosas que no se pidan explícitamente en él.
<!-- END cc:que-se-valora -->
