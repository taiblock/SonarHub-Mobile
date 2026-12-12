// Load local TypeScript sources with deterministic platform adapters, without bundling the app.
const fs = require('fs')
const ts = require('typescript')

function load(path, modules, extras = {}) {
  const js = ts.transpileModule(fs.readFileSync(path, 'utf8'), { fileName: path, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText
  const mod = { exports: {} }
  const names = Object.keys(extras)
  require('node:vm').compileFunction(js, ['require', 'module', 'exports', ...names], { filename: path })(name => {
    if (!(name in modules)) throw new Error(`Unexpected import: ${name}`)
    return modules[name]
  }, mod, mod.exports, ...Object.values(extras))
  return mod.exports
}
const defaultModule = value => ({ __esModule: true, default: value })

const tick = () => new Promise(resolve => setImmediate(resolve))

function pending() {
  let resolve, reject
  const promise = new Promise((_resolve, _reject) => { resolve = _resolve; reject = _reject })
  return { promise, resolve, reject }
}

module.exports = { load, defaultModule, tick, pending }
