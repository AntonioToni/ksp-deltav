export type CampaignErrorCode =
  | 'invalid' | 'unsupported' | 'missing-system' | 'incompatible-system'
  | 'collision' | 'conflict' | 'not-found' | 'corrupt'
  | 'blocked' | 'unavailable' | 'quota' | 'aborted' | 'closed'

export class CampaignError extends Error {
  readonly code: CampaignErrorCode
  constructor(code: CampaignErrorCode, message: string) {
    super(message)
    this.name = 'CampaignError'
    this.code = code
  }
}
