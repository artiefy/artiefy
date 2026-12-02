import type {
  DeliveryReviewStatus,
  PlanItemStatus,
  PlanPrimaryAction,
  ShownStatus,
} from '~/lib/projects/projectPlan';

/**
 * The plan of a project created by Artie, as the project page shows it.
 * Built on the server (`getProjectPlan`), which also decides what "today"
 * is, so the browser never reads the clock to work out a status.
 */

export interface PlanDeliveryView {
  source: 'texto' | 'archivo' | 'enlace' | 'coach' | null;
  reviewStatus: DeliveryReviewStatus | null;
  contentText: string | null;
  linkUrl: string | null;
  /** Name of the uploaded file, when the deliverable is one. */
  fileName: string | null;
  /** Coach review, or what is still missing. */
  feedback: string | null;
  /** ISO timestamp. */
  submittedAt: string | null;
}

export interface PlanActivityView {
  id: number;
  /** "1.2": objective number, then activity number. */
  number: string;
  title: string;
  description: string;
  expectedResult: string;
  /** YYYY-MM-DD. */
  startDate: string | null;
  endDate: string | null;
  status: PlanItemStatus;
  shownStatus: ShownStatus;
  primaryAction: PlanPrimaryAction;
  delivery: PlanDeliveryView | null;
}

export interface PlanObjectiveView {
  id: number;
  number: number;
  title: string;
  expectedAchievement: string;
  startDate: string | null;
  endDate: string | null;
  status: PlanItemStatus;
  shownStatus: ShownStatus;
  isFirstCharge: boolean;
  completedActivities: number;
  activities: PlanActivityView[];
}

export interface ProjectPlanView {
  projectId: number;
  /** YYYY-MM-DD in Bogotá when the plan was read. */
  today: string;
  /** The activity in progress, or the first one not completed. */
  currentActivityId: number | null;
  objectives: PlanObjectiveView[];
}
