import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRoutesFromChildren, type RouteObject } from 'react-router-dom'
import type { ReactElement } from 'react'
import { describe, expect, it } from 'vitest'
import { AppRoutes } from './App'

const testDir = path.dirname(fileURLToPath(import.meta.url))

function routePaths(routes: RouteObject[]): string[] {
  return routes.flatMap((route) => [
    ...(route.path ? [route.path] : []),
    ...routePaths(route.children ?? []),
  ])
}

describe('SPA route manifest', () => {
  // Laravel answers 404 for any catch-all path not in this list, so a page
  // added to App.tsx without it would ship as "not found" to crawlers.
  it('lists exactly the routes App.tsx renders', () => {
    const manifest = JSON.parse(
      fs.readFileSync(path.resolve(testDir, '../../backend/resources/spa-routes.json'), 'utf8')
    ) as string[]

    const routes = AppRoutes() as ReactElement<{ children: React.ReactNode }>
    const rendered = routePaths(createRoutesFromChildren(routes.props.children)).filter(
      (routePath) => routePath !== '*'
    )

    expect([...manifest].sort()).toEqual([...rendered].sort())
  })
})
