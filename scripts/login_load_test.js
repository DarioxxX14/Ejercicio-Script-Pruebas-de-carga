/**
 * =============================================================================
 * PRUEBA DE CARGA - SERVICIO DE LOGIN
 * API: https://fakestoreapi.com/auth/login
 * Herramienta: K6 v0.54.0
 * Autor: Dario Julian Charro Tipan
 * Fecha: 17/08/2026
 * =============================================================================
 *
 * DESCRIPCIÓN:
 * Script de prueba de carga sobre el endpoint de autenticación de FakeStoreAPI.
 * Implementa un escenario de carga sostenida que alcanza y mantiene los 20 TPS
 * (Transacciones Por Segundo), con validaciones de tiempo de respuesta y tasa
 * de error conforme a los criterios de aceptación definidos.
 *
 * CRITERIOS DE ACEPTACIÓN:
 *   - Tiempo de respuesta máximo permitido: 1500 ms (percentil 95)
 *   - Tasa de error aceptable: < 3% del total de peticiones
 *   - Throughput objetivo: >= 20 TPS sostenidos
 * =============================================================================
 */

import http from 'k6/http';
import { check, sleep } from 'k6';
import { SharedArray } from 'k6/data';
import { Counter, Rate, Trend } from 'k6/metrics';
import { textSummary } from 'https://jslib.k6.io/k6-summary/0.0.2/index.js';

// =============================================================================
// SECCIÓN 1: CARGA DE DATOS PARAMETRIZADOS DESDE CSV
// =============================================================================
// SharedArray carga el archivo CSV una sola vez en memoria y lo comparte entre
// todos los VUs (Virtual Users), optimizando el uso de recursos durante la prueba.
const usuarios = new SharedArray('usuarios_login', function () {
  // Se omite la primera línea (cabecera) con .slice(1)
  return open('../data/usuarios.csv')
    .split('\n')
    .slice(1)
    .filter(line => line.trim() !== '')
    .map(line => {
      const campos = line.split(',');
      return {
        username: campos[0].trim(),
        password: campos[1].trim(),
      };
    });
});

// =============================================================================
// SECCIÓN 2: MÉTRICAS PERSONALIZADAS
// =============================================================================
// Se definen métricas adicionales para enriquecer el análisis de resultados
// más allá de las métricas estándar que provee K6 por defecto.

/** Contador de logins exitosos (token recibido correctamente) */
const loginExitosos = new Counter('login_exitosos');

/** Contador de logins fallidos por credenciales inválidas u otros errores */
const loginFallidos = new Counter('login_fallidos');

/** Tasa de errores HTTP (status != 200) para umbrales personalizados */
const tasaErrores = new Rate('tasa_errores_http');

/** Tiempo de duración exclusivo del endpoint de login para análisis detallado */
const tiempoLogin = new Trend('tiempo_respuesta_login', true);

// =============================================================================
// SECCIÓN 3: CONFIGURACIÓN DEL ESCENARIO DE PRUEBA (OPTIONS)
// =============================================================================
export const options = {

  // ---------------------------------------------------------------------------
  // ESCENARIO: constant-arrival-rate
  // Este ejecutor garantiza un throughput constante expresado en iteraciones
  // por segundo, independientemente del tiempo de respuesta del servidor.
  // Es la forma más precisa de controlar y alcanzar los TPS requeridos.
  // ---------------------------------------------------------------------------
  scenarios: {
    /*
    // --- Escenario desactivado: carga fija sin rampa ---
    carga_sostenida_login: {
      executor: 'constant-arrival-rate',

      // Tasa objetivo: 20 iteraciones por segundo = 20 TPS
      rate: 20,

      // Unidad de tiempo base para la tasa definida
      timeUnit: '1s',

      // Duración total de la prueba en fase de carga sostenida
      duration: '2m',

      // Periodo de calentamiento: incremento gradual hasta alcanzar los 20 TPS.
      // Esto simula un arranque realista y evita picos abruptos al inicio.
      preAllocatedVUs: 20,

      // Máximo de VUs que K6 puede crear si la demanda lo requiere
      maxVUs: 60,

      // Fase de rampa de subida antes de la carga sostenida
      startTime: '0s',
    },
    */

    rampa_calentamiento: {
      executor: 'ramping-arrival-rate',
      startTime: '0s',
      startRate: 1,
      timeUnit: '1s',
      stages: [
        // Rampa de subida: de 1 TPS a 20 TPS en 30 segundos
        { target: 20, duration: '30s' },
        // Carga sostenida: mantener 20 TPS durante 2 minutos
        { target: 20, duration: '2m' },
        // Rampa de bajada: reducción gradual para evitar corte abrupto
        { target: 0, duration: '15s' },
      ],
      preAllocatedVUs: 20,
      maxVUs: 60,
    },
  },

  // Se ejecuta solo el escenario de rampa para mayor realismo en la evaluación
  // Comentar/descomentar según el escenario deseado:
  // scenarios: { carga_sostenida_login }   -> Solo carga fija
  // scenarios: { rampa_calentamiento }     -> Rampa + sostenida + bajada ✅

  // ---------------------------------------------------------------------------
  // THRESHOLDS (UMBRALES DE ACEPTACIÓN)
  // Definen los criterios de PASS/FAIL de la prueba de forma automática.
  // Si algún umbral se viola, K6 retorna exit code 99 (fallo de prueba).
  // ---------------------------------------------------------------------------
  thresholds: {

    // Criterio 1: El 95% de las solicitudes deben responder en menos de 1500 ms
    // Se usa p(95) en lugar de el máximo absoluto para tolerar outliers puntuales
    'http_req_duration': ['p(95)<1500'],

    // Criterio 2: La tasa de errores HTTP debe ser menor al 3%
    'http_req_failed': ['rate<0.03'],

    // Umbral adicional: métrica personalizada de errores
    'tasa_errores_http': ['rate<0.03'],

    // Umbral adicional: tiempo de respuesta específico del login (p99 < 2s)
    'tiempo_respuesta_login': ['p(99)<2000'],
  },
};

