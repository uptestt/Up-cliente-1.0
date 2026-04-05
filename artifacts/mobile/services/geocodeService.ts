export function extractCepFromAddress(address: string): string | null {
  const match = address.match(/\d{5}[-.\s]?\d{3}/);
  return match ? match[0].replace(/\D/g, '') : null;
}

export function extractCityFromAddress(address: string): string | null {
  const stateMatch = address.match(/,\s*([^,/]+)\/[A-Z]{2}/);
  if (stateMatch) return stateMatch[1].trim();
  return null;
}

/**
 * Limpa o endereço removendo campos que confundem o Nominatim
 * Ex: "Rua X, nº 9, Quadra 195, Setor Y, Cidade/GO, CEP 74000-000"
 *  → "Rua X, Setor Y, Cidade, GO"
 */
function cleanAddressForGeocode(address: string): string {
  return address
    .replace(/\bnº\s*\d+[A-Za-z]*/gi, '')          // remove "nº 9"
    .replace(/\bQuadra\s*\d+/gi, '')               // remove "Quadra 195"
    .replace(/\bQd\s*\d+/gi, '')                   // remove "Qd 195"
    .replace(/\bLote\s*\d+/gi, '')                 // remove "Lote 12"
    .replace(/\bCEP\s*[\d\-]+/gi, '')              // remove "CEP 74000-000"
    .replace(/\/([A-Z]{2})/g, ', $1')              // "Goiânia/GO" → "Goiânia, GO"
    .replace(/,\s*,/g, ',')                        // remove vírgulas duplas
    .replace(/,\s*$/g, '')                         // remove vírgula final
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p.length > 0)
    .join(', ');
}

async function nominatimFetch(url: string): Promise<{ lat: number; lng: number } | null> {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'UPCliente/1.0 (delivery app Brazil)' },
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (Array.isArray(data) && data[0]?.lat) {
      return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) };
    }
    return null;
  } catch {
    return null;
  }
}

export async function geocodeByCep(cep: string): Promise<{ lat: number; lng: number } | null> {
  const digits = cep.replace(/\D/g, '');
  if (digits.length !== 8) return null;
  return nominatimFetch(
    `https://nominatim.openstreetmap.org/search?country=BR&postalcode=${digits}&format=json&limit=1`
  );
}

export async function geocodeAddress(address: string): Promise<{ lat: number; lng: number } | null> {
  if (!address) return null;

  // 1. Tenta endereço limpo (rua + bairro + cidade) — mais confiável
  const cleaned = cleanAddressForGeocode(address);
  if (cleaned) {
    const encoded = encodeURIComponent(cleaned);
    const byClean = await nominatimFetch(
      `https://nominatim.openstreetmap.org/search?q=${encoded}&format=json&limit=1&countrycodes=br`
    );
    if (byClean) return byClean;
  }

  // 2. Tenta pelo CEP
  const cep = extractCepFromAddress(address);
  if (cep) {
    const byCep = await geocodeByCep(cep);
    if (byCep) return byCep;
  }

  // 3. Tenta somente a cidade como último recurso
  const city = extractCityFromAddress(address);
  if (city) {
    const encodedCity = encodeURIComponent(`${city}, Brazil`);
    const byCity = await nominatimFetch(
      `https://nominatim.openstreetmap.org/search?q=${encodedCity}&format=json&limit=1&countrycodes=br`
    );
    if (byCity) return byCity;
  }

  return null;
}
