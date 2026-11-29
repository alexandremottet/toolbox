import type { Plugin } from 'vite';
import { bootScript, type BootOptions } from './boot.ts';

/** Injects the theme boot script at the top of <head>. */
export function toolboxTheme(opts: BootOptions = {}): Plugin {
  return {
    name: 'toolbox-theme',
    transformIndexHtml() {
      return [{ tag: 'script', children: bootScript(opts), injectTo: 'head-prepend' }];
    },
  };
}