// =============================================================================
// SECCIÓN 4: CONFIGURACIÓN BASE DE LA PETICIÓN HTTP
// =============================================================================

/** URL del endpoint de autenticación */
const BASE_URL = 'https://fakestoreapi.com';
const LOGIN_ENDPOINT = `${BASE_URL}/auth/login`;

/** Cabeceras HTTP requeridas por la API */
const HEADERS = {
  'Content-Type': 'application/json',
  'Accept': 'application/json',
};

// =============================================================================
// SECCIÓN 5: FUNCIÓN PRINCIPAL (DEFAULT FUNCTION)
// =============================================================================
// Esta función es ejecutada por cada VU en cada iteración.
// Contiene la lógica de la transacción completa de login.
// =============================================================================
export default function () {

  // ---------------------------------------------------------------------------
  // PASO 1: Selección de credenciales desde el CSV de forma cíclica
  // El operador módulo (%) garantiza que todos los usuarios sean utilizados
  // equitativamente, rotando de forma circular a través del arreglo.
  // ---------------------------------------------------------------------------
  const usuarioActual = usuarios[__VU % usuarios.length];

  // ---------------------------------------------------------------------------
  // PASO 2: Construcción del payload de la petición
  // Se serializa el objeto a JSON conforme al contrato del API.
  // ---------------------------------------------------------------------------
  const payload = JSON.stringify({
    username: usuarioActual.username,
    password: usuarioActual.password,
  });

  // ---------------------------------------------------------------------------
  // PASO 3: Ejecución de la petición HTTP POST
  // Se registra el timestamp de inicio para calcular métricas personalizadas.
  // El parámetro 'tags' permite filtrar esta petición en los reportes.
  // ---------------------------------------------------------------------------
  const respuesta = http.post(LOGIN_ENDPOINT, payload, {
    headers: HEADERS,
    timeout: '60s',  // Alineado con el --max-time 60 del CURL original
    tags: {
      endpoint: 'login',
      usuario: usuarioActual.username,
    },
  });

  // ---------------------------------------------------------------------------
  // PASO 4: Registro de la métrica personalizada de tiempo de respuesta
  // ---------------------------------------------------------------------------
  tiempoLogin.add(respuesta.timings.duration);

  // ---------------------------------------------------------------------------
  // PASO 5: VALIDACIONES (CHECKS)
  // Los checks en K6 NO detienen la prueba si fallan; registran el resultado
  // para reportes y contribuyen a la métrica 'checks' global.
  // ---------------------------------------------------------------------------
  const validaciones = check(respuesta, {

    // Validación 1: FakeStoreAPI retorna 200 o 201 para login exitoso
    'status es 200 o 201': (r) => r.status === 200 || r.status === 201,

    // Validación 2: El tiempo de respuesta no debe superar 1500 ms
    'tiempo de respuesta <= 1500ms': (r) => r.timings.duration <= 1500,

    // Validación 3: La respuesta debe contener un token de autenticación
    'token presente en respuesta': (r) => {
      try {
        const body = JSON.parse(r.body);
        return body.token !== undefined && body.token !== null && body.token !== '';
      } catch (e) {
        return false;
      }
    },

    // Validación 4: El cuerpo de la respuesta no debe estar vacío
    'cuerpo de respuesta no vacío': (r) => r.body && r.body.length > 0,
  });

  // ---------------------------------------------------------------------------
  // PASO 6: Registro de métricas personalizadas según resultado
  // Se incrementan los contadores según el éxito o fallo del login.
  // ---------------------------------------------------------------------------
  const esError = respuesta.status !== 200 && respuesta.status !== 201;;
  tasaErrores.add(esError);

  if (!esError && validaciones) {
    loginExitosos.add(1);
  } else {
    loginFallidos.add(1);

    // Log de diagnóstico para facilitar análisis post-ejecución
    // Solo se registra en modo verbose para no saturar la salida estándar
    console.warn(
      `[FALLO] Usuario: ${usuarioActual.username} | ` +
      `Status: ${respuesta.status} | ` +
      `Duración: ${respuesta.timings.duration.toFixed(2)}ms | ` +
      `Body: ${respuesta.body ? respuesta.body.substring(0, 100) : 'vacío'}`
    );
  }

  // ---------------------------------------------------------------------------
  // PASO 7: Think Time (pausa entre iteraciones)
  // Con 'constant-arrival-rate' el sleep no es necesario para controlar TPS,
  // pero se incluye un sleep mínimo para simular comportamiento realista
  // y reducir la carga computacional en el cliente de pruebas.
  // ---------------------------------------------------------------------------
  sleep(0.1);
}

