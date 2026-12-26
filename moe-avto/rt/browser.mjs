// Playwright is not a project dependency: npm i -D playwright, or set PLAYWRIGHT to an installed copy.
import {createRequire} from 'node:module'
const from=process.env.PLAYWRIGHT?createRequire(process.env.PLAYWRIGHT+'/x.js'):createRequire(import.meta.url)
export const url=process.env.URL||'http://127.0.0.1:3000/'
export const launch=(args=['--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist'])=>from('playwright').chromium.launch({args})
