import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { appConfig } from '../../config/env';
import { SolverRequest, SolverResponse } from './optimization-contract';

/**
 * HTTP client for the Python optimization service.
 *
 * A solver failure is never papered over with a locally invented plan: the API
 * answers 503 and the request row records why. A 422 from the solver means the
 * payload we built was invalid, which is surfaced as a 400.
 */
@Injectable()
export class OptimizationClient {
  private readonly logger = new Logger(OptimizationClient.name);

  get baseUrl(): string {
    return appConfig.optimizationServiceUrl.replace(/\/+$/, '');
  }

  async solve(payload: SolverRequest): Promise<{ response: SolverResponse; durationMs: number }> {
    const started = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), appConfig.optimizationTimeoutMs);

    try {
      const res = await fetch(`${this.baseUrl}/solve`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      const bodyText = await res.text();
      if (res.status === 422) {
        this.logger.error(`Optimization service rejected the payload: ${bodyText.slice(0, 500)}`);
        throw new BadRequestException('The optimization request was rejected as invalid');
      }
      if (!res.ok) {
        this.logger.error(`Optimization service returned ${res.status}: ${bodyText.slice(0, 500)}`);
        throw new ServiceUnavailableException(
          `The optimization service returned HTTP ${res.status}. No plans were produced.`,
        );
      }

      let parsed: SolverResponse;
      try {
        parsed = JSON.parse(bodyText) as SolverResponse;
      } catch {
        throw new ServiceUnavailableException('The optimization service returned a malformed response');
      }
      if (!parsed || (parsed.status !== 'optimal' && parsed.status !== 'infeasible')) {
        throw new ServiceUnavailableException('The optimization service returned an unexpected status');
      }
      return { response: parsed, durationMs: Date.now() - started };
    } catch (error) {
      if (error instanceof BadRequestException || error instanceof ServiceUnavailableException) throw error;
      if (error instanceof Error && error.name === 'AbortError') {
        throw new ServiceUnavailableException(
          `The optimization service did not answer within ${appConfig.optimizationTimeoutMs} ms`,
        );
      }
      this.logger.error(`Optimization service unreachable at ${this.baseUrl}: ${error instanceof Error ? error.message : String(error)}`);
      throw new ServiceUnavailableException(
        `The optimization service is unreachable at ${this.baseUrl}. Start it with docker compose or npm run dev in optimization-service/.`,
      );
    } finally {
      clearTimeout(timer);
    }
  }
}
