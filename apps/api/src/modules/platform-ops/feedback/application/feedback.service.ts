import { Injectable, NotFoundException } from '@nestjs/common';

import { FeedbackRepository } from '../infrastructure/feedback.repository';
import type { FeedbackPort } from '#kernel/ports/feedback.port';
import type {
  FeedbackRecord,
  FeedbackStatus,
  UpdateFeedbackInput,
} from './feedback.types';
import { SubmitFeedbackDto } from '../api/dto/submit-feedback.dto';

@Injectable()
export class FeedbackService implements FeedbackPort {
  constructor(private readonly repository: FeedbackRepository) {}

  async submit(
    userId: string,
    dto: SubmitFeedbackDto,
  ): Promise<FeedbackRecord> {
    return this.repository.create({
      userId,
      category: dto.category ?? 'general',
      subject: dto.subject,
      body: dto.body,
    });
  }

  async listForUser(userId: string): Promise<FeedbackRecord[]> {
    return this.repository.listByUser(userId);
  }

  async listAll(status?: FeedbackStatus): Promise<FeedbackRecord[]> {
    return this.repository.listAll(status);
  }

  async triage(
    id: string,
    input: UpdateFeedbackInput,
  ): Promise<FeedbackRecord> {
    const updated = await this.repository.update(id, input);
    if (!updated) {
      throw new NotFoundException('Feedback not found');
    }
    return updated;
  }
}
