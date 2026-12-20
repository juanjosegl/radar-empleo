# Bitácora de decisiones y cifras

Notas para el README y para los posts de LinkedIn.

## Hito 0 - Verificación del Free plan (2026-12-18)

### Condiciones del Free plan de AWS (documentación oficial)
- Crédito de bienvenida: 100 USD. Hasta 100 USD más por actividades (20 USD cada una). Tres actividades encajan con el proyecto: crear un presupuesto en AWS Budgets, crear una app con Lambda y crear una tabla en DynamoDB.
- Duración: 6 meses o hasta gastar los créditos, lo que ocurra primero. No se puede extender.
- Al terminar: la cuenta se cierra y AWS guarda los datos 90 días. Para recuperarla hay que pasar al Paid plan dentro de esos 90 días.
- En el Free plan solo está activa la capa "Always Free". Las ofertas de 12 meses (API Gateway, S3) no aplican: su uso se descuenta de los créditos.
- El Always Free sigue vigente después de pasar al Paid plan.
- Trampa: unirse a AWS Organizations (por ejemplo, para usar IAM Identity Center) pasa la cuenta al Paid plan automáticamente.
- Contradicción en la documentación: el vencimiento de los créditos aparece como 6 meses y como 12 meses. Revisar la fecha real en la consola de Billing.

### Límites gratuitos por servicio
| Servicio | Límite gratis | Tipo |
|---|---|---|
| Lambda | 1M solicitudes y 400.000 GB-s al mes | Always Free |
| DynamoDB | 25 GB, 25 RCU y 25 WCU aprovisionadas | Always Free (solo modo aprovisionado) |
| EventBridge Scheduler | 14M invocaciones al mes | Free Tier |
| SNS | 1.000 correos al mes | Always Free |
| CloudWatch | 5 GB de logs, 10 alarmas, 10 métricas | Free Tier |
| SSM Parameter Store | Parámetros estándar sin costo | Sin costo |
| AWS Budgets | Presupuestos con notificaciones sin costo | Sin costo |
| API Gateway HTTP API | 1M llamadas al mes, 12 meses, solo Paid plan | Créditos en el Free plan (1 USD por millón) |
| S3 (artefactos de SAM) | 12 meses, solo Paid plan | Créditos (KB de uso) |

### Get on Board
- API pública verificada: `GET https://www.getonbrd.com/api/v0/search/jobs?query=...` responde 200 sin API key. También `GET /api/v0/categories/{slug}/jobs`.
- Límite actual: 20 solicitudes cada 5 segundos por IP.
- Términos (sección 7.1): citar "Get on Board" como fuente, enlazar cada oferta a `links.public_url`, mostrar los datos sin alterar, refrescar al menos cada 24 h y quitar ofertas que dejen de estar publicadas, no recolectar postulaciones, no revender los datos ni entrenar modelos. Las alertas y recomendaciones están permitidas.

### Decisiones
- DynamoDB en modo aprovisionado (no on-demand): el Always Free solo cubre capacidad aprovisionada. Con on-demand, cada escritura se cobra.
- Lambdas fuera de VPC: salen a internet (Get on Board, Telegram) sin NAT Gateway.
- El panel solo muestra ofertas vistas por el collector en las últimas 24 h, para cumplir los términos de Get on Board.
- Acceso local con `aws login` (credenciales temporales) en vez de claves de acceso.

## Hito 1 - Collector y puntuación en local (2026-12-18)

### Decisiones
- Node 24 ejecuta TypeScript directamente (type stripping): sin tsx, ts-node ni paso de compilación para las pruebas. Solo dos dependencias de desarrollo: `typescript` (chequeo de tipos) y `@types/node`.
- Pruebas con `node:test`, el runner integrado de Node: cero dependencias de pruebas.
- Se consultan 4 categorías de Get on Board (programming, sysadmin-devops-qa, mobile-developer, machine-learning-ai) en vez de buscar palabra por palabra: menos peticiones y nada se escapa.
- Expresiones regulares con límites de palabra Unicode: `\b` de JavaScript no reconoce tildes, y había que evitar que "Java" coincidiera con "JavaScript" o "IA" con "historia".
- Puntaje de 0 a 100: stack (hasta 50), título (10), idioma (+15 español, -15 inglés), modalidad (+20 remota, -30 presencial fuera de Colombia) y -25 si pide inglés B2 o superior. Umbral de aviso: 60.

