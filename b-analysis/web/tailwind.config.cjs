const { realpathSync } = require('node:fs')
const { join } = require('node:path')

const ui = realpathSync(join(__dirname, 'node_modules/@toolbox/b-analysis-ui'))

module.exports = {
  presets: [require('@toolbox/b-analysis-ui/tailwind-preset')],
  content: [
    join(__dirname, 'index.html'),
    join(__dirname, 'src/**/*.{ts,tsx}'),
    join(ui, 'src/**/*.tsx'),
  ],
}
