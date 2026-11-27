import { resolveDeploymentContext } from './deployment'

export const deployment = resolveDeploymentContext({
  basePath: import.meta.env.BASE_URL,
  target: import.meta.env.VITE_DEPLOY_TARGET,
  previewPRNumber: import.meta.env.VITE_PREVIEW_PR_NUMBER,
  production: import.meta.env.PROD,
})

export const appStorageKey = (key: string) => `${deployment.storagePrefix}${key}`