### Cifras de la primera ejecución local
- 475 ofertas recibidas en 4,4 segundos, 35 con puntaje de 60 o más (7 %).
- 12 pruebas automáticas.

## Hito 2 - Despliegue con DynamoDB, Scheduler y Telegram (2026-12-18)

### La cuenta de AWS en 2026
- El registro nuevo de AWS ya no entrega una cuenta suelta: crea una organización administrada por AWS con IAM Identity Center ya configurado, y cada "proyecto" es una cuenta miembro. El Free plan se mantiene (183 días y 100 USD de crédito al crearla).
- El primer intento de registro quedó a medias porque el banco no autorizó el cobro temporal de verificación de la tarjeta (compra internacional). Pasa mucho en Colombia.
- No hay que pulsar "Activate advanced features": eso saca la cuenta del Free plan.
- Región del proyecto: us-east-2 (Ohio).

### Decisiones
- Repositorio único: la plantilla SAM despliega todo junto. Separarlo en varios repos solo duplicaría la configuración de OIDC y obligaría a sincronizar versiones.
- Diseño de tabla única: `pk = "JOB"` y `sk = id` para cada oferta vista, más un ítem `SNAPSHOT/latest` con los ids publicados en la última ejecución. El panel solo mostrará esos ids, así se cumple la regla de Get on Board de retirar ofertas despublicadas en 24 h sin reescribir cientos de ítems en cada ejecución.
- Solo se escriben las ofertas nuevas. Reescribir las 475 cada 2 horas gastaría 475 WCU por ejecución; guardar solo las nuevas deja el uso en unas pocas decenas.
- Capacidad aprovisionada de 10 RCU y 15 WCU: dentro de las 25 + 25 gratis. La capacidad de ráfaga acumula hasta 300 segundos sin usar y cubre los picos de cada ejecución.
- Se avisa por Telegram antes de guardar: si Telegram falla, la ejecución termina con error y las ofertas siguen contando como nuevas la próxima vez. Es mejor un aviso repetido que uno perdido.
- Máximo 10 ofertas por aviso, agrupadas en un solo mensaje: la primera ejecución encontró 35.
- Sin reintentos automáticos (ni en el Scheduler ni en Lambda): la siguiente ejecución llega en 2 horas.
- AWS SDK v3 excluido del paquete porque ya viene en el runtime de Lambda: el collector empaquetado con esbuild pesa 9,4 KB.
- Token de Telegram en SSM como SecureString estándar (gratis, cifrado con la llave administrada de AWS). Se lee una vez por arranque en frío y nunca se escribe en los logs.

### Primer despliegue
- La consola nueva no tiene selector de región: la región se ve en la URL (`us-east-2`) o en los detalles del proyecto en settings.aws.com.
- Acceso a la CLI con `aws login`: asume el rol `AccountFullAccessRole` del proyecto con credenciales temporales. No se creó ninguna clave de acceso.
- `sam deploy` crea 6 recursos en menos de 2 minutos.
- La primera invocación falló con `ProvisionedThroughputExceededException`. Una tabla recién creada no tiene capacidad de ráfaga acumulada, y el ítem snapshot (unos 28 KB, o sea 28 WCU en una sola escritura) superaba las 10 WCU. Solución: reintentos adaptativos del SDK (`retryMode: 'adaptive'`), que frenan del lado del cliente, y 15 WCU. Como el aviso va antes de guardar, el mensaje de Telegram ya había salido.
- Segunda invocación: 474 ofertas revisadas en 6,4 segundos, 144 MB de memoria usados de 256 MB.
- Leer los ids guardados consume 31,5 RCU por ejecución (474 ítems, unos 250 KB).

## Hito 3 - API, panel y perfil editable (2026-12-18)

