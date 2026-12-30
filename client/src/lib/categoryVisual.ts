import {
  Baby, Banknote, BookOpen, Bus, Car, Clapperboard, CreditCard, Droplets, Dumbbell, Fuel, Gift,
  HeartPulse, House, Landmark, Laptop, Lightbulb, PawPrint, Plane, Receipt, Repeat, Scissors, Shirt,
  ShoppingBag, ShoppingCart, Smartphone, TrendingUp, Utensils, Wifi, type LucideIcon,
} from "lucide-react";
import { normalizeText } from "./filterCriteria";

type Category = { icon?: string | null; color?: string | null };

/** Ícones e cores que o app põe sozinho: não foram escolhidos pelo usuário. */
const DEFAULT_ICON = "📌";
const DEFAULT_COLORS = new Set(["#EF4444", "#10B981", "#3B82F6"]);

/** Primeira regra que casar com o nome da categoria (sem acentos, minúsculas). */
const RULES: [RegExp, LucideIcon, string][] = [
  [/internet|wi-?fi|banda larga/, Wifi, "#0F766E"],
  [/telefon|celular|assinatura|streaming/, Smartphone, "#7C3AED"],
  [/agua|saneamento/, Droplets, "#0369A1"],
  [/luz|energia|utilidade|\bgas\b/, Lightbulb, "#B45309"],
  [/combustivel|gasolina|posto/, Fuel, "#B91C1C"],
  [/onibus|metro|uber|taxi/, Bus, "#0E7490"],
  [/transporte|carro|veiculo|lava|estacionamento|ipva|limpeza/, Car, "#0284C7"],
  [/mercado|feira|supermercado/, ShoppingCart, "#C2410C"],
  [/aliment|restaurante|lanche|comida|padaria|refeic/, Utensils, "#C2410C"],
  [/saude|farmacia|medic|remedio|dent|plano/, HeartPulse, "#BE123C"],
  [/academia|esporte/, Dumbbell, "#4D7C0F"],
  [/educac|escola|curso|faculdade|livro/, BookOpen, "#4338CA"],
  [/entreten|lazer|cinema|jogo/, Clapperboard, "#A21CAF"],
  [/viage|passagem|hotel/, Plane, "#0369A1"],
  [/moradia|aluguel|casa|condominio|habitac/, House, "#6D28D9"],
  [/barb|cabel|salao|beleza/, Scissors, "#9D174D"],
  [/roupa|vestuario/, Shirt, "#9D174D"],
  [/\bpet\b|veterin|cachorro|gato/, PawPrint, "#92400E"],
  [/filh|crianc|bebe/, Baby, "#1D4ED8"],
  [/presente|doac/, Gift, "#BE185D"],
  [/salario|renda|mesada|semanada|pagamento/, Banknote, "#1D4ED8"],
  [/freela|servico|consultoria/, Laptop, "#047857"],
  [/invest|rendimento|dividend/, TrendingUp, "#047857"],
  [/banco|tarifa|juros|emprestimo|financiamento/, Landmark, "#475569"],
  [/imposto|taxa|conta|boleto/, Receipt, "#166534"],
  [/compra/, ShoppingBag, "#1D4ED8"],
  [/recorren|fixa/, Repeat, "#475569"],
  [/cartao/, CreditCard, "#1D4ED8"],
];

export type CategoryVisual = { Icon: LucideIcon | null; emoji: string | null; color: string };

/**
 * Ícone e cor do círculo da categoria: a cor escolhida em Categorias vale; as
 * cores padrão (todas iguais por tipo) dão lugar a uma por assunto. Sem ícone
 * conhecido, usa o emoji cadastrado; sem nenhum dos dois, `Icon` e `emoji` vêm nulos.
 */
export function categoryVisual(name: string, category?: Category | null): CategoryVisual {
  const text = normalizeText(name);
  const rule = RULES.find(([re]) => re.test(text));
  const own = category?.color && !DEFAULT_COLORS.has(category.color.toUpperCase()) ? category.color : null;
  const emoji = category?.icon && category.icon !== DEFAULT_ICON ? category.icon : null;
  return {
    Icon: rule?.[1] ?? null,
    emoji: rule ? null : emoji,
    color: own ?? rule?.[2] ?? "#64646C",
  };
}
