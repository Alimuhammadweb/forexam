export type DifficultyKey = "easy" | "medium" | "hard";
export type DifficultyFilter = DifficultyKey | "all";

/** Questions available for ordinary quizzes (exam-pool questions are excluded). */
export interface DifficultyCounts { easy: number; medium: number; hard: number; total: number }

export interface TopicInfo { id: string; slug: string; name: string; counts: DifficultyCounts }

export interface ExamInfo {
  id: string; title: string; description: string; durationMinutes: number; questionCount: number;
}

export interface SubjectInfo {
  id: string; slug: string; name: string; description: string; icon: string; color: string;
  /** Every question of the subject: quiz pool + exam pool. */
  questionCount: number;
  /** Quiz-pool questions only (examId is null). */
  counts: DifficultyCounts;
  topics: TopicInfo[]; exams: ExamInfo[];
}

/** Public payloads: never contain correctness information. */
export interface PublicOption { id: string; text: string }
export interface PublicQuestion {
  id: string; text: string; difficulty: DifficultyKey; subjectId: string; topicId: string; topicName: string;
  /** Python source shown separately from the question text. */
  code: string | null;
  /** Original difficulty label of the question bank (easy, medium, hard, expert, final_exam). */
  sourceLevel: string | null;
  options: PublicOption[];
}

export interface AnswerSubmission { questionId: string; optionId: string | null }

/** Revealed only after an answer is submitted (quiz) or the exam is submitted (exam). */
export interface AnswerResult {
  questionId: string;
  selectedOptionId: string | null;
  correctOptionId: string;
  isCorrect: boolean;
  explanation: string;
  /** Editorial note about differing sources, if the bank carries one for this question. */
  discrepancyNote: string | null;
}

export type ApiError = { error: string };