### Decisiones
- Panel web en GitHub Pages en lugar de app de escritorio: cualquiera lo abre con un enlace, sirve como demo para reclutadores y cuesta 0.
- El perfil de búsqueda dejó de estar en el código: vive en DynamoDB (`SETTINGS/profile`) y se edita desde el panel. Al guardar, la API invoca el collector en segundo plano y las ofertas se vuelven a puntuar en segundos.
- Edición protegida con Amazon Cognito, plan Lite: 10.000 usuarios activos al mes gratis y sin vencimiento. Sin registro público (solo el administrador crea usuarios) y con el autorizador JWT de la HTTP API, así que la Lambda nunca recibe una petición sin token válido.
- Inicio de sesión con código de autorización y PKCE escrito a mano (unas 40 líneas con `crypto.subtle`), sin librerías de autenticación.
- Las palabras clave que llegan del panel se escapan antes de armar la expresión regular, así nadie puede inyectar un patrón (por ejemplo, uno que dispare un ReDoS). El perfil se valida campo por campo y se reconstruye para descartar atributos desconocidos.
- Rediseño del snapshot: ahora guarda las ofertas publicadas ya puntuadas (sin el texto completo). El panel lee un solo ítem y `GET /jobs` no necesita consultas ni índices.
- Las marcas de "oferta ya vista" quedaron mínimas (id, fecha y TTL): leer los ids por ejecución bajó de 31,5 a unas pocas RCU.
- La API guarda el snapshot un minuto en memoria y responde con `Cache-Control: max-age=300`.
- La HTTP API está limitada a 2 peticiones por segundo (ráfaga de 5): es pública y cada lectura consume capacidad de DynamoDB.
- Términos de Get on Board: el panel cita la fuente, enlaza cada oferta y `GET /jobs` deja de mostrar datos si el snapshot tiene más de 24 horas.
- El panel no usa frameworks: un solo archivo de JavaScript con módulos ES. Todo se pinta con `textContent`, nunca con `innerHTML`, así un título de oferta no puede inyectar código. (En el hito 6 pasó a React.)

### Cifras
- 286 de 474 ofertas quedan en el panel (las de puntaje 0 se descartan). El snapshot pesa unos 160 KB.
- Lambda de la API empaquetada: 5,9 KB. Collector: 7,5 KB.
- 25 pruebas automáticas.

## Hito 4 - CI/CD con OIDC y panel en S3 + CloudFront (2026-12-19)

### Decisiones
- Un solo repositorio con `backend/` y `frontend/`. Cada carpeta tiene su workflow, que corre solo si esa carpeta cambia: la separación de dos repos sin duplicar configuración ni coordinar cambios entre ellos.
- GitHub Actions entra a AWS con OIDC: GitHub firma un token de corta vida y AWS lo cambia por credenciales temporales. No hay claves de acceso guardadas en ningún lado.
- El rol que asume GitHub solo acepta tokens de la rama `main` de este repositorio. No puede crear recursos por sí mismo: lanza el stack con un segundo rol de CloudFormation y además solo puede subir el panel e invalidar la caché.
- El rol de CloudFormation tiene PowerUserAccess y permisos de IAM limitados a roles que empiezan por `radar-empleo-`. Su propio nombre (`radar-deploy-cloudformation`) queda fuera de ese patrón, así el stack no puede ampliarse los permisos.
- Los roles y el proveedor OIDC viven en un stack aparte (`bootstrap.yaml`) que se despliega una sola vez a mano: es el huevo y la gallina, el pipeline no puede crear el rol con el que se autentica.
- Los paquetes de SAM van a un bucket propio con borrado automático a los 7 días, en lugar del bucket que crea `resolve_s3`, que crece para siempre.
- El panel pasó de GitHub Pages a un bucket S3 privado servido por CloudFront con Origin Access Control: nadie puede leer el bucket directamente, HTTPS obligatorio y cabeceras de seguridad con políticas administradas por AWS. GitHub Pages quedó como redirección para no romper enlaces viejos.
- CloudFront con la capa gratuita normal (1 TB y 10 millones de peticiones al mes) y no con el plan de tarifa plana Free, que exige asociar AWS WAF.

### Cifras
- El stack de arranque crea 4 recursos. Agregar S3 y CloudFront al stack principal tomó unos 5 minutos, casi todo esperando la distribución.
- GitHub firma los tokens OIDC con ids inmutables (`repo:juanjosegl@161148042/radar-empleo@1502459119:...`), no con el nombre del repo. La primera condición con el nombre falló con "Not authorized to perform sts:AssumeRoleWithWebIdentity"; CloudTrail mostró el sub real. Con ids, un repo borrado y recreado con el mismo nombre no hereda el acceso.
- Las sesiones de `aws login` duran como máximo 12 horas. Con una sesión vieja, CloudFormation rechazó la creación de roles con "The security token included in the request is invalid" aunque otras llamadas seguían funcionando.

## Hito 5 - Alarmas y README final (2026-12-19)

