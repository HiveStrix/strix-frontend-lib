// Cómo se lee el cuerpo de una respuesta que salió bien.
//
// POR QUÉ EXISTE: cada módulo tiene su `api.js` y todos hacían
// `try { return await res.json() } catch { return null }`. Cuando un 2xx no
// trae JSON (la página de login del proxy, la de mantenimiento, el fallback de
// una SPA que responde index.html con 200), eso devolvía `null` y la pantalla
// dibujaba su estado vacío como si fuera cierto: «Todavía no hay períodos»,
// cuando en realidad no se sabe nada. Un vacío falso es peor que un error.
//
// La regla:
//   - 204, o un cuerpo vacío, es «no hay cuerpo»: `null`.
//   - Un cuerpo que es JSON se devuelve parseado.
//   - Cualquier otra cosa (HTML, texto, JSON roto) lanza `UnexpectedResponseError`.
//     El `api.js` del módulo lo convierte en su propio `ApiError`, así la
//     pantalla muestra el estado de error con «Reintentar».

export const UNEXPECTED_RESPONSE_MESSAGE =
  'El servidor respondió algo que no se esperaba. Probá de nuevo en un rato; si sigue, recargá la página.';

/** Un 2xx cuyo cuerpo no es JSON. Lleva el `status` como `ApiError`. */
export class UnexpectedResponseError extends Error {
  constructor(status, contentType = '') {
    super(UNEXPECTED_RESPONSE_MESSAGE);
    this.name = 'UnexpectedResponseError';
    this.status = status;
    this.contentType = contentType;
  }
}

/**
 * El cuerpo JSON de una respuesta `ok`, o `null` si no trae cuerpo.
 * Lanza `UnexpectedResponseError` si el cuerpo no es JSON.
 *
 *   if (!res.ok) throw new ApiError(await errorMessage(res), res.status);
 *   try { return await readJson(res); }
 *   catch (e) { throw new ApiError(e.message, res.status); }
 */
export async function readJson(res) {
  if (res.status === 204 || res.status === 205) return null;
  const contentType = res.headers?.get?.('content-type') ?? '';
  const text = await res.text();
  if (text.trim() === '') return null;
  // HTML nunca es la respuesta de una API, aunque por casualidad parsee.
  if (/html/i.test(contentType)) throw new UnexpectedResponseError(res.status, contentType);
  try {
    return JSON.parse(text);
  } catch {
    throw new UnexpectedResponseError(res.status, contentType);
  }
}
