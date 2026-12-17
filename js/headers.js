// Cabeceras HTTP personalizadas mediante declarativeNetRequest.
// fetch() no permite fijar User-Agent, Referer, Origin ni Cookie, así que se
// reescriben con reglas de sesión limitadas a peticiones hechas por esta extensión.

const RESOURCE_TYPES = ['xmlhttprequest', 'media', 'other'];

// Chrome usa IDs de regla positivos de 32 bits. Reservamos dos por pestaña.
function ruleIds(tabId) {
  const first = 2 * (tabId % 1_000_000_000) + 1;
  return [first, first + 1];
}

function toHeaderOps(headers) {
  return Object.entries(headers || {})
    .filter(([k, v]) => k && v != null && String(v) !== '')
    .map(([header, value]) => ({ header, operation: 'set', value: String(value) }));
}

/**
 * Aplica las cabeceras del stream y de la licencia para el canal actual.
 * @param {Record<string,string>} streamHeaders
 * @param {string} licenseUrl
 * @param {Record<string,string>} licenseHeaders
 */
export async function applyHeaderRules(streamHeaders, licenseUrl, licenseHeaders) {
  if (!chrome?.declarativeNetRequest) return;
  const addRules = [];
  const { id } = await chrome.tabs.getCurrent();
  const ids = ruleIds(id);
  const condition = { tabIds: [id], initiatorDomains: [chrome.runtime.id], resourceTypes: RESOURCE_TYPES };

  const streamOps = toHeaderOps(withOrigin(streamHeaders));
  if (streamOps.length) {
    addRules.push({
      id: ids[0],
      priority: 1,
      action: { type: 'modifyHeaders', requestHeaders: streamOps },
      condition
    });
  }

  const licenseOps = toHeaderOps(licenseHeaders);
  if (licenseUrl && licenseOps.length) {
    addRules.push({
      id: ids[1],
      priority: 2,
      action: { type: 'modifyHeaders', requestHeaders: licenseOps },
      condition: {
        ...condition,
        // '|' ancla al inicio; '*' y '^' son comodines en urlFilter.
        urlFilter: '|' + licenseUrl.replace(/[|]/g, '*')
      }
    });
  }

  await chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds: ids,
    addRules
  });
}

/** Si hay Referer y no hay Origin, usa el origen del Referer (muchos CDNs lo comprueban). */
function withOrigin(headers) {
  const h = { ...(headers || {}) };
  if (h.Referer && !h.Origin) {
    try { h.Origin = new URL(h.Referer).origin; } catch (_) { /* referer inválido */ }
  }
  return h;
}

export async function clearHeaderRules(tabId) {
  if (!chrome?.declarativeNetRequest) return;
  await chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds: ruleIds(tabId ?? (await chrome.tabs.getCurrent()).id)
  });
}