### Decisiones
- Una alarma de CloudWatch por Lambda sobre la métrica `Errors` (suma de 5 minutos, umbral 1). Avisa por correo con SNS al fallar y también cuando vuelve a estar bien.
- `TreatMissingData: notBreaching`: el collector corre cada 2 horas, así que la mayoría de los periodos no tiene datos y eso no es una falla.
- El correo de las alertas está en SSM y la plantilla lo lee con una referencia dinámica (`{{resolve:ssm:...}}`), así no queda escrito en el repositorio público.
- Las alarmas se desplegaron con el pipeline, no desde la terminal: primer cambio de infraestructura hecho solo con un push.

### Cifras
- 2 alarmas de 10 gratis. El despliegue desde GitHub Actions tarda menos de un minuto.

## Hito 6 - Panel en React y API en NestJS (2026-12-19)

### Decisiones
- La API pasó de un `switch` sobre `routeKey` a NestJS: módulos por funcionalidad (`jobs`, `settings`), servicios inyectables, un pipe que reutiliza `validateProfile` y un filtro global que mantiene la forma `{ errors: string[] }`. Se eligió NestJS por ser el framework de backend Node más pedido en ofertas remotas en español; en el snapshot del radar de ese día, 0 de 298 ofertas pedían Rust.
- NestJS corre en Lambda con `@codegenie/serverless-express`. La app se crea una vez por contenedor y se reutiliza entre invocaciones.
- esbuild no emite `emitDecoratorMetadata`, así que la inyección se declara con `@Inject(Clase)` explícito. Así se mantiene el empaquetado de SAM con esbuild en lugar de sumar SWC o tsc al build.
- El bundle es ESM, pero Express es CommonJS: un `banner` con `createRequire` le da un `require` real. Los paquetes opcionales de Nest (microservicios, websockets, class-validator) quedan como externos.
- DynamoDB y Lambda quedaron detrás de `StoreService` y `CollectorService`: las pruebas e2e levantan la app Nest completa con `@nestjs/testing` y supertest y reemplazan solo esos dos servicios.
- El panel pasó a React 19 + TypeScript con Vite. TanStack Query maneja caché y reintentos, react-hook-form el formulario del perfil y react-i18next los idiomas. CSS Modules con tokens propios en lugar de Tailwind o una librería de componentes, para que el diseño no se parezca a todos los demás.
- `backend/src/contract.ts` define las respuestas HTTP y el panel lo importa solo como tipos: si la API cambia una respuesta, el panel deja de compilar en CI.
- Los motivos del puntaje se siguen guardando en español; el panel los reconoce por patrón y los traduce, sin tocar el formato que ya usa Telegram.
- Tema claro, oscuro o según el sistema con `light-dark()` en cada token de color, y un script en `index.html` que aplica el tema guardado antes del primer pintado.
- Diseño: papel cálido y un solo color de señal, serif editorial para titulares y mono para datos. El radar ubica cada oferta según su puntaje (más cerca del centro, mejor) y se ilumina al pasar sobre su tarjeta.
- Fuentes desde npm (`@fontsource`), servidas desde CloudFront: sin peticiones a Google.
- La pantalla de inicio de sesión de Cognito usa los colores del panel con `UserPoolUICustomizationAttachment`. Es la UI clásica, gratis en el plan Lite: solo admite unas pocas clases y propiedades (sin fuentes propias, bordes redondeados ni fondo de página). El login administrado con editor de marca exige el plan Essentials, así que se descartó por la regla de costo 0.
- En S3, los assets con hash quedan en caché un año (`immutable`) y `index.html` se revalida siempre, así solo hace falta invalidar `index.html` en CloudFront.

### Cifras
- Lambda de la API empaquetada: 5,9 KB antes, 1,5 MB con NestJS y Express (minificado). En local la app Nest arranca en unos 70 ms.
- Panel: 128 KB de JavaScript con gzip y 7 KB de CSS.
- 32 pruebas en el backend (7 nuevas e2e de la API) y 8 en el panel.

## Hito 7 - Cualquiera puede usar el radar con su CV (2026-12-20)

