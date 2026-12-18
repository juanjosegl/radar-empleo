# Radar de empleo

Servicio serverless en AWS que cada 2 horas busca ofertas de empleo nuevas, las puntúa contra mi perfil y me avisa por Telegram de las que encajan.

Estado: en construcción. El README completo, con el diagrama de arquitectura, la tabla de costos y las capturas, llega en el último hito.

## Arquitectura prevista

- EventBridge Scheduler activa cada 2 horas una Lambda "collector" (Node 24, TypeScript, arm64).
- El collector consulta la API pública de [Get on Board](https://www.getonbrd.com), normaliza las ofertas y las guarda en DynamoDB sin duplicados.
- Cada oferta se puntúa con reglas y palabras clave: stack, idioma, modalidad y ubicación, con penalización si pide inglés B2 o superior.
- Las ofertas con puntaje alto llegan por Telegram.
- Una HTTP API (API Gateway y Lambda) expone `GET /jobs` para un panel estático en GitHub Pages.
- Infraestructura como código con AWS SAM y despliegue con GitHub Actions mediante OIDC.
- Diseñado para costo 0 dentro del Free plan de AWS.

## Desarrollo local

Requiere Node 24, que ejecuta TypeScript directamente.

```bash
npm ci
npm test          # pruebas de normalización, deduplicación y puntuación
npm run typecheck
npm run local     # consulta Get on Board e imprime las ofertas que superan el umbral
```

## Hitos

- [x] Hito 0: verificación del Free plan de AWS
- [x] Hito 1: collector, puntuación y pruebas en local
- [ ] Hito 2: despliegue con DynamoDB, Scheduler y Telegram
- [ ] Hito 3: API y panel
- [ ] Hito 4: CI/CD con OIDC
- [ ] Hito 5: alarmas y README final

Las decisiones técnicas y las cifras del proyecto están en [docs/bitacora.md](docs/bitacora.md).

## Fuente de datos

Las ofertas provienen de la API pública de [Get on Board](https://www.getonbrd.com). Cada oferta enlaza a su página original y la puntuación es propia de este proyecto.

## Licencia

[MIT](LICENSE)
