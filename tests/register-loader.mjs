import { registerHooks, createRequire } from 'node:module';
import { existsSync, statSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = new URL('../', import.meta.url);
const require = createRequire(import.meta.url);
const serverOnlyStub = 'data:text/javascript,export {}';
function resolveProjectFile(url, context, nextResolve) {
  const path = fileURLToPath(url);
  for (const suffix of ['', '.ts', '.tsx', '.mjs', '.js', '/index.ts']) {
    if (existsSync(path + suffix) && statSync(path + suffix).isFile()) {
      return nextResolve(pathToFileURL(path + suffix).href, context);
    }
  }
  return nextResolve(url.href, context);
}
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'server-only') return { url: serverOnlyStub, shortCircuit: true };
    if (specifier.startsWith('@/')) return resolveProjectFile(new URL(specifier.slice(2), root), context, nextResolve);
    try { return nextResolve(specifier, context); }
    catch (error) {
      if (specifier.startsWith('next/')) return nextResolve(pathToFileURL(require.resolve(specifier)).href, context);
      if (specifier.startsWith('.') && context.parentURL?.startsWith(root.href)
        && !context.parentURL.includes('/node_modules/')) {
        return resolveProjectFile(new URL(specifier, context.parentURL), context, nextResolve);
      }
      throw error;
    }
  },
});
