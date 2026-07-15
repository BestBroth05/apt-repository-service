# Entrega para equipo de Firmware

Guía standalone para publicar firmware mediante el servicio de repositorio APT OTA.
Este documento está diseñado para compartirse fuera del repositorio de código.

## Objetivo

El servicio permite que el equipo de Firmware publique un árbol completo de
repositorio Debian APT firmado previamente con GPG. El servicio no genera paquetes,
no firma metadata y no modifica el contenido funcional del repositorio: únicamente
recibe los archivos, los coloca en staging y los publica de forma controlada para
distribución por CDN.

## Qué debe recibir Firmware

Plataforma debe entregar los siguientes valores del ambiente objetivo:

| Elemento | Valor |
| -------- | ----- |
| URL base del API | `<API_BASE_URL>` |
| Endpoint upload | `<API_BASE_URL>/repository/upload` |
| Endpoint activate | `<API_BASE_URL>/repository/activate` |
| API key | Entregar por canal seguro |
| Swagger UI | `<API_BASE_URL>/swagger` |
| OpenAPI YAML | Adjuntar archivo o indicar URL `<API_BASE_URL>/swagger/openapi.yaml` |
| Dominio CloudFront | `<CLOUDFRONT_DOMAIN>` |
| Colección Postman | `apt-repository-service.postman_collection.json` |
| Environment Postman | `ota-dev.postman_environment.json` o archivo equivalente del ambiente |

El API key es secreto. No debe ir en firmware, imagen del dispositivo, repositorio
git, tickets ni documentación compartida de forma pública.

## Responsabilidad de Firmware

Firmware debe construir y firmar offline el árbol APT que se va a publicar.

Rutas mínimas para una prueba de humo:

```text
stable/dists/stable/InRelease
stable/dists/stable/Release
```

En producción normalmente también se incluyen:

```text
stable/dists/stable/Release.gpg
stable/dists/stable/main/binary-arm64/Packages
stable/dists/stable/main/binary-arm64/Packages.gz
stable/pool/main/.../*.deb
```

Las rutas se publican relativas a la raíz del repositorio APT. Por ejemplo:

```text
stable/dists/stable/Release
stable/pool/main/app/app_1.2.3_arm64.deb
```

## Flujo de publicación

El flujo tiene tres pasos:

1. Solicitar sesión de upload.
2. Subir cada archivo a la URL presignada de S3.
3. Activar la publicación.

### 1. Crear sesión de upload

Request:

```http
POST /repository/upload
Content-Type: application/json
x-api-key: <API_KEY>
```

Body de ejemplo:

```json
{
  "files": [
    { "path": "stable/dists/stable/InRelease" },
    { "path": "stable/dists/stable/Release" }
  ]
}
```

Respuesta esperada:

```json
{
  "publishId": "<PUBLISH_ID>",
  "files": [
    {
      "path": "stable/dists/stable/InRelease",
      "uploadUrl": "https://..."
    }
  ]
}
```

Guardar el `publishId`; se usa en el paso de activación.

### 2. Subir archivos a S3

Por cada archivo de la respuesta anterior, hacer un `PUT` directo a su `uploadUrl`.

```http
PUT <uploadUrl>
Content-Type: <content-type indicado o esperado para el archivo>
```

Usar exactamente la ruta y el contenido correspondientes al árbol APT generado por
Firmware. Las URLs presignadas expiran en un tiempo corto, por lo que la publicación
debe correr como una operación continua dentro del pipeline.

### 3. Activar publicación

Request:

```http
POST /repository/activate
Content-Type: application/json
x-api-key: <API_KEY>
```

Body:

```json
{
  "publishId": "<PUBLISH_ID>"
}
```

Respuesta esperada:

```json
{
  "publishId": "<PUBLISH_ID>",
  "filesPublished": 2
}
```

Cuando la activación responde correctamente, los archivos se copian al árbol activo
(`current/` internamente) y se invalida la CDN para que los dispositivos reciban la
versión publicada.

## Validación de descarga

Las descargas no pasan por el API de gestión. Los dispositivos descargan desde
CloudFront usando cookies firmadas:

```text
https://<CLOUDFRONT_DOMAIN>/stable/dists/stable/Release
```

Para pruebas de Firmware/QA, la colección Postman incluye:

- Auth session para obtener cookies firmadas usando un `certificate_id` de prueba.
- Descarga positiva con cookies.
- Descarga negativa sin cookies, esperada con `403`.

