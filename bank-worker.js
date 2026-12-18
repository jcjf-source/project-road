import {bake} from './instruments.js'

const bank=bake()
const buffers=Object.values(bank).flatMap(sound=>sound.channels.map(c=>c.buffer))
self.postMessage(bank,buffers)
self.close()