### Decisiones
- El collector recorre las 18 categorías de Get on Board y publica todas las ofertas activas, con su texto, en `data/jobs.json` dentro del bucket del panel. CloudFront lo sirve con 5 minutos de caché. La Lambda solo tiene permiso `s3:PutObject` sobre `data/*`, y el despliegue del panel excluye esa carpeta del `sync --delete`.
- El perfil del dueño y sus avisos no cambian: el collector filtra por sus categorías antes de puntuar y avisar.
- Los visitantes puntúan en el navegador con el mismo `score.ts` de la Lambda, importado directo desde el backend. Un solo motor de puntaje, dos lugares de ejecución: no hay forma de que el panel y Telegram den números distintos para el mismo perfil.
- El CV se lee en el navegador: pdf.js para PDF y fflate para descomprimir el DOCX. Ambos se cargan solo al subir un archivo. Nada se envía a un servidor, así que no hay datos personales que guardar ni proteger en AWS, y el costo sigue en 0.
- La detección es por reglas, no por IA: un catálogo de unas 50 tecnologías con sus palabras clave y su categoría. Lo que más se repite en el CV vale 10 puntos y el resto 5. Se descartaron palabras ambiguas en español (go, c, r, usa) porque daban falsos positivos.
- El perfil del visitante vive en `localStorage` y se valida con el mismo `validateProfile` de la API.
- Arreglo de diseño: en modo solo lectura las casillas ocultas de los chips de categorías volvían a verse encima del texto, porque `input:disabled` tenía más especificidad que la regla que las ocultaba.

### Cifras
- 964 ofertas activas en todas las categorías (478 en las del dueño). El collector tarda unos 12 s.
- `data/jobs.json`: 3 MB, 880 KB con gzip. Se descarga solo si el visitante usa su propio perfil.
- Panel: 136 KB de JavaScript con gzip; pdf.js (133 KB) aparte, cargado bajo demanda.
- 33 pruebas en el backend y 15 en el panel.

## Hito 8 - Afinidad con IA entre el CV y las ofertas (2026-12-20)

### Decisiones
- Se descartaron un LLM por API (no es costo 0 y el CV saldría del navegador), Bedrock (fuera de las reglas del proyecto) y Gemini Nano en Chrome (solo escritorio con hardware potente). Se eligieron embeddings: un modelo pequeño que convierte texto en un vector de significado.
- Modelo: `multilingual-e5-small` cuantizado (int8) con transformers.js. Es multilingüe porque casi todas las ofertas están en español. Pesa 118 MB, no unos 34 como se estimó al principio: el vocabulario multilingüe ocupa la mayor parte. Por eso en el navegador es opcional y la interfaz avisa el tamaño antes de descargar.
- El vector de cada oferta lo calcula una Lambda aparte (embedder) que el collector invoca de forma asíncrona. Si falla, los avisos y el panel siguen igual, solo que sin afinidad. Solo calcula las ofertas nuevas y reutiliza las demás.
- transformers.js y onnxruntime van en una capa de Lambda armada con un Makefile: se instalan solo los binarios de Linux arm64 y se quita la versión web de onnxruntime. Bajó de 450 MB a 71 MB. Como los imports ESM no buscan en `NODE_PATH`, la Lambda carga la librería por su ruta en `/opt`.
- Se probaron dos textos por oferta: solo el título y el título más los primeros 600 caracteres. El segundo ordena mejor; el texto completo diluye el sentido.
- La similitud de e5 cae en un rango estrecho que cambia con cada CV, así que los puntos son relativos: la mitad menos afín de las ofertas de las categorías elegidas suma 0 y el 5 % más afín suma +20. Va como un motivo más del desglose, así el puntaje sigue siendo explicable.
- Los vectores se guardan en int8 (4 veces menos espacio) y en un archivo aparte, que el navegador solo pide si el visitante calculó la afinidad.

### Cifras
- Primera ejecución del embedder: 964 ofertas en 77 s, con 1 GB de memoria de los 2 GB asignados. Las siguientes reutilizan todo y tardan menos de 1 s, más unos segundos por cada oferta nueva.
- Consumo estimado: unos 20.000 GB-segundos al mes, de los 400.000 gratis de Lambda.
- `data/embeddings.json`: 312 KB con gzip.
- En el navegador: modelo y runtime descargados y vector del CV calculado en unos 18 s la primera vez; después queda en caché.
- Con tres CVs de prueba (datos, móvil y QA), la afinidad subió las ofertas que encajaban y bajó las que solo compartían palabras clave. Por ejemplo, para QA de automatización bajaron las de QA funcional en Dynamics 365.
- 37 pruebas en el backend y 16 en el panel.
