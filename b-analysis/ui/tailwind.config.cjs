module.exports = {
  presets: [require('./tailwind-preset.cjs')],
  content: [`${__dirname}/src/**/*.{ts,tsx,html}`],
}
