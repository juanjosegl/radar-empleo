# Radar de empleo

[![Backend](https://github.com/juanjosegl/radar-empleo/actions/workflows/backend.yml/badge.svg)](https://github.com/juanjosegl/radar-empleo/actions/workflows/backend.yml)
[![Frontend](https://github.com/juanjosegl/radar-empleo/actions/workflows/frontend.yml/badge.svg)](https://github.com/juanjosegl/radar-empleo/actions/workflows/frontend.yml)

Servicio serverless en AWS que cada 2 horas busca ofertas de empleo nuevas, las puntúa contra mi perfil y me avisa por Telegram de las que encajan. Un panel web permite filtrarlas y editar el perfil de búsqueda.

**Panel en vivo:** https://d2hm7z6t1rqhcq.cloudfront.net/

![Panel de ofertas](docs/img/panel.png)

## Arquitectura

```mermaid
flowchart LR
  subgraph AWS
    SCH[EventBridge Scheduler<br/>cada 2 horas] --> COL[Lambda collector]
    COL --> DDB[(DynamoDB)]
    COL --> SSM[SSM Parameter Store<br/>token de Telegram]
    CF[CloudFront] --> S3[(S3 privado<br/>panel web)]
    API[API Gateway<br/>HTTP API] --> APIF[Lambda API]
    APIF --> DDB
    APIF -. al guardar el perfil .-> COL
    COG[Cognito] -. JWT .-> API
    CW[CloudWatch<br/>alarmas] --> SNS[SNS]
  end
  GOB[API de Get on Board] --> COL
  COL --> TG[Telegram]
  USR[Navegador] --> CF
  USR --> API
  USR --> COG
  SNS --> MAIL[Correo]
  GH[GitHub Actions] -- OIDC --> AWS
```

- **Recolección:** EventBridge Scheduler activa la Lambda `collector` cada 2 horas. Consulta la API pública de [Get on Board](https://www.getonbrd.com), normaliza y deduplica las ofertas, y marca en DynamoDB las ya vistas con un TTL de 30 días.
- **Puntuación:** reglas y palabras clave, sin modelos de lenguaje de pago. Suma por tecnologías del perfil, idioma, modalidad y ubicación, y resta si piden inglés avanzado. Cada oferta guarda los motivos de su puntaje.
- **Avisos:** las ofertas nuevas que superan el umbral llegan por Telegram. El token del bot está cifrado en SSM Parameter Store.
- **API:** HTTP API con `GET /jobs` y `GET /settings` públicas y `PUT /settings` protegida con Cognito y un autorizador JWT. Limitada a 2 peticiones por segundo.
- **Panel:** HTML, CSS y JavaScript sin frameworks, en un bucket S3 privado servido por CloudFront con Origin Access Control. El inicio de sesión usa código de autorización con PKCE.
- **Perfil editable:** tecnologías y su peso, umbral, categorías y países viven en DynamoDB. Al guardarlos, la API vuelve a ejecutar el collector y el panel se actualiza en segundos.
- **Observabilidad:** logs con retención de 7 días y una alarma por Lambda que avisa por correo si hay errores.
- **Infraestructura como código:** todo con AWS SAM (CloudFormation). Fuera de las plantillas solo quedan los parámetros de SSM y el presupuesto de AWS Budgets.
- **CI/CD:** GitHub Actions prueba cada push y despliega desde `main` con OIDC: no hay claves de AWS guardadas en GitHub.

## Costo

Diseñado para costo 0 dentro del Free plan de AWS, con una alerta de AWS Budgets de 1 USD.

| Servicio | Uso aproximado al mes | Capa gratuita |
|---|---|---|
| Lambda | 360 ejecuciones del collector, unos 600 GB-s | 1M solicitudes y 400.000 GB-s (Always Free) |
| DynamoDB | 10 RCU y 15 WCU aprovisionadas, menos de 1 MB | 25 RCU, 25 WCU y 25 GB (Always Free) |
| EventBridge Scheduler | 360 invocaciones | 14M invocaciones |
| CloudFront | Unos 30 KB por visita | 1 TB y 10M peticiones |
| Cognito | 1 usuario | 10.000 usuarios activos (plan Lite) |
| SNS y CloudWatch | 2 alarmas, correos solo si hay errores | 10 alarmas, 1.000 correos, 5 GB de logs |
| SSM Parameter Store | 3 parámetros estándar | Sin costo |
| API Gateway (HTTP API) | Unos miles de llamadas | En el Free plan se paga con créditos: 1 USD por millón |
| S3 | Panel y paquetes de despliegue, pocos MB | En el Free plan se paga con créditos: fracciones de centavo |

Servicios descartados por cobrar por hora o por uso fuera de la capa gratuita: EC2, RDS, NAT Gateway, Secrets Manager y Bedrock.

## Seguridad

- GitHub Actions asume un rol de IAM con OIDC. El rol solo acepta tokens de la rama `main` de este repositorio, identificado por ids inmutables, y no puede crear recursos por sí mismo: despliega a través de un rol de CloudFormation separado.
- Bucket del panel privado: solo CloudFront puede leerlo. HTTPS obligatorio y cabeceras de seguridad (HSTS, `X-Frame-Options`, `nosniff`).
- Cognito sin registro público; solo el administrador crea usuarios.
- El perfil que llega del panel se valida campo por campo y las palabras clave se escapan antes de armar expresiones regulares.
- El panel pinta todo con `textContent`, nunca con `innerHTML`.
- CORS limitado al dominio del panel.

## Desarrollo local

Requiere Node 24, que ejecuta TypeScript directamente.

```bash
cd backend
npm ci
npm test          # 25 pruebas: normalización, puntuación, mensajes, API y validación
npm run typecheck
npm run local     # consulta Get on Board e imprime las ofertas que superan el umbral
npm run deploy    # sam build + sam deploy (requiere aws login)
```

Para probar el panel en local: `python -m http.server 5500 --directory frontend`.

## Despliegue desde cero

1. Crear en SSM los parámetros `/radar-empleo/telegram-token` (SecureString), `/radar-empleo/telegram-chat-id` y `/radar-empleo/alert-email`.
2. Desplegar una sola vez el stack de arranque, que crea el proveedor OIDC, los roles y el bucket de paquetes:
   `aws cloudformation deploy --template-file backend/bootstrap.yaml --stack-name radar-empleo-bootstrap --capabilities CAPABILITY_NAMED_IAM`
3. Hacer push a `main`. GitHub Actions despliega el backend y luego el panel.

## Estructura

```
backend/     plantilla SAM, Lambdas (collector y API), lógica compartida y pruebas
  bootstrap.yaml  proveedor OIDC de GitHub y roles de despliegue (se crea una vez)
frontend/    panel web estático, servido desde S3 a través de CloudFront
docs/        bitácora de decisiones y cifras
.github/workflows/
  backend.yml    pruebas en cada push; en main, sam deploy con OIDC
  frontend.yml   en main, publica el panel en S3 e invalida la caché de CloudFront
  pages.yml      redirección desde GitHub Pages al panel
```

Frontend y backend viven en el mismo repositorio, pero cada uno se prueba y se despliega por separado según la carpeta que cambie.

Las decisiones técnicas, los incidentes y las cifras del proyecto están en [docs/bitacora.md](docs/bitacora.md).

## Fuente de datos

Las ofertas provienen de la API pública de [Get on Board](https://www.getonbrd.com). Cada oferta enlaza a su página original, los datos se muestran sin alterar y el panel deja de mostrarlos si tienen más de 24 horas. La puntuación es propia de este proyecto.

## Licencia

[MIT](LICENSE)
