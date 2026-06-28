import { runMigrations } from './client'
import { seedDefaultServices } from './seed'

runMigrations()
seedDefaultServices()
console.log('[seed] done')
process.exit(0)
