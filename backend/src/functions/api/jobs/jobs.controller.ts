import { BadRequestException, Controller, Get, Header, Inject, Query } from '@nestjs/common';
import { JobsService, type JobsQuery } from './jobs.service.ts';

@Controller('jobs')
export class JobsController {
  constructor(@Inject(JobsService) private readonly jobs: JobsService) {}

  @Get()
  @Header('cache-control', 'public, max-age=300')
  async list(@Query() query: JobsQuery) {
    const result = await this.jobs.list(query);
    if ('error' in result) throw new BadRequestException(result.error);
    return result;
  }
}
