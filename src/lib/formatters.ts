// 📦 src/lib/formatters.ts

export const formatCpfCnpj = (value?: string) => {
  if (!value) return "";
  const numbers = value.replace(/\D/g, "");

  if (numbers.length <= 11) {
    // CPF → 000.000.000-00
    return numbers.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
  } else {
    // CNPJ → 00.000.000/0000-00
    return numbers.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
  }
};

export const formatPhone = (value?: string) => {
  if (!value) return "";
  const numbers = value.replace(/\D/g, "");
  if (numbers.length === 11)
    return numbers.replace(/(\d{2})(\d{5})(\d{4})/, "($1) $2-$3");
  if (numbers.length === 10)
    return numbers.replace(/(\d{2})(\d{4})(\d{4})/, "($1) $2-$3");
  return value;
};

export const formatCep = (value?: string) => {
  if (!value) return "";
  const numbers = value.replace(/\D/g, "");
  if (numbers.length === 8)
    return numbers.replace(/(\d{5})(\d{3})/, "$1-$2");
  return value;
};

export function formatCurrencyBRL(value: number | undefined) {
	if (value === undefined || value === null) return "";
	
	return new Intl.NumberFormat("pt-BR", {
		style: "currency",
		currency: "BRL",
	}).format(value);
}