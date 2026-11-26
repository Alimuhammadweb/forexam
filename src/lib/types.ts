export type DifficultyKey = "easy" | "medium" | "hard";
export type DifficultyFilter = DifficultyKey | "all";

export interface DifficultyCounts { easy: number; medium: number; hard: number; total: number }

export interface TopicInfo { id: string; slug: string; name: string; counts: DifficultyCounts }

export interface ExamInfo {
  id: string; title: string; description: string; durationMinutes: number; questionCount: number;
}

export interface SubjectInfo {
  id: string; slug: string; name: string; description: string; icon: string; color: string;
  questionCount: number; counts: DifficultyCounts; topics: TopicInfo[]; exams: ExamInfo[];
}

/** Public payloads: never contain correctness information. */
export interface PublicOption { id: string; text: string }
export interface PublicQuestion {
  id: string; text: string; difficulty: DifficultyKey; subjectId: string; topicId: string; topicName: string;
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
}

export type ApiError = { error: string };
