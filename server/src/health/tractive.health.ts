import { Injectable } from '@nestjs/common'
import { FetchHealthIndicator } from '@nestjs/terminus'
import { TRACTIVE_APS_URL, TRACTIVE_GRAPH_URL } from '../api-clients/tractive/tractive-http.js'

@Injectable()
export class TractiveHealthIndicator {
  constructor(private readonly fetchHealth: FetchHealthIndicator) {}

  checkGraphApi() {
    return this.checkReachable('tractive-graph-api', `${TRACTIVE_GRAPH_URL}/`)
  }

  checkApsApi() {
    return this.checkReachable('tractive-aps-api', `${TRACTIVE_APS_URL}/health`)
  }

  private checkReachable<const TKey extends string>(key: TKey, url: string) {
    return this.fetchHealth
      .pingCheck(key, url, { method: 'HEAD', verify: (res) => res.status < 500 })
      .withTimeout('3s')
      .cacheFor('30s')
  }
}
