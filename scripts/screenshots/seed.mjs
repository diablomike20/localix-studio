import { promises as fs } from 'node:fs'
import { api, prepare, verifyDemoRuntime, fixtureFile, installEveryMiniApp } from './runtime.mjs'

// Seeds the isolated capture API: the fixture project and every verified mini app, no conversation
// (chat runs on localixd, which a capture does not start) and no credentials or model calls.
await verifyDemoRuntime()
const root = await prepare()
await installEveryMiniApp()
const projects = await api('/projects')
const projectList = Array.isArray(projects) ? projects : projects.projects
const project =
  projectList.find((item) => item.workingDir === root) ??
  (await api('/projects', { name: 'Release Studio', workingDir: root }))
await fs.writeFile(fixtureFile, `${JSON.stringify({ root, projectId: project.id }, null, 2)}\n`)
console.log('Demo seeded without credentials or model calls.')