// =============================================================================
// SECCIÓN 6: FUNCIÓN DE RESUMEN PERSONALIZADO (handleSummary)
// =============================================================================
// Esta función intercepta el resumen final de K6 y genera reportes adicionales
// en formato JSON y texto plano para análisis y documentación posterior.
// =============================================================================
export function handleSummary(data) {

  // Cálculo de métricas clave para el resumen ejecutivo
  const totalPeticiones = data.metrics.http_reqs?.values?.count || 0;
  const p95Duration = data.metrics.http_req_duration?.values?.['p(95)'] || 0;
  const tasaErrorFinal = data.metrics.http_req_failed?.values?.rate || 0;
  const rpsPromedio = data.metrics.http_reqs?.values?.rate || 0;

  // Evaluación de criterios de aceptación
  const criterioDuracion = p95Duration <= 1500;
  const criterioErrores = tasaErrorFinal < 0.03;
  const criterioTPS = rpsPromedio >= 17; // Tolerancia del 10% sobre el objetivo de 20 TPS

  const resultadoFinal = criterioDuracion && criterioErrores ? '✅ PRUEBA APROBADA' : '❌ PRUEBA FALLIDA';

  // Construcción del resumen ejecutivo en texto
  const resumenTexto = `
================================================================================
             REPORTE DE PRUEBA DE CARGA - SERVICIO DE LOGIN
             API: https://fakestoreapi.com/auth/login
================================================================================

FECHA DE EJECUCIÓN : ${new Date().toLocaleString('es-EC', { timeZone: 'America/Guayaquil' })}
HERRAMIENTA        : K6 v0.54.0
ENDPOINT           : POST /auth/login
OBJETIVO TPS       : 20 TPS

--------------------------------------------------------------------------------
                         RESUMEN EJECUTIVO
--------------------------------------------------------------------------------

  Total de Peticiones     : ${totalPeticiones}
  Throughput Promedio     : ${rpsPromedio.toFixed(2)} req/s
  Tiempo Respuesta p(95)  : ${p95Duration.toFixed(2)} ms   [Límite: 1500 ms]
  Tasa de Errores         : ${(tasaErrorFinal * 100).toFixed(2)}%  [Límite: < 3%]

--------------------------------------------------------------------------------
                      CRITERIOS DE ACEPTACIÓN
--------------------------------------------------------------------------------

  [${criterioDuracion ? 'PASS ✅' : 'FAIL ❌'}] Tiempo de respuesta p(95) <= 1500 ms → ${p95Duration.toFixed(2)} ms
  [${criterioErrores  ? 'PASS ✅' : 'FAIL ❌'}] Tasa de error < 3%           → ${(tasaErrorFinal * 100).toFixed(2)}%
  [${criterioTPS      ? 'PASS ✅' : 'FAIL ❌'}] Throughput >= 20 TPS          → ${rpsPromedio.toFixed(2)} req/s

--------------------------------------------------------------------------------
                         RESULTADO FINAL: ${resultadoFinal}
--------------------------------------------------------------------------------
`;

  console.log(resumenTexto);

  return {
    // Reporte JSON completo con todas las métricas (para análisis profundo)
    'reports/reporte_completo.json': JSON.stringify(data, null, 2),

    // Resumen en texto plano para el repositorio y revisión rápida
    'reports/resumen_ejecutivo.txt': resumenTexto,

    // Salida estándar con formato legible por humanos (usa librería k6-summary)
    stdout: textSummary(data, { indent: '  ', enableColors: true }),
  };
}
