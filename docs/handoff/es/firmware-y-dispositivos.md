# Entrega: firmware y configuración de dispositivos

Qué **recibe**, **entrega** y **almacena** cada equipo después de que el cliente
despliega el stack. Use este documento como checklist al incorporar release de
firmware, manufactura y dispositivos en campo.

## Roles

| Rol | Responsabilidad |
| --- | --------------- |
| **Plataforma / DevOps del cliente** | Desplegar stack, pruebas de humo, distribuir secretos |
| **Equipo release firmware** | Construir árbol APT firmado con GPG, publicar vía API |
| **Manufactura** | Provisionar identidad IoT por dispositivo, flashear config |
| **Runtime del dispositivo** | Renovar cookies firmadas, descargar firmware vía `apt` |

---

## Qué entrega plataforma tras el despliegue

Complete esta tabla con los outputs de CloudFormation (ver
[`despliegue-cliente.md`](despliegue-cliente.md) §3):

| Elemento | Output de ejemplo | Entregar a |
| -------- | ----------------- | ---------- |
| URL upload | `RepositoryUploadEndpoint` | Firmware |
| URL activate | `RepositoryActivateEndpoint` | Firmware |
| Valor API key | derivado de `ApiKeyId` | Firmware (secreto) |
| URL auth session | `AuthSessionEndpoint` | Manufactura / dispositivos |
| Dominio CloudFront | `DistributionDomainName` | Manufactura / dispositivos |
| Nombre policy IoT | `DeviceIoTPolicyName` | Manufactura |
| Template fleet provisioning | `FleetProvisioningTemplateName` | Manufactura |
| Spec OpenAPI | [`docs/openapi/openapi.yaml`](../../openapi/openapi.yaml) | Firmware |
| Colección Postman | [`postman/`](../../../postman/) | Firmware / QA |

**No** coloque el API key en dispositivos. **No** commitee secretos en git.

---

## Equipo release firmware

### Recibe de plataforma

- `RepositoryUploadEndpoint` y `RepositoryActivateEndpoint`
- API key (header `x-api-key`)
- Layout de claves S3 bajo `current/` (ver abajo)
- Contrato OpenAPI y diagrama de publicación

### Entrega al servicio

Un **árbol completo de repositorio Debian APT firmado con GPG**. El servicio aloja
archivos tal cual; no firma paquetes ni genera metadata.

Rutas mínimas para prueba de humo:

```text
stable/dists/stable/InRelease
stable/dists/stable/Release
```

En producción normalmente también incluyen:

```text
stable/dists/stable/Release.gpg
stable/dists/stable/main/binary-arm64/Packages
stable/dists/stable/main/binary-arm64/Packages.gz
stable/pool/main/.../*.deb
```

### Flujo de publicación

Ver [`docs/diagrams/publishing-flow.md`](../../diagrams/publishing-flow.md) (inglés)
y [`docs/testing.md`](../../testing.md) §1–5.

```text
POST /repository/upload   (lista de rutas de archivos)
  → PUT de cada archivo a URL presignada S3 (Content-Type exacto de la respuesta)
POST /repository/activate (publishId del upload)
  → archivos copiados a current/ + invalidación CloudFront
```

### Integración CI (típica)

1. Construir y firmar árbol APT offline.
2. Llamar `/repository/upload` con el manifiesto de rutas relativas.
3. Subir cada artefacto a S3 con las URLs presignadas.
4. Llamar `/repository/activate` con `publishId`.
5. Fallar el pipeline si activate no devuelve 200.

---

## Manufactura

### Recibe de plataforma

| Elemento | Propósito |
| -------- | --------- |
| `FleetProvisioningTemplateName` | Registrar Thing + certificado + policy por dispositivo |
| `DeviceIoTPolicyName` | Verificar adjunto de policy (referencia — el template la adjunta) |
| `AuthSessionEndpoint` | Validar que el dispositivo obtiene cookies (prueba de banco opcional) |
| `DistributionDomainName` | Config del agente / source apt |

### Aprovisionamiento por dispositivo (fleet template)

El stack crea un template IoT fleet provisioning llamado
`{ProjectName}-{Environment}-fp` (output: `FleetProvisioningTemplateName`).

Parámetros del template:

| Parámetro | Descripción |
| --------- | ----------- |
| `SerialNumber` | Único por dispositivo (nombre Thing: `device-{SerialNumber}`) |

Recursos creados por dispositivo provisionado:

- **Thing** IoT (`device-{SerialNumber}`)
- Certificado X.509 (**ACTIVE**)
- Adjunto de **device policy** (`{ProjectName}-{Environment}-device-policy`)