El endpoint `/auth/session` no usa API key. Usa identidad de dispositivo:

```http
POST /auth/session
Content-Type: application/json
```

```json
{
  "certificateId": "<IOT_CERTIFICATE_ID>"
}
```

## Cómo obtener `certificate_id`

Para producción, Firmware normalmente **no genera** el `certificate_id`. Lo recibe
de Plataforma/Manufactura después del aprovisionamiento IoT del dispositivo.

Origen esperado:

```text
AWS IoT fleet provisioning / RegisterThing
  -> certificateId
  -> certificateArn
  -> policy IoT de dispositivo adjunta
```

El servicio valida que el certificado exista, esté `ACTIVE` y tenga adjunta la
policy IoT esperada para dispositivos. Un ID inventado, revocado o sin policy
adjunta no funcionará.

Para una prueba de humo controlada, Plataforma/QA puede generar un certificado IoT
de prueba en la cuenta AWS del ambiente:

```bash
aws iot create-keys-and-certificate \
  --set-as-active \
  --certificate-pem-outfile device-test.pem \
  --private-key-outfile device-test.key \
  --output json > iot-cert-test.json
```

Extraer los valores:

```bash
CERT_ID=$(python3 -c "import json; d=json.load(open('iot-cert-test.json')); print(d['certificateId'])")
CERT_ARN=$(python3 -c "import json; d=json.load(open('iot-cert-test.json')); print(d['certificateArn'])")
```

Adjuntar la policy IoT de dispositivo:

```bash
aws iot attach-policy \
  --policy-name "<DeviceIoTPolicyName>" \
  --target "$CERT_ARN"
```

El valor que se coloca en Postman es `CERT_ID`, en la variable `certificate_id`.
Los archivos `device-test.pem` y `device-test.key` son material sensible de prueba;
deben guardarse o destruirse según la política del ambiente.

## Uso de Postman

Archivos a entregar:

- `apt-repository-service.postman_collection.json`
- `ota-dev.postman_environment.json` o environment equivalente del ambiente objetivo

Pasos:

1. Importar ambos archivos en Postman.
2. Seleccionar el environment correcto.
3. Validar los valores prellenados del environment:
   - `base_url`: URL base del API.
   - `upload_endpoint`: endpoint de publicación inicial.
   - `activate_endpoint`: endpoint de activación.
   - `auth_session_endpoint`: endpoint para obtener cookies firmadas.
   - `swagger_url`: documentación Swagger.
   - `openapi_url`: contrato OpenAPI.
   - `cf_domain`: dominio CloudFront.
4. Configurar manualmente los secretos o valores de prueba:
   - `api_key`: API key entregado por canal seguro.
   - `certificate_id`: certificado IoT de prueba, si se validará descarga.
5. Ejecutar en orden:
   - `1. Publish repository`
   - `2. Device access`, solo si se validarán cookies y descarga.
   - `3. Revocation`, solo para pruebas de baja/revocación.

El archivo de environment puede incluir URLs y dominios no secretos. El `api_key`
debe permanecer vacío en el archivo compartido y capturarse en Postman como valor
local/current value por la persona autorizada.

## Reglas importantes

- No colocar el API key en dispositivos.
- No compartir el API key por correo o documentos sin cifrado.
- No publicar archivos sueltos incompletos si el árbol APT depende de metadata
  consistente.
- Firmware conserva la responsabilidad de firmar paquetes y metadata con GPG.
- El servicio aloja archivos tal cual; no corrige ni regenera `Packages`,
  `Release`, `InRelease` o `.deb`.
- La descarga productiva se hace por CloudFront, no por API Gateway.

## Checklist antes de entregar a Firmware

- [ ] URL base del API confirmada.
- [ ] Swagger UI accesible.
- [ ] OpenAPI YAML exportado o URL disponible.
- [ ] API key entregado por canal seguro.
- [ ] Dominio CloudFront confirmado.
- [ ] Colección Postman adjunta.
- [ ] Environment Postman sin secretos hardcodeados.
- [ ] Smoke test ejecutado al menos una vez en el ambiente objetivo.

## Paquete recomendado para compartir

Compartir únicamente estos artefactos:

```text
entrega-firmware-externa.md
apt-repository-service.postman_collection.json
ota-dev.postman_environment.json
openapi.yaml
```

También puede compartirse la URL pública de Swagger:

```text
<API_BASE_URL>/swagger
```

No es necesario compartir el repositorio de código para que Firmware integre su
pipeline de publicación.
