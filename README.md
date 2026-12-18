# Radar de empleo

Servicio serverless en AWS que cada 2 horas busca ofertas de empleo nuevas, las puntúa contra mi perfil y me avisa por Telegram de las que encajan.

Panel en vivo: https://juanjosegl.github.io/radar-empleo/

Estado: en construcción. El README completo, con el diagrama de arquitectura, la tabla de costos y las capturas, llega en el último hito.

## Arquitectura prevista

- EventBridge Scheduler activa cada 2 horas una Lambda "collector" (Node 24, TypeScript, arm64).
- El collector consulta la API pública de [Get on Board](https://www.getonbrd.com), normaliza las ofertas y las guarda en DynamoDB sin duplicados.
- Cada oferta se puntúa con reglas y palabras clave: stack, idioma, modalidad y ubicación, con penalización si pide inglés B2 o superior.
- Las ofertas con puntaje alto llegan por Telegram.
- Una HTTP API (API Gateway y Lambda) expone `GET /jobs` y `GET /settings` para un panel estático en GitHub Pages.
- El perfil de búsqueda (tecnologías y su peso, umbral, categorías, países) se edita desde el panel con `PUT /settings`, protegido con Amazon Cognito y un autorizador JWT.
- Infraestructura como código con AWS SAM y despliegue con GitHub Actions mediante OIDC.
- Diseñado para costo 0 dentro del Free plan de AWS.

## Desarrollo local

Requiere Node 24, que ejecuta TypeScript directamente.

```bash
npm ci
npm test          # pruebas de normalización, deduplicación y puntuación
npm run typecheck
npm run local     # consulta Get on Board e imprime las ofertas que superan el umbral
npm run deploy    # sam build + sam deploy (requiere aws login)
```

El panel es HTML, CSS y JavaScript sin dependencias ni compilación (carpeta `web/`). Para probarlo en local: `python -m http.server 5500 --directory web`.

## Hitos

- [x] Hito 0: verificación del Free plan de AWS
- [x] Hito 1: collector, puntuación y pruebas en local
- [x] Hito 2: despliegue con DynamoDB, Scheduler y Telegram
- [x] Hito 3: API, panel y perfil editable con Cognito
- [ ] Hito 4: CI/CD con OIDC
- [ ] Hito 5: alarmas y README final

Las decisiones técnicas y las cifras del proyecto están en [docs/bitacora.md](docs/bitacora.md).

## Fuente de datos

Las ofertas provienen de la API pública de [Get on Board](https://www.getonbrd.com). Cada oferta enlaza a su página original y la puntuación es propia de este proyecto.

## Licencia

[MIT](LICENSE)
