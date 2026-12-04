import OpenAI from 'openai';

import { env } from '~/env';
import {
  buildDeliveryReviewPrompt,
  DELIVERY_REVIEW_SCHEMA,
  DELIVERY_REVIEW_SYSTEM_PROMPT,
  type DeliveryReview,
  type DeliveryReviewInput,
  parseDeliveryReview,
} from '~/lib/projects/deliveryReview';

import type { ChatCompletionContentPart } from 'openai/resources/chat/completions';

const REVIEW_MODEL = 'gpt-4o';

/**
 * Asks the Coach whether a deliverable meets the activity's expected result.
 * Returns null when the model cannot be reached or answers out of shape: the
 * deliverable then stays "en revisión" and the activity is not completed.
 */
export async function reviewPlanDelivery(
  input: DeliveryReviewInput
): Promise<DeliveryReview | null> {
  const openai = new OpenAI({
    apiKey: env.OPENAI_API_KEY,
    timeout: 45_000,
    maxRetries: 1,
  });

  const content: ChatCompletionContentPart[] = [
    { type: 'text', text: buildDeliveryReviewPrompt(input) },
  ];
  if (input.imageDataUrl) {
    content.push({ type: 'image_url', image_url: { url: input.imageDataUrl } });
  }

  try {
    const completion = await openai.chat.completions.create({
      model: REVIEW_MODEL,
      temperature: 0.2,
      response_format: {
        type: 'json_schema',
        json_schema: DELIVERY_REVIEW_SCHEMA,
      },
      messages: [
        { role: 'system', content: DELIVERY_REVIEW_SYSTEM_PROMPT },
        { role: 'user', content },
      ],
    });
    return parseDeliveryReview(completion.choices[0]?.message?.content ?? null);
  } catch (error) {
    console.error('[plan-delivery] review_failed', {
      errorName: error instanceof Error ? error.name : 'UnknownError',
    });
    return null;
  }
}
