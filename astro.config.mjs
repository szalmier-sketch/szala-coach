import { defineConfig } from 'astro/config';
import tailwind from '@astrojs/tailwind';

export default defineConfig({
  site: 'https://szala.coach',
  integrations: [tailwind()],
  // prefixDefaultLocale keeps /pl/ and /en/ as the language roots.
  // redirectToDefaultLocale must be false so / can render the branded splash
  // instead of Astro's static 2s "Redirecting from /" page.
  i18n: { defaultLocale: 'pl', locales: ['pl', 'en'], routing: { prefixDefaultLocale: true, redirectToDefaultLocale: false } },
  output: 'static'
});
