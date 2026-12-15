"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type ThemePreference = "light" | "dark" | "system";

type ThemeContextValue = {
  theme: ThemePreference;
  resolvedTheme: "light" | "dark";
  setTheme: (theme: ThemePreference) => void;
};

const defaultStorageKey = "gandeo-theme";
const ThemeContext = createContext<ThemeContextValue | null>(null);

function isThemePreference(value: string | null): value is ThemePreference {
  return value === "light" || value === "dark" || value === "system";
}

function getSystemTheme() {
  if (typeof window === "undefined") {
    return "light";
  }

  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function applyTheme(theme: ThemePreference, systemTheme = getSystemTheme()) {
  const resolvedTheme = theme === "system" ? systemTheme : theme;
  document.documentElement.classList.toggle("dark", resolvedTheme === "dark");
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = resolvedTheme;
}

export function ThemeProvider({
  children,
  storageKey = defaultStorageKey,
}: {
  children: ReactNode;
  storageKey?: string;
}) {
  const [theme, setThemeState] = useState<ThemePreference>("system");
  const [resolvedTheme, setResolvedTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    const storedTheme = localStorage.getItem(storageKey);
    const initialTheme = isThemePreference(storedTheme) ? storedTheme : "system";
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

    const syncTheme = (nextTheme: ThemePreference) => {
      const nextResolvedTheme =
        nextTheme === "system"
          ? mediaQuery.matches
            ? "dark"
            : "light"
          : nextTheme;

      applyTheme(nextTheme, nextResolvedTheme);
      setThemeState(nextTheme);
      setResolvedTheme(nextResolvedTheme);
    };

    syncTheme(initialTheme);

    const handleSystemChange = () => {
      const currentTheme = isThemePreference(localStorage.getItem(storageKey))
        ? (localStorage.getItem(storageKey) as ThemePreference)
        : "system";

      syncTheme(currentTheme);
    };

    mediaQuery.addEventListener("change", handleSystemChange);

    return () => {
      mediaQuery.removeEventListener("change", handleSystemChange);
    };
  }, [storageKey]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      resolvedTheme,
      setTheme: (nextTheme) => {
        localStorage.setItem(storageKey, nextTheme);
        applyTheme(nextTheme);
        setThemeState(nextTheme);
        setResolvedTheme(nextTheme === "system" ? getSystemTheme() : nextTheme);
      },
    }),
    [resolvedTheme, storageKey, theme],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme() {
  const value = useContext(ThemeContext);

  if (!value) {
    throw new Error("useTheme must be used within ThemeProvider");
  }

  return value;
}
