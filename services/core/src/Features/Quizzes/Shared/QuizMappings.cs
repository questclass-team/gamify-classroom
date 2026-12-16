using QuestClass.Core.Entities;

namespace QuestClass.Core.Features.Quizzes.Shared
{
    /// <summary>Mappings used by more than one Quizzes slice.</summary>
    public static class QuizMappings
    {
        public static QuizAttemptSummaryResponse ToSummary(this QuizAttempt attempt)
        {
            return new QuizAttemptSummaryResponse(
                attempt.Id,
                attempt.Number,
                attempt.StartedAt,
                attempt.Deadline,
                attempt.SubmittedAt,
                attempt.Points,
                attempt.TimedOut);
        }

        public static QuizSetupResponse ToSetup(
            this CourseActivity activity,
            IEnumerable<QuizQuestion> questions,
            int attemptCount)
        {
            var quiz = activity.Quiz!;

            return new QuizSetupResponse(
                activity.Id,
                quiz.OpensAt,
                activity.DueAt,
                quiz.TimeLimitMinutes,
                quiz.AttemptsAllowed,
                quiz.Grading,
                quiz.Reveal,
                questions
                    .Select(question => new QuizQuestionResponse(
                        question.Id,
                        question.Type,
                        question.Prompt,
                        question.Points,
                        question.Options.ToResponse()))
                    .ToList(),
                quiz.MaxPoints,
                attemptCount);
        }

        /// <param name="activity">The quiz.</param>
        /// <param name="attempts">The student's attempts, by number.</param>
        /// <param name="now">Decides whether the review is open.</param>
        public static MyQuizResponse ToMyQuiz(
            this CourseActivity activity,
            IReadOnlyList<QuizAttempt> attempts,
            DateTimeOffset now)
        {
            var quiz = activity.Quiz!;
            var review = QuizRules.ReviewOf(activity, now);

            return new MyQuizResponse(
                activity.Id,
                quiz.MaxPoints,
                QuizScoring.Score(quiz.Grading, attempts),
                attempts.Select(ToSummary).ToList(),
                review.Available,
                review.From);
        }

        /// <summary>An ended attempt with the answer key: check first that the caller may see it.</summary>
        public static QuizAttemptReviewResponse ToReview(
            this QuizAttempt attempt,
            CourseActivity activity,
            IEnumerable<QuizQuestion> questions,
            string studentName)
        {
            var selected = attempt.Answers.ToDictionary(answer => answer.QuestionId, answer => answer.OptionIds);

            return new QuizAttemptReviewResponse(
                attempt.ToSummary(),
                studentName,
                activity.Quiz!.MaxPoints,
                questions
                    .Select(question =>
                    {
                        var picked = selected.GetValueOrDefault(question.Id) ?? [];

                        return new QuizReviewQuestionResponse(
                            question.Id,
                            question.Type,
                            question.Prompt,
                            question.Points,
                            question.Options.ToResponse(),
                            picked,
                            QuizScoring.QuestionPoints(question, picked));
                    })
                    .ToList());
        }

        private static IReadOnlyList<QuizOptionResponse> ToResponse(this IEnumerable<QuizOption> options)
        {
            return options.Select(option => new QuizOptionResponse(option.Id, option.Text, option.Correct)).ToList();
        }
    }
}
