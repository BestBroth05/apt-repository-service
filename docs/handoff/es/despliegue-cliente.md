# Guía de despliegue para el cliente

Despliegue del servicio de repositorio APT en **su propia cuenta AWS** usando el
mismo `template.yaml` incluido en este repositorio. No se requieren pasos manuales
en la consola de AWS más allá de ejecutar SAM.

## Requisitos previos

| Requisito | Notas |
| --------- | ----- |
| Cuenta AWS | Cuenta dedicada o sandbox con permiso para crear roles IAM, Lambda, API Gateway, S3, CloudFront, IoT, Secrets Manager |
| AWS CLI v2 | Credenciales configuradas: `aws sts get-caller-identity` |
| AWS SAM CLI | `sam --version` ≥ 1.x |
| Node.js 22.x | `nvm use` (ver [`.nvmrc`](../../../.nvmrc)) |
| npm 10+ | Solo para dependencias de compilación (no corre en AWS) |

Permisos IAM recomendados para quien despliega: ejecutar CloudFormation/SAM, crear
roles/políticas IAM y pasar roles a Lambda e IoT. SAM normalmente requiere
`CAPABILITY_IAM` y `CAPABILITY_NAMED_IAM`.

## 1. Clonar y verificar localmente

```bash
git clone <url-del-repositorio>
cd bootloader-ota-infrastructure

nvm use
npm ci
npm run typecheck
npm run lint
npm test
npm run validate
npm run build
```

Todos los comandos deben pasar antes de desplegar en su cuenta.

## 2. Primer despliegue (`sam deploy --guided`)

```bash
sam build
sam deploy --guided
```

Valores sugeridos durante el asistente:

| Pregunta | Valor recomendado |
| -------- | ----------------- |
| Stack name | `{ProjectName}-{Environment}` p. ej. `ota-firmware-service-prod` |
| AWS Region | Su región objetivo (p. ej. `us-east-1`) |
| Parámetro `ProjectName` | Default o prefijo de su org (minúsculas, guiones) |
| Parámetro `Environment` | `dev`, `staging` o `prod` |
| Parámetro `Owner` | Etiqueta de su equipo |
| Confirm changes before deploy | `y` (primera vez) |
| Allow SAM CLI IAM role creation | `y` |
| **Capabilities** | **`CAPABILITY_IAM CAPABILITY_NAMED_IAM`** (requerido para el rol IoT) |
| Save arguments to `samconfig.toml` | `y` |

Despliegues posteriores:

```bash
sam build && sam deploy
```

> **Nota:** El [`samconfig.toml`](../../../samconfig.toml) incluido es una
> **conveniencia del desarrollador**. Genere el suyo con `--guided` o edite los
> parámetros para su cuenta — no use IDs de cuenta ni nombres de stack del desarrollador.

## 3. Capturar los outputs del stack

```bash
STACK=<nombre-de-su-stack>
aws cloudformation describe-stacks --stack-name "$STACK" \
  --query 'Stacks[0].Outputs' --output table
```

Guarde estos outputs — los necesitan firmware, manufactura y dispositivos:

| Output | Lo usa |
| ------ | ------ |
| `ApiBaseUrl` | Referencia |
| `RepositoryUploadEndpoint` | Equipo firmware (publicar) |
| `RepositoryActivateEndpoint` | Equipo firmware (publicar) |
| `AuthSessionEndpoint` | Dispositivos / validación en manufactura |
| `ApiKeyId` | Equipo firmware — **obtener el valor secreto aparte** (abajo) |
| `RepositoryBucketName` | Operaciones / depuración |
| `DistributionDomainName` | Dispositivos (APT vía CloudFront) |
| `DistributionId` | Operaciones / invalidación CDN |
| `DeviceIoTPolicyName` | Manufactura (fleet provisioning) |
| `FleetProvisioningTemplateName` | Manufactura (fleet provisioning) |
| `SigningPublicKeyId` | Operaciones (cookies firmadas CloudFront) |

### Obtener el **valor** del API key (secreto)

El output `ApiKeyId` **no** es la clave en sí:

```bash
API_KEY_ID=<ApiKeyId del output del stack>
aws apigateway get-api-key --api-key "$API_KEY_ID" --include-value \
  --query 'value' --output text
```

Guarde el valor en su gestor de secretos y compártalo **solo** con el equipo de
release de firmware. Los dispositivos **nunca** reciben esta clave.

## 4. Prueba de humo post-despliegue

Use la colección [`postman/`](../../../postman/) contra su entorno, o siga la guía
técnica [`docs/testing.md`](../../testing.md) (en inglés).

Checklist mínimo:

- [ ] `POST /repository/upload` → 200 (con API key)
- [ ] PUT de archivos a URLs presignadas → 200
- [ ] `POST /repository/activate` → 200
- [ ] Crear certificado IoT de prueba + `POST /auth/session` → 200 con cookies
- [ ] Descarga CloudFront con cookies → 200
- [ ] Revocar certificado → `/auth/session` → 403

## 5. Entregar a los equipos internos

Tras una prueba de humo exitosa, entregue la configuración con
[`firmware-y-dispositivos.md`](firmware-y-dispositivos.md):

| Equipo | Qué recibe |
| ------ | ---------- |
| Release firmware | API key, URLs upload/activate, OpenAPI, layout APT |
| Manufactura | Nombre del template de fleet provisioning, policy IoT |
| Integración dispositivo | URL auth session, dominio CloudFront, agente de referencia |

## 6. Opcional — CI/CD con GitHub Actions

El repo incluye [`.github/workflows/deploy.yml`](../../../.github/workflows/deploy.yml)
(manual `workflow_dispatch`). Para habilitarlo en su organización:

1. Crear proveedor de identidad OIDC de GitHub en su cuenta AWS.
2. Crear rol IAM de deploy que confíe en su repositorio.
3. Configurar secret `AWS_DEPLOY_ROLE_ARN` y variable `AWS_REGION`.

Ver [ADR 0005](../../adr/0005-security-and-cicd.md) (en inglés) para el contexto.

## 7. Actualizar el stack

```bash
git pull
npm ci
npm test
sam build
sam deploy
```

CloudFormation hace actualización rolling. El custom resource de claves de firma
**reutiliza** la clave privada existente — las cookies ya emitidas siguen válidas.

## Solución de problemas

| Problema | Acción |
| -------- | ------ |
| Deploy pide `CAPABILITY_NAMED_IAM` | Agregar ambas capabilities IAM (ver §2) |
| `403` en `/repository/*` | Verificar header `x-api-key` y usage plan |
| Falló creación del template fleet | El nombre del template IoT debe ser ≤ 36 chars (ya resuelto en template) |
| CloudFront `403` en dispositivos | Ver troubleshooting en [`docs/testing.md`](../../testing.md) |

Contexto de arquitectura: [`docs/architecture.md`](../../architecture.md) y ADRs en
[`docs/adr/`](../../adr/) (en inglés).
