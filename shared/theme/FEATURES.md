# `@toolbox/theme`: features

- Design tokens per mode (light, dark, system) and per palette; Tailwind colours map to them.
- Prefs stored under `toolbox-theme`, shared by all apps in the desktop shell; a legacy per-app key is still read.
- `useTheme()`, `<ThemeSwitcher />`, `setPrefs()`.
- Vite plugin `toolboxTheme()`: boot script applies the saved prefs before first paint.
- A test checks every palette has a light and a dark block.
