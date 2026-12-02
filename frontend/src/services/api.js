const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_URL || 'http://localhost:5000/api/v1'
)
  .trim()
  .replace(/\/$/, '');

const API_TIMEOUT_MS = Number(process.env.EXPO_PUBLIC_API_TIMEOUT || 4500);

const OUTAGE_CODES = new Set([
  'SERVER_UNAVAILABLE',
  'SIMULATED_OUTAGE',
  'DATABASE_UNAVAILABLE',
]);

export function getApiBaseUrl() {
  return API_BASE_URL;
}

export function isOutageError(err) {
  if (!err) return false;
  if (err.isOutage) return true;
  if (OUTAGE_CODES.has(err.code)) return true;
  if (err.status === 502 || err.status === 503 || err.status === 504) return true;
  return false;
}

export async function apiRequest(endpoint, { method = 'GET', body, token, idempotencyKey } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

  const headers = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey;
  }

  try {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    clearTimeout(timer);

    const isJson = (response.headers.get('content-type') || '').includes('application/json');
    const data = isJson ? await response.json() : null;

    if (!response.ok) {
      const outage =
        response.status === 502 ||
        response.status === 503 ||
        response.status === 504 ||
        OUTAGE_CODES.has(data?.code);

      const err = new Error(data?.error || `Erro na API (${response.status})`);
      err.status = response.status;
      err.isOutage = outage;
      err.code = outage ? 'SERVER_UNAVAILABLE' : data?.code || 'API_ERROR';
      throw err;
    }

    return data;
  } catch (error) {
    clearTimeout(timer);
    if (error.name === 'AbortError' || error instanceof TypeError || !error.status) {
      const netErr = new Error('Não foi possível conectar ao servidor Python/Banco de Dados.');
      netErr.code = 'SERVER_UNAVAILABLE';
      netErr.isOutage = true;
      throw netErr;
    }
    throw error;
  }
}

export async function checkPythonHealth() {
  const started = Date.now();
  try {
    const res = await apiRequest('/health');
    return {
      healthy: res?.status === 'ok',
      latencyMs: Date.now() - started,
      database: res?.database || 'mysql/sqlite',
      mode: 'PYTHON_API',
    };
  } catch {
    return {
      healthy: false,
      latencyMs: null,
      database: 'offline-cache',
      mode: 'OFFLINE_CONTINGENCY',
    };
  }
}
