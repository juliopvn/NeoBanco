# Prompts del proyecto

Secuencia real de la sesión, en orden. Están **tal cual se escribieron**, con
sus erratas: dirigir a una IA con instrucciones imperfectas es lo que se hace en
la práctica.

Tras cada prompt, **revisa lo que ha hecho antes de seguir**.

---

## Construcción

# PROMPT 1
usando el fichero IDEAS.md generar en un folder docs el srs con las funciones descritas. Tambien generar un fichero llamado ARQ.md con los datos de la arquitectura. Tambien vamos a generar un MODELO.md con las caracteristicas del modelo. Haga las preguntas que necesite para aclarar ambieguedades.

# PROMPT 2
Realizar el plan teniendo que hay que realizar operaciones en paralelo.

# PROMPT 3
Realizar la implementacion y las pruebas.

# PROMPT 4
Usando el ficheros IDEAS2.md modificar las especifcaciones y todo lo necesario para implementar las features

> La **impersonación de usuarios** entra por aquí: es el punto 2 del rol admin
> en `IDEAS2.md`. Contradice una regla que el propio SRS escribió en el prompt 1
> —el admin no opera sobre cuentas ajenas—. Detectar esa contradicción y
> resolverla forma parte del ejercicio.

## Revisión crítica

# PROMPT 5
Hacer una retrospectiva de la sesion con cosas bien y mal hechas y cosas que han faltado y grabar en RETRO.md

# PROMPT 6
usando la RETRO.md haz los cambios en el proyecto para ajustarlo.

## Despliegue

# PROMPT 7
EN VEZ DE github vamos a publicarlo en gitlab.codecrypto.academy con el usuario <TU_USUARIO> y
este plantilla de cicd
```yaml
# Esta app usa Postgres + MongoDB + bucket RustFS.
include:
  - project: 'internos/templates-cicd'
    ref: main
    file:
      - 'templates/provision-mongo.yml'
      - 'templates/build-deploy.yml'
```
mantenemos pendiente telemetria, stripe, accesibilidad, rnf-02 y rnf-14

> El comentario del YAML dice Postgres y RustFS, pero esta aplicación no usa
> ninguno de los dos. Copiarlo sin pensar aprovisiona recursos que nadie toca.

# PROMPT 8
el magic link me redirige a esto https://0.0.0.0:3000/panel

> Un fallo que **solo aparece detrás de un proxy inverso** y nunca en local.
> Conviene entender por qué antes de arreglarlo.

# PROMPT 9
modifica el provisioning para que sea una bdd por usuario y proyecto

# PROMPT 10
si quiero procesar los test en cloudrun como se haria esto?

> Los runners son de tipo *shell*: no admiten `services:`, así que no hay forma
> de levantar un contenedor de MongoDB. Y los tests de integración necesitan
> transacciones, que exigen un replica set.

# PROMPT 11
si quiero hacer un despliegue por rama, por ejemplo staging, prod. Habria que cambiar las url de traefik para reflejar <usuario>-<proyecto>-<rama>.alumnos.codecrypto.academy y parametrizar el deploy con la rama

# PROMPT 12
quiero que no se despliegue la main y que haya dos ramas una staging y otra prod para dos entornos de staging y de prod

> Cada entorno necesita **su propia base de datos**. Si staging comparte datos
> con producción, no sirve para lo que sirve un staging.

## Datos de demostración

# PROMPT 13
habria que poner un boton en la home llamado debug protegido por la password admin123 que permita borrar los datos de las colecciones y hacer un seed de 10 cuentas con fondos y un admin. Cuando haya acabado que aparezca un popup con las cuentas creadas.

> Dos trampas: borrar colecciones en vez de documentos destruye los índices, y
> sembrar el saldo a mano rompe el invariante `saldo == Σ movimientos`.

## Correcciones sobre el entorno desplegado

# PROMPT 14
tenemos dos fixes en staging, una que no se pueden crear tarjetas y otras que en el proceso de seed hay que crear emisoras para el pago del tributos

> El de las tarjetas no es un fallo de lógica: es una variable de entorno que la
> plataforma no inyecta y que en producción es obligatoria. El error llegaba a la
> interfaz como un "ha ocurrido un error" genérico, sin pista de la causa.
