export interface CepData {
  cep: string;
  street: string;
  neighborhood: string;
  city: string;
  state: string;
  found: boolean;
}

export async function fetchAddressByCep(cep: string): Promise<CepData> {
  const cleaned = cep.replace(/\D/g, '');
  if (cleaned.length !== 8) return { cep: cleaned, street: '', neighborhood: '', city: '', state: '', found: false };

  try {
    const res = await fetch(`https://viacep.com.br/ws/${cleaned}/json/`);
    const data = await res.json();
    if (data.erro) return { cep: cleaned, street: '', neighborhood: '', city: '', state: '', found: false };
    return {
      cep: data.cep || cleaned,
      street: data.logradouro || '',
      neighborhood: data.bairro || '',
      city: data.localidade || '',
      state: data.uf || '',
      found: true,
    };
  } catch {
    return { cep: cleaned, street: '', neighborhood: '', city: '', state: '', found: false };
  }
}

export function formatCep(value: string) {
  const cleaned = value.replace(/\D/g, '').slice(0, 8);
  if (cleaned.length > 5) return cleaned.slice(0, 5) + '-' + cleaned.slice(5);
  return cleaned;
}

export function formatPhone(value: string) {
  const cleaned = value.replace(/\D/g, '').slice(0, 11);
  if (cleaned.length <= 2) return cleaned;
  if (cleaned.length <= 7) return `(${cleaned.slice(0, 2)}) ${cleaned.slice(2)}`;
  return `(${cleaned.slice(0, 2)}) ${cleaned.slice(2, 7)}-${cleaned.slice(7)}`;
}
