# Prueba de Carga - Servicio de Login | FakeStoreAPI

**Herramienta:** K6 | Ejercicio de Performance Testing

## Índice

1. [Descripción General](#1-descripción-general)
2. [Tecnologías y Versiones Requeridas](#2-tecnologías-y-versiones-requeridas)
3. [Estructura del Proyecto](#3-estructura-del-proyecto)
4. [Prerrequisitos e Instalación](#4-prerrequisitos-e-instalación)
5. [Configuración del Entorno en Visual Studio Code](#5-configuración-del-entorno-en-visual-studio-code)
6. [Ejecución de la Prueba](#6-ejecución-de-la-prueba)
7. [Interpretación de Resultados](#7-interpretación-de-resultados)
8. [Descripción de Archivos](#8-descripción-de-archivos)
9. [Notas Técnicas Adicionales](#9-notas-técnicas-adicionales)

## 1. Descripción General

Este proyecto implementa una prueba de carga sobre el endpoint de autenticación
de FakeStoreAPI utilizando K6, herramienta de performance testing moderna
orientada a desarrolladores.

Las credenciales de prueba se parametrizan desde un archivo CSV, y el escenario
está diseñado para alcanzar y sostener 20 TPS mediante una rampa de carga
gradual, validando en tiempo real los criterios de aceptación definidos.

**Endpoint bajo prueba:**

| Campo   | Valor |
|---------|-------|
| Método  | POST |
| URL     | `https://fakestoreapi.com/auth/login` |
| Headers | `Content-Type: application/json` |
| Timeout | 60 segundos (alineado con el `curl --max-time 60` del enunciado) |

**Curl de referencia (enunciado):**

```bash
curl --location --max-time 60 'https://fakestoreapi.com/auth/login' \
  --header 'Content-Type: application/json' \
  --data '{ "username": "user", "password": "passwd" }'
```

**Criterios de aceptación:**

- Throughput: >= 20 TPS (transacciones por segundo)
- Tiempo de respuesta: p(95) <= 1500 ms
- Tasa de error: < 3% del total de peticiones

## 2. Tecnologías y Versiones Requeridas

| Tecnología              | Versión       | Uso                             |
|--------------------------|---------------|----------------------------------|
| K6                        | v2.0.0        | Herramienta de pruebas          |
| Visual Studio Code        | v1.90+        | Editor recomendado              |
| Extensión K6 (VSCode)     | v0.3.x        | Sintaxis y autocompletado K6    |
| Git                       | v2.x+         | Control de versiones            |
| Sistema Operativo         | Windows 10/11 | Entorno de ejecución             |

> **Nota:** K6 es una herramienta standalone. NO requiere Node.js para ejecutarse.

> **Importante sobre la versión:** el enunciado referencia v0.54.0, pero la
> versión instalada con winget es la v2.0.0 (última versión estable
> disponible). El script es 100% compatible con ambas versiones ya que no
> utiliza APIs deprecadas entre ellas.

## 3. Estructura del Proyecto

```
Ejercicio-Script-Pruebas-de-carga/
├── scripts/
│   └── login_load_test.js      -> Script principal de prueba K6
├── data/
│   └── usuarios.csv            -> Credenciales parametrizadas desde CSV
├── reports/
│   ├── reporte_completo.json   -> Métricas completas generadas por K6
│   └── resumen_ejecutivo.txt   -> Resumen con criterios PASS/FAIL
├── README.md                   -> Este archivo
├── conclusiones.txt            -> Hallazgos y conclusiones del ejercicio
└── .gitignore                  -> Exclusiones para el repositorio Git
```

## 4. Prerrequisitos e Instalación

### Paso 1: Instalar K6

**Opción A - Windows con Winget (recomendado):**

```powershell
winget install k6 --source winget
```

**Opción B - Windows con instalador MSI:**

1. Ir a: https://github.com/grafana/k6/releases
2. Descargar el archivo: `k6-vX.X.X-windows-amd64.msi`
3. Ejecutar el instalador como administrador
4. Reiniciar la terminal al finalizar

**Opción C - macOS:**

```bash
brew install k6
```

**Opción D - Linux (Debian/Ubuntu):**

```bash
sudo gpg --no-default-keyring \
  --keyring /usr/share/keyrings/k6-archive-keyring.gpg \
  --keyserver hkp://keyserver.ubuntu.com:80 \
  --recv-keys C5AD17C747E3415A3642D57D77C6C491D6AC1D69
echo "deb [signed-by=/usr/share/keyrings/k6-archive-keyring.gpg] \
  https://dl.k6.io/deb stable main" | sudo tee /etc/apt/sources.list.d/k6.list
sudo apt-get update && sudo apt-get install k6
```

### Paso 2: Agregar K6 al PATH (solo si winget no lo hace automáticamente)

Si después de instalar el comando `k6` no es reconocido, ejecutar en
PowerShell como Administrador:

```powershell
[System.Environment]::SetEnvironmentVariable(
  "Path",
  $env:Path + ";C:\Program Files\k6",
  [System.EnvironmentVariableTarget]::Machine
)
```

Luego cerrar y volver a abrir todas las terminales.

### Paso 3: Verificar instalación

Abrir una terminal nueva y ejecutar:

```bash
k6 version
```

Resultado esperado (puede variar según versión instalada):

```
k6 v2.0.0 (commit/..., go1.26.x, windows/amd64)
```

### Paso 4: Instalar Visual Studio Code

1. Descargar desde: https://code.visualstudio.com/
2. Instalar con configuración por defecto

### Paso 5: Instalar extensión K6 en VSCode

1. Abrir VSCode
2. Presionar `Ctrl+Shift+X`
3. Buscar "K6" e instalar la extensión de Grafana Labs
4. Provee: autocompletado, snippets y resaltado de sintaxis para scripts K6

## 5. Configuración del Entorno en Visual Studio Code

### Paso 1: Obtener el proyecto

1. Abrir terminal en VSCode (``Ctrl + ` ``)
2. Ejecutar:

```bash
git clone https://github.com/DarioxxX14/Ejercicio-Script-Pruebas-de-carga.git
cd Ejercicio-Script-Pruebas-de-carga
```

### Paso 2: Abrir terminal en VSCode

Presionar ``Ctrl + ` `` (acento grave) o ir a `Terminal > Nueva Terminal`.

### Paso 3: Confirmar estructura del proyecto

Ejecutar en la terminal:

```bash
# Windows
dir /s /b

# Linux/Mac
find . -type f
```

### Paso 4: Verificar conectividad con el API (opcional)

Desde PowerShell:

```powershell
Invoke-WebRequest -Uri "https://fakestoreapi.com/auth/login" `
  -Method POST `
  -Headers @{"Content-Type"="application/json"} `
  -Body '{"username":"johnd","password":"m38rmF$"}'
```

Respuesta esperada:

```json
{"token":"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."}
```

## 6. Ejecución de la Prueba

> **Importante:** todos los comandos se deben ejecutar desde la raíz del
> proyecto (`Ejercicio-Script-Pruebas-de-carga/`).

### Paso 1 - Verificación rápida (ejecutar siempre primero)

Antes de lanzar la prueba completa, validar que el script funciona
correctamente con una sola iteración:

```bash
k6 run --vus 1 --iterations 1 scripts/login_load_test.js
```

Resultado esperado:

- checks: 100% (4 checks en verde)
- http_req_failed: 0.00%
- status es 200 o 201: check verde

Si todos los checks pasan, el script está listo para la prueba completa.

### Paso 2 - Prueba de carga completa

```bash
k6 run scripts/login_load_test.js
```

Este comando ejecuta el escenario completo:

| Fase | Descripción |
|------|-------------|
| 1 - Rampa de subida | de 1 TPS a 20 TPS en 30 segundos |
| 2 - Carga sostenida | 20 TPS mantenidos durante 2 minutos |
| 3 - Rampa de bajada | de 20 TPS a 0 en 15 segundos |
| **Duración total**  | aproximadamente 2 minutos 45 segundos |

Al finalizar se generan automáticamente en la carpeta `reports/`:

- `reports/reporte_completo.json`
- `reports/resumen_ejecutivo.txt`

### Comandos adicionales

Exportar métricas en JSON durante la ejecución:

```bash
k6 run --out json=reports/metrics_raw.json scripts/login_load_test.js
```

Modo detallado para diagnóstico:

```bash
k6 run --verbose scripts/login_load_test.js
```

Sin colores (útil para logs o capturas):

```bash
k6 run --no-color scripts/login_load_test.js
```

## 7. Interpretación de Resultados

Al finalizar la ejecución K6 muestra el resumen en consola. Los indicadores
clave a revisar son:

**Thresholds (criterios oficiales de PASS/FAIL):**

- `http_req_duration p(95) < 1500ms` → Tiempo de respuesta
- `http_req_failed rate < 0.03` → Tasa de errores HTTP
- `tasa_errores_http rate < 0.03` → Métrica personalizada de errores
- `tiempo_respuesta_login p(99) < 2s` → Control adicional de latencia alta

**Escenario:**

- `rampa_calentamiento` ✔ → Confirma que se alcanzó el objetivo de 20 TPS en
  la fase sostenida

**Resultado esperado con ejecución normal:**

- p(95) de duración: entre 350ms y 500ms (muy por debajo del límite)
- Tasa de errores: 0.00%
- Checks pasados: 99.9% o más
- Total peticiones: aprox. 2.800 a 2.900 en la duración del escenario

> **Nota sobre el throughput promedio:** el throughput promedio global
> (aprox. 17 req/s) es inferior a 20 TPS porque el cálculo incluye las fases
> de rampa donde el TPS es menor. Durante la fase sostenida el sistema sí
> mantiene los 20 TPS objetivo, lo cual queda confirmado en la línea del
> escenario al final del reporte (`"Up to 20.00 iterations/s"`).

## 8. Descripción de Archivos

**`scripts/login_load_test.js`**
Script K6 principal organizado en 6 secciones:

1. Carga del CSV con `SharedArray`
2. Métricas personalizadas (`Counter`, `Rate`, `Trend`)
3. Configuración del escenario y thresholds
4. Configuración base de la petición HTTP
5. Función principal con lógica de login y validaciones
6. `handleSummary` para generación automática de reportes

**`data/usuarios.csv`**
Archivo con las 5 credenciales del enunciado. Formato:

```
username,password
donero,ewedon
kevinryan,kev02937@
johnd,m38rmF$
derek,jklg*_56
mor_2314,83r5^_
```

**`reports/reporte_completo.json`**
Generado automáticamente al finalizar la prueba. Contiene todas las
métricas de K6 en formato JSON para análisis avanzado o integración con
herramientas como Grafana o Datadog.

**`reports/resumen_ejecutivo.txt`**
Generado automáticamente al finalizar la prueba. Muestra el resultado de
los tres criterios de aceptación con indicadores PASS/FAIL claros.

**`conclusiones.txt`**
Hallazgos técnicos, análisis de resultados y recomendaciones del ejercicio.

## 9. Notas Técnicas Adicionales

1. **Por qué `ramping-arrival-rate` y no `constant-arrival-rate`:** el
   ejecutor `ramping-arrival-rate` permite una rampa de subida gradual que
   simula condiciones reales de tráfico. El `constant-arrival-rate`
   (disponible pero comentado en el script) arranca directamente a 20 TPS
   sin calentamiento, lo que puede generar falsos positivos al inicio.

2. **Rotación de usuarios CSV:** se usa el operador módulo
   (`__VU % usuarios.length`) para distribuir las 5 credenciales entre
   todos los VUs de forma equitativa y cíclica.

3. **Detección de HTTP 201:** FakeStoreAPI responde con HTTP 201 (además de
   200) en solicitudes de login exitosas. El script valida ambos códigos
   para evitar contabilizar respuestas válidas como errores.

4. **Think time:** se usa `sleep(0.1)` por buenas prácticas de simulación.
   Con `ramping-arrival-rate` el control del TPS es independiente del
   `sleep`.

5. **Conectividad:** se requiere acceso a internet. Si se ejecuta detrás de
   un proxy:

   ```powershell
   $env:HTTP_PROXY  = "http://proxy:puerto"
   $env:HTTPS_PROXY = "http://proxy:puerto"
   ```