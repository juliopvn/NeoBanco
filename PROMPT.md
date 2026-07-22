
# PROMPT 1
usando el fichero IDEAS.md generar en un folder docs el srs con las funciones descritas. Tambien generar un fichero llamado ARQ.md con los datos de la arquitectura. Tambien vamos a generar un MODELO.md con las caracteristicas del modelo. Haga las preguntas que necesite para aclarar ambieguedades. 
# PROMPT 2
Realizar el plan teniendo que hay que realizar operaciones en paralelo.
# PROMPT 3
Realizar la implementacion y las pruebas.
# PROMPT 4
Usando el ficheros IDEAS2.md modificar las especifcaciones y todo lo necesario para implementar las features
# PROMPT 5
Hacer una retrospectiva de la sesion con cosas bien y mal hechas y cosas que han faltado.
# PROMPT 6    
usando la RETRO.md haz los cambios en el proyecto  para ajustarlo.
# PROMPT 7
EN VEZ DE github vamos a publicarlo en gitlab.codecrypto.academy con el usuario jviejo y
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

# PROMPT 8
 tenemos dos fixes en staging, una que no se pueden crear tarjetas y otras que en el proceso
  de seed hay que crear emisoras para el pago del tributos
