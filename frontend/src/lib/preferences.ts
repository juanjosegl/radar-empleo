import { useEffect, useState } from 'react';

export type ThemeChoice = 'system' | 'light' | 'dark';

// index.html aplica el tema guardado antes de pintar; este hook lo mantiene sincronizado después.
export function useTheme() {
  const [theme, setTheme] = useState<ThemeChoice>(() => (localStorage.getItem('theme') as ThemeChoice | null) ?? 'system');
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'system') {
      delete root.dataset.theme;
      localStorage.removeItem('theme');
    } else {
      root.dataset.theme = theme;
      localStorage.setItem('theme', theme);
    }
  }, [theme]);
  return [theme, setTheme] as const;
}