Use fleet provisioning de AWS IoT (claim certificate + `RegisterThing`) en su línea
de manufactura. La herramienta exacta depende del cliente; consulte la
[documentación AWS IoT fleet provisioning](https://docs.aws.amazon.com/iot/latest/developerguide/provision-wo-cert.html).

### Registros a capturar por dispositivo

Almacene en su MES / registro de dispositivos (mínimo para este servicio):

| Campo | Origen | Ejemplo |
| ----- | ------ | ------- |
| `serialNumber` | Entrada manufactura | `SN-2026-001234` |
| `certificateId` | Respuesta IoT `RegisterThing` | hex 64 caracteres |
| `thingName` | Template | `device-SN-2026-001234` |

El **PEM del certificado y la clave privada** pueden guardarse en el dispositivo
para mTLS futuro; el flujo actual de `/auth/session` usa **solo `certificateId`**.

### Prueba de banco (opcional)

Antes de enviar, en un dispositivo de prueba:

1. Configurar `IOT_CERTIFICATE_ID` en el dispositivo.
2. `POST /auth/session` → 200 con cookies.
3. Descargar archivo de prueba desde CloudFront con cookies.

Ver [`docs/testing.md`](../../testing.md) §6–7.

---

## Configuración del dispositivo (flash / imagen)

Instale el agente de referencia en [`examples/device-agent/`](../../../examples/device-agent/)
o integre lógica equivalente en su imagen OS.

### Variables de entorno requeridas

Archivo: `/etc/apt-repo-proxy/env` (ver [`config.example.env`](../../../examples/device-agent/config.example.env))

| Variable | Origen | Ejemplo |
| -------- | ------ | ------- |
| `AUTH_SESSION_URL` | Output `AuthSessionEndpoint` | `https://{api}.execute-api.{region}.amazonaws.com/prod/auth/session` |
| `IOT_CERTIFICATE_ID` | Registro manufactura | hex 64 chars de fleet provisioning |
| `CLOUDFRONT_DOMAIN` | Output `DistributionDomainName` | `d111111abcdef8.cloudfront.net` |
| `COOKIE_FILE` | Ruta local | `/etc/apt-repo-proxy/cookies.env` |
| `PROXY_LISTEN_HOST` | Local | `127.0.0.1` |
| `PROXY_LISTEN_PORT` | Local | `8888` |

### Configuración APT

`/etc/apt/apt.conf.d/99-repo-proxy`:

```text
Acquire::http::Proxy "http://127.0.0.1:8888";
Acquire::https::Proxy "http://127.0.0.1:8888";
```

Source del repositorio (vía proxy local):

```text
deb [trusted=yes] http://127.0.0.1:8888/stable stable main
```

El proxy reenvía a `https://{CLOUDFRONT_DOMAIN}/...` con cookies firmadas.

### Servicios systemd

```bash
sudo systemctl enable --now apt-repo-proxy-renew.timer
sudo systemctl enable --now apt-repo-proxy.service
```

La renovación de cookies corre cada 45 minutos (TTL default de cookies: 1 hora).

---

## Revocación

Para bloquear **nuevas** sesiones de un dispositivo perdido o dado de baja:

```bash
aws iot update-certificate --certificate-id "<certificateId>" --new-status INACTIVE
```

- Siguientes `POST /auth/session` → **403 Forbidden**
- Cookies ya emitidas siguen válidas hasta expirar (~`SessionCookieTtlSeconds`)

Ver [`docs/testing.md`](../../testing.md) §8 y ADR
[0009](../../adr/0009-device-authentication.md) (inglés).

---

## Checklist de entrega

### Plataforma → firmware

- [ ] URLs de endpoints upload y activate
- [ ] API key (canal seguro)
- [ ] OpenAPI + colección Postman
- [ ] Prueba de humo confirmada en el entorno objetivo

### Plataforma → manufactura

- [ ] `FleetProvisioningTemplateName`
- [ ] `DeviceIoTPolicyName`
- [ ] `AuthSessionEndpoint`
- [ ] `DistributionDomainName`
- [ ] Ruta del agente de referencia (`examples/device-agent/`)

### Manufactura → imagen del dispositivo

- [ ] `IOT_CERTIFICATE_ID` por unidad
- [ ] `AUTH_SESSION_URL` del entorno objetivo
- [ ] `CLOUDFRONT_DOMAIN`
- [ ] Units systemd + config proxy apt

### Firmware → AWS (continuo)

- [ ] Árbol APT firmado publicado vía upload + activate
- [ ] Sin API key en el dispositivo

---

## Documentación relacionada

| Documento | Tema |
| --------- | ---- |
| [`despliegue-cliente.md`](despliegue-cliente.md) | Despliegue en cuenta del cliente |
| [`docs/testing.md`](../../testing.md) | Pruebas de humo (inglés) |
| [`docs/diagrams/publishing-flow.md`](../../diagrams/publishing-flow.md) | Secuencia de publicación (inglés) |
| [`docs/diagrams/device-auth-flow.md`](../../diagrams/device-auth-flow.md) | Secuencia auth dispositivo (inglés) |
| [`docs/adr/0009-device-authentication.md`](../../adr/0009-device-authentication.md) | Decisiones de diseño auth (inglés) |
