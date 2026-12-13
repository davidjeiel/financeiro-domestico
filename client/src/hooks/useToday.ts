import { useEffect, useState } from "react";

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/**
 * Data de hoje, atualizada quando o dia vira com a tela aberta (ao voltar para
 * a aba ou, no máximo, um minuto depois), para o "período atual" acompanhar.
 */
export function useToday(): Date {
  const [today, setToday] = useState(() => new Date());
  useEffect(() => {
    const refresh = () =>
      setToday(prev => {
        const now = new Date();
        return dayKey(now) === dayKey(prev) ? prev : now;
      });
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return today;
}
